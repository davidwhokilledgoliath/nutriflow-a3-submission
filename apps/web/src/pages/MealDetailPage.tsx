import { nutrientValuesSchema, type MealDetail, type NutrientValues, type UpdateMealInput } from "@nutriflow/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiRequestError } from "../lib/api";
import { manualNutrition, nutrientFields, nutritionSources } from "../lib/nutrition";

type EditableItem = Omit<MealDetail["items"][number], "nutrients"> & { nutrients: Partial<NutrientValues> };

export function MealDetailPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["meal", id], queryFn: () => api.getMeal(id), enabled: Boolean(id) });
  const [name, setName] = useState("");
  const [mealType, setMealType] = useState<UpdateMealInput["mealType"]>("other");
  const [eatenAt, setEatenAt] = useState("");
  const [items, setItems] = useState<EditableItem[]>([]);
  useEffect(() => {
    const meal = query.data?.meal;
    if (meal) {
      setName(meal.name);
      setMealType(meal.mealType);
      const date = new Date(meal.eatenAt);
      setEatenAt(new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16));
      setItems(meal.items);
    }
  }, [query.data]);

  const validated = items.map((item) => {
    const result = nutrientValuesSchema.safeParse(item.nutrients);
    return result.success && (item.source !== "manual" || manualNutrition(result.data)) ? { ...item, nutrients: result.data } : null;
  });
  const ready = Boolean(name.trim() && eatenAt && validated.length && validated.every((item) => item?.name.trim() && item.quantity > 0 && item.unit.trim()));
  const totals = validated.length && validated.every((item) => item !== null) ? validated.reduce((sum, { nutrients }) => ({
    caloriesKcal: sum.caloriesKcal + nutrients.caloriesKcal, proteinG: sum.proteinG + nutrients.proteinG,
  }), { caloriesKcal: 0, proteinG: 0 }) : null;

  const mutation = useMutation({ mutationFn: () => {
    const meal = query.data?.meal;
    if (!meal || !ready) throw new Error("Incomplete meal");
    return api.updateMeal(id, { version: meal.version, name, mealType, eatenAt: new Date(eatenAt).toISOString(), items: validated.filter((item) => item !== null) });
  }, onSuccess: async () => { await queryClient.invalidateQueries(); } });

  if (query.isLoading) return <div className="page-loader" role="status">A abrir a refeição…</div>;
  if (query.error || !query.data) return <div className="error-state"><h2>Refeição indisponível</h2><Link className="button button-secondary" to="/app/history">Voltar ao histórico</Link></div>;
  const update = (index: number, transform: (item: EditableItem) => EditableItem) =>
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? transform(item) : item));

  return <div className="content-page meal-detail-page">
    <Link className="back-link" to="/app/history">← Histórico</Link>
    <div className="section-heading review-heading">
      <div><p className="eyebrow">Refeição confirmada</p><h1>{query.data.meal.name}</h1><p>Corrige os valores se necessário. O dashboard será recalculado.</p></div>
      <div className="review-total">{totals ? <><strong>{Math.round(totals.caloriesKcal)} kcal</strong><span>{totals.proteinG.toFixed(1)} g proteína</span></> : <span>Total indisponível</span>}</div>
    </div>
    <div className="meal-meta field-grid">
      <label>Nome<input value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>Momento<select value={mealType} onChange={(event) => setMealType(event.target.value as typeof mealType)}>
        <option value="breakfast">Pequeno-almoço</option><option value="lunch">Almoço</option><option value="dinner">Jantar</option><option value="snack">Lanche</option><option value="other">Outro</option>
      </select></label>
      <label>Data e hora<input type="datetime-local" value={eatenAt} onChange={(event) => setEatenAt(event.target.value)} /></label>
    </div>
    <div className="review-list">{items.map((item, index) => <article className="review-item" key={item.id}>
      <div className="review-item-number">{index + 1}</div>
      <div className="review-item-content">
        <div className="field-grid review-primary">
          <label>Alimento<input value={item.name} onChange={(event) => update(index, (current) => ({ ...current, name: event.target.value }))} /></label>
          <label>Quantidade<input type="number" min="0.001" step="0.1" value={item.quantity || ""} onChange={(event) => update(index, (current) => ({ ...current, quantity: Number(event.target.value) }))} /></label>
          <label>Unidade<input value={item.unit} onChange={(event) => update(index, (current) => ({ ...current, unit: event.target.value }))} /></label>
        </div>
        {item.sourceUrl ? <p className="source-line">Fonte original: <a href={item.sourceUrl} target="_blank" rel="noreferrer">{nutritionSources[item.source]}</a>{item.source === "portfir_insa" && ` · código ${item.sourceRef}`}</p> : <p className="source-line">Fonte: valores manuais</p>}
        <div className="field-grid nutrient-fields">{nutrientFields.map(([key, label, unit]) => <label key={key}>{label}<span className="input-with-unit">
          <input type="number" min="0" step="0.01" value={item.nutrients[key] ?? ""} placeholder="Indisponível" onChange={(event) => {
            const value = event.target.valueAsNumber;
            update(index, (current) => ({ ...current, nutrients: { ...current.nutrients, [key]: Number.isFinite(value) ? value : undefined } }));
          }} /><span>{unit}</span>
        </span></label>)}</div>
        <button className="remove-button" type="button" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} disabled={items.length === 1}>Remover item</button>
      </div>
    </article>)}</div>
    <button className="button button-secondary add-item" type="button" onClick={() => setItems((current) => [...current, {
      id: crypto.randomUUID(), name: "Novo alimento", quantity: 100, unit: "g", source: "manual", sourceRef: null, sourceUrl: null, nutrients: {},
    }])}>＋ Adicionar item manual</button>
    {mutation.error && <div className="alert alert-error">{mutation.error instanceof ApiRequestError ? mutation.error.message : "Não foi possível guardar."}</div>}
    {mutation.isSuccess && <div className="alert alert-success" role="status">Alterações guardadas e totais recalculados.</div>}
    <div className="sticky-confirm">
      <div><strong>{items.length} {items.length === 1 ? "item" : "itens"}</strong><span>{totals ? `${Math.round(totals.caloriesKcal)} kcal` : "Completa a informação de todos os itens"}</span></div>
      <button className="button button-primary button-large" onClick={() => mutation.mutate()} disabled={mutation.isPending || !ready}>{mutation.isPending ? "A guardar…" : "Guardar correções"}</button>
    </div>
  </div>;
}
