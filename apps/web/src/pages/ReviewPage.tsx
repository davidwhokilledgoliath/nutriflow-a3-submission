import { countedPortion, documentedPortionMeasure, resolveNutritionAmount, scaleNutrients, type DraftItem, type NutrientValues, type PatchDraftInput } from "@nutriflow/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiRequestError } from "../lib/api";
import { manualNutrition, nutrientFields, nutritionSources } from "../lib/nutrition";

type ReviewItem = DraftItem & { manual: Partial<NutrientValues>; manualSelected?: boolean; amountPerCount?: number | undefined };

const matchLabels = { exact: "Correspondência direta", similar: "Produto semelhante", generic: "Referência genérica" } as const;

function selectedCandidate(item: DraftItem) {
  return item.candidates.find((candidate) => candidate.id === item.selectedCandidateId);
}

function reviewAmount(item: ReviewItem) {
  const candidate = selectedCandidate(item);
  const measure = candidate ? documentedPortionMeasure(candidate, item.unit) : undefined;
  return resolveNutritionAmount(item.quantity, item.unit, candidate?.servingBasis, measure ?? item.amountPerCount, candidate?.densityGramsPerMl);
}

function reviewedNutrition(item: ReviewItem): NutrientValues | null {
  if (!item.selectedCandidateId) return manualNutrition(item.manual);
  const candidate = selectedCandidate(item);
  const { quantity, unit } = reviewAmount(item);
  return candidate ? scaleNutrients(candidate.nutrientsPer100, candidate.servingBasis, quantity, unit) : null;
}

function unavailableMessage(item: ReviewItem) {
  if (item.manualSelected) return "Indica os quatro valores do rótulo para a quantidade consumida.";
  const candidate = selectedCandidate(item);
  if (candidate?.nutrientsPer100) return "Indica uma quantidade válida em " + (candidate.servingBasis === "100ml" ? "mililitros" : "gramas") + ".";
  if (item.candidates.some((option) => option.nutrientsPer100)) return "Seleciona a sugestão que corresponde ao teu alimento.";
  if (item.nutritionLookupStatus === "unavailable") return "A fonte nutricional está temporariamente indisponível. Podes repetir a pesquisa deste alimento.";
  if (item.nutritionLookupStatus === "no_match") return "Não encontrámos correspondências adequadas. Podes ajustar o nome e pesquisar de novo.";
  if (item.nutritionLookupStatus === "incomplete" || candidate) return "As fichas encontradas têm informação nutricional incompleta. Podes ajustar o nome e pesquisar de novo.";
  return "Informação nutricional indisponível. Seleciona uma fonte compatível ou indica os quatro valores do rótulo.";
}

export function ReviewPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["draft", id], queryFn: () => api.getDraft(id), enabled: Boolean(id), refetchOnWindowFocus: false });
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [name, setName] = useState("Refeição");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const draft = query.data?.draft;
    if (draft) {
      setItems(draft.items.map((item) => ({ ...item, manual: !item.selectedCandidateId && item.nutrients && manualNutrition(item.nutrients) || {} })));
      setName(mealName(draft.mealType));
      setVersion(draft.version);
    }
  }, [query.data]);

  const review = items.map((item) => ({ item, nutrients: reviewedNutrition(item) }));
  const complete = review.length > 0 && review.every(({ item, nutrients }) => item.displayName.trim() && validQuantity(item.quantity) && item.unit.trim() && nutrients);
  const totals = complete ? review.reduce((sum, { nutrients }) => ({
    caloriesKcal: sum.caloriesKcal + nutrients!.caloriesKcal, proteinG: sum.proteinG + nutrients!.proteinG,
  }), { caloriesKcal: 0, proteinG: 0 }) : null;

  const search = useMutation({
    mutationFn: (item: ReviewItem) => api.searchDraftNutrition(id, item.id, {
      version, displayName: item.displayName.trim(),
      ...(validQuantity(item.quantity) ? { quantity: item.quantity } : {}), ...(item.unit.trim() ? { unit: item.unit.trim() } : {}),
    }),
    onSuccess: (result) => {
      setItems((current) => current.map((item) => item.id === result.item.id ? { ...result.item, manual: {} } : item));
      setVersion(result.version);
    },
  });

  const confirm = useMutation({
    mutationFn: async () => {
      const draft = query.data?.draft;
      if (!draft || !complete) throw new Error("Incomplete review");
      const payload: PatchDraftInput = { version, mealType: draft.mealType, eatenAt: draft.eatenAt,
        items: review.map(({ item, nutrients }) => ({ id: item.id, displayName: item.displayName, ...reviewAmount(item),
          selectedCandidateId: item.selectedCandidateId, nutrients: nutrients! })) };
      const saved = await api.patchDraft(id, payload);
      return api.confirmDraft(id, { version: saved.draft.version, idempotencyKey: crypto.randomUUID(), name });
    },
    onSuccess: async ({ mealId }) => { await queryClient.invalidateQueries(); navigate(`/app/meals/${mealId}`, { replace: true }); },
  });

  if (query.isLoading) return <div className="page-loader" role="status">A preparar a revisão…</div>;
  if (query.error || !query.data) return <div className="error-state"><h2>Não foi possível abrir a revisão</h2><p>{query.error instanceof Error ? query.error.message : "Rascunho indisponível."}</p><button className="button button-secondary" onClick={() => void query.refetch()}>Tentar novamente</button></div>;

  function update(index: number, transform: (item: ReviewItem) => ReviewItem) {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? transform(item) : item));
  }

  return <div className="content-page review-page">
    <div className="section-heading review-heading">
      <div><p className="eyebrow">Revisão obrigatória</p><h1>Confirma os detalhes</h1><p>Verifica o alimento, a preparação e a quantidade antes de guardar.</p></div>
      <div className="review-total">{totals ? <><strong>{Math.round(totals.caloriesKcal)} kcal</strong><span>{totals.proteinG.toFixed(1)} g proteína</span></> : <span>Total indisponível</span>}</div>
    </div>
    <label className="meal-name-field">Nome da refeição<input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} /></label>
    <div className="review-list">{review.map(({ item, nutrients }, index) => {
      const candidate = selectedCandidate(item);
      const searching = search.isPending && search.variables?.id === item.id;
      const count = candidate?.nutrientsPer100 ? countedPortion(item.unit) : null;
      const isVolume = candidate?.servingBasis === "100ml";
      const measure = candidate && count ? documentedPortionMeasure(candidate, item.unit) : null;
      const needsMeasure = count && !measure;
      const portionLabel = count === "serving" ? "porção" : count === "slice" ? "fatia" : "unidade";
      return <article className="review-item" key={item.id}>
        <div className="review-item-number">{index + 1}</div>
        <div className="review-item-content">
          <div className="field-grid review-primary">
            <label>Alimento<input value={item.displayName} maxLength={200} disabled={searching} onChange={(event) => update(index, (current) => ({ ...current, displayName: event.target.value }))} /></label>
            <label>Quantidade<input type="number" inputMode="decimal" min="0.001" max="9999999" step="0.001" value={item.quantity || ""} disabled={searching} onChange={(event) => update(index, (current) => ({ ...current, quantity: Number(event.target.value) }))} /></label>
            <label>Unidade<input value={item.unit} maxLength={30} disabled={searching} onChange={(event) => update(index, (current) => ({ ...current, unit: event.target.value,
              amountPerCount: countedPortion(current.unit) === countedPortion(event.target.value) ? current.amountPerCount : undefined }))} /></label>
          </div>
          <button type="button" className="button button-secondary button-small" disabled={search.isPending || confirm.isPending || !version || !item.displayName.trim()}
            onClick={() => search.mutate(item)}>{searching ? "A pesquisar…" : "Voltar a pesquisar alimento"}</button>
          {search.error && search.variables?.id === item.id && <div className="alert alert-error" role="alert">{search.error instanceof ApiRequestError ? search.error.message : "Não foi possível pesquisar. Tenta novamente."}</div>}
          {item.ambiguity && <div className="alert alert-warning">Incerteza: {item.ambiguity}</div>}
          <label>Fonte nutricional<select value={item.selectedCandidateId ?? (item.candidates.some((option) => option.nutrientsPer100) && !item.manualSelected && Object.keys(item.manual).length === 0 ? "" : "manual")} disabled={searching} onChange={(event) => {
            const selection = event.target.value;
            update(index, (current) => ({ ...current, selectedCandidateId: selection === "manual" ? null : selection || null, manualSelected: selection === "manual", amountPerCount: undefined,
              manual: selection === "manual" && current.selectedCandidateId ? reviewedNutrition(current) ?? current.manual : current.manual }));
          }}>
            <option value="" disabled>Selecionar uma sugestão</option>
            <option value="manual">Valores manuais</option>
            {item.candidates.map((option) => <option value={option.id} key={option.id} disabled={!option.nutrientsPer100}>{option.productName}{option.brand ? ` — ${option.brand}` : ""}{option.matchKind && option.matchKind !== "exact" ? ` · ${matchLabels[option.matchKind]}` : ""}{option.nutrientsPer100 ? "" : " (dados incompletos)"}</option>)}
          </select></label>
          {needsMeasure && <label>{isVolume ? "Volume" : "Peso"} por {portionLabel} ({isVolume ? "ml" : "g"})<input type="number" inputMode="decimal" min="0.01" step="0.01" value={item.amountPerCount ?? ""} onChange={(event) => {
            const amount = event.target.valueAsNumber;
            update(index, (current) => ({ ...current, amountPerCount: Number.isFinite(amount) ? amount : undefined }));
          }} /></label>}
          {measure && <p className="source-line">{measure.toLocaleString("pt-PT")} {isVolume ? "ml" : "g"} por {portionLabel}, segundo a fonte</p>}
          {candidate?.sourceUrl && <p className="source-line">{candidate.matchKind && <>{matchLabels[candidate.matchKind]} · </>}Fonte: <a href={candidate.sourceUrl} target="_blank" rel="noreferrer">{nutritionSources[candidate.source]}</a> · {isVolume ? "100 ml" : "100 g"}{candidate.source === "portfir_insa" && ` · código ${candidate.sourceRef}`}{candidate.source === "usda_food_data_central" && ` · FDC ${candidate.sourceRef}`}</p>}
          {!nutrients && <div className="alert alert-warning">{needsMeasure ? `${isVolume ? "Indica o volume em mililitros" : "Indica o peso em gramas"} de cada ${portionLabel} para calcular os nutrientes.` : unavailableMessage(item)}</div>}
          <div className="field-grid nutrient-fields">{nutrientFields.map(([key, label, unit]) => <label key={key}>{label}<span className="input-with-unit">
            <input type="number" inputMode="decimal" min="0" step="0.01" value={(candidate ? nutrients?.[key] : item.manual[key]) ?? ""} placeholder="Indisponível" readOnly={Boolean(candidate)} onChange={(event) => {
              const value = event.target.valueAsNumber;
              update(index, (current) => ({ ...current, manual: { ...current.manual, [key]: Number.isFinite(value) ? value : undefined } }));
            }} /><span>{unit}</span>
          </span></label>)}</div>
        </div>
      </article>;
    })}</div>
    <p className="source-line review-estimate">Valores nutricionais estimados. Podem variar consoante a marca, a quantidade e a preparação.</p>
    {confirm.error && <div className="alert alert-error" role="alert">{confirm.error instanceof ApiRequestError ? confirm.error.message : "Não foi possível confirmar."}</div>}
    <div className="sticky-confirm">
      <div><strong>{items.length} {items.length === 1 ? "item" : "itens"}</strong><span>{totals ? `${Math.round(totals.caloriesKcal)} kcal estimadas` : "Completa a informação de todos os itens"}</span></div>
      <Link className="button button-secondary" to="/app/log" state={{ inputText: query.data.draft.inputText }}>Voltar ao registo</Link>
      <button className="button button-primary button-large" onClick={() => confirm.mutate()} disabled={confirm.isPending || search.isPending || !name.trim() || !complete}>{confirm.isPending ? "A guardar…" : "Confirmar e guardar"}</button>
    </div>
  </div>;
}

function validQuantity(value: number) {
  return Number.isFinite(value) && value >= 0.001 && value <= 9_999_999;
}

function mealName(type: string) {
  return ({ breakfast: "Pequeno-almoço", lunch: "Almoço", dinner: "Jantar", snack: "Lanche", other: "Refeição" } as Record<string, string>)[type] ?? "Refeição";
}
