import { useEffect, useState } from "react";
import { scaleNutrients } from "@nutriflow/contracts";
import { educationTotals, type EducationRecipe, type EducationItem } from "@nutriflow/contracts/education";
import { api } from "../lib/api";
import { nutrientFields, nutritionSources } from "../lib/nutrition";
import { educationRedemptionKey } from "../lib/education-handoff";

export const educationEnabled = import.meta.env.VITE_EDUCATION_ENABLED === "true";

export function EducationPage() {
  const [recipe, setRecipe] = useState<EducationRecipe | null>(null);
  const [text, setText] = useState("");
  const [servings, setServings] = useState(2);
  const [items, setItems] = useState<EducationItem[]>([]);
  const [code, setCode] = useState("");
  const [ingredients, setIngredients] = useState<NonNullable<EducationRecipe["activity"]["recipe"]>["ingredients"]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const hydrate = (state: EducationRecipe | null) => {
    setRecipe(state); if (state) { setText(state.inputText); setServings(state.servings); setItems(state.items); setIngredients(state.extracted?.map(i => ({ name: i.name, quantity: i.quantity, unit: i.unit })) ?? state.activity.recipe?.ingredients ?? []); }
  };
  useEffect(() => {
    let active = true;
    const fragment = new URLSearchParams(window.location.hash.slice(1)).get("activityCode");
    const incoming = import.meta.env.VITE_EDUCATION_PARTNER_MODE === "real" && fragment && /^[a-f0-9]{48}$/.test(fragment) ? fragment : null;
    const load = incoming ? educationRedemptionKey(incoming).then(redemptionKey => api.educationOpen({ code: incoming, redemptionKey })) : api.educationCurrent();
    load.then(({ recipe: current }) => { if (active) hydrate(current); }).catch(() => { if (active) { if (incoming) setCode(incoming); setError("Não foi possível recuperar a atividade. Tenta novamente ou pede um novo código; o trabalho guardado foi preservado."); } }).finally(() => { if (active) { if (incoming) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search); setLoading(false); } });
    return () => { active = false; };
  }, []);
  async function run(action: () => Promise<{ recipe: EducationRecipe | null }>) {
    setBusy(true); setError("");
    try { hydrate((await action()).recipe); }
    catch (e) { setError(e instanceof Error ? e.message : "Operação indisponível. O texto local foi preservado."); }
    finally { setBusy(false); }
  }
  const review = items.map(item => {
    const source = item.candidates.find(c => c.id === item.selectedCandidateId);
    return { item, nutrients: source ? scaleNutrients(source.nutrientsPer100, source.servingBasis, item.quantity, item.unit) : null };
  });
  const complete = review.length > 0 && review.every(row => row.nutrients) && Number.isFinite(servings) && servings > 0 && servings <= 100;
  const totals = complete ? educationTotals(review.map(row => ({ nutrients: row.nutrients! }))) : null;
  const dirty = Boolean(recipe && (servings !== recipe.servings || JSON.stringify(items) !== JSON.stringify(recipe.items)));
  const structuredChanged = Boolean(recipe?.activity.recipe && JSON.stringify(ingredients) !== JSON.stringify(recipe.extracted?.map(i => ({ name: i.name, quantity: i.quantity, unit: i.unit })) ?? recipe.activity.recipe.ingredients));
  const textChanged = Boolean(recipe && text.trim() !== recipe.inputText) || structuredChanged;
  const realMode = import.meta.env.VITE_EDUCATION_PARTNER_MODE === "real";
  const update = (index: number, patch: Partial<EducationItem>) => setItems(current => current.map((item, i) => i === index ? { ...item, ...patch } : item));
  if (loading) return <p role="status">A recuperar a atividade educativa…</p>;
  return <section className="content-page education-page">
    {!realMode && <div className="alert alert-success">A3 local · Iskra simulado: atividade, acesso de professor, envio e comentário não foram verificados no sistema da Cláudia. A análise usa os fornecedores nutricionais reais do NutriFlow.</div>}
    <div className="form-heading"><p className="eyebrow">Cooking & Food Literacy</p><h1>Aprender à mesa.</h1><p>Uma receita coletiva. Separada do teu diário e dos objetivos pessoais.</p></div>
    {realMode && <section className="goal-form"><label>Código de participação<input aria-label="Código de participação" type="password" autoComplete="off" value={code} disabled={busy} onChange={e => setCode(e.target.value)} /></label><button className="button button-primary" disabled={busy || !/^[a-f0-9]{48}$/.test(code)} onClick={() => void run(async () => { const result = await api.educationOpen({ code, redemptionKey: await educationRedemptionKey(code) }); setCode(""); return result; })}>{recipe ? "Renovar acesso" : "Receber receita do Iskra"}</button></section>}
    {!recipe ? !realMode && <button className="button button-primary" disabled={busy} onClick={() => void run(() => api.educationOpen())}>Abrir atividade simulada</button> : <>
      <section className="goal-form"><h2>{recipe.activity.title}</h2><p>{recipe.activity.task}</p>
        {recipe.activity.recipe && <><h3>{recipe.activity.recipe.title}</h3><p>{recipe.activity.recipe.instructions}</p><p>Ingredientes recebidos do Iskra. Revê nomes e quantidades; converte medidas domésticas apenas com equivalências documentadas.</p>{ingredients.map((ingredient, index) => <fieldset className="education-item" style={{ minWidth: 0 }} disabled={busy || !!recipe.confirmed} key={index}><label>Ingrediente<input aria-label={`Ingrediente ${index + 1}`} value={ingredient.name} onChange={e => setIngredients(current => current.map((i, n) => n === index ? { ...i, name: e.target.value } : i))} /></label><label>Quantidade<input aria-label={`Quantidade importada ${index + 1}`} type="number" min="0.001" value={ingredient.quantity} onChange={e => setIngredients(current => current.map((i, n) => n === index ? { ...i, quantity: Number(e.target.value) } : i))} /></label><label>Unidade<select aria-label={`Unidade importada ${index + 1}`} value={ingredient.unit} onChange={e => setIngredients(current => current.map((i, n) => n === index ? { ...i, unit: e.target.value as typeof i.unit } : i))}>{["g", "kg", "ml", "l", "unit", "tsp", "tbsp", "cup"].map(unit => <option key={unit}>{unit}</option>)}</select></label></fieldset>)}</>}
        {!recipe.activity.recipe && <label>Ingredientes em linguagem natural<textarea aria-label="Ingredientes educativos" rows={3} value={text} disabled={busy || !!recipe.confirmed} onChange={e => setText(e.target.value)} placeholder="Ex.: 100 g de arroz cozido e 100 g de banana" /></label>}
        <label>Número de porções<input aria-label="Porções educativas" type="number" min="1" max="100" value={servings} disabled={busy || !!recipe.confirmed} onChange={e => setServings(Number(e.target.value))} /></label>
        {!recipe.confirmed && <button className="button button-primary" disabled={busy || !text.trim() || !Number.isFinite(servings) || servings <= 0 || servings > 100} onClick={() => void run(() => api.educationAnalyse(recipe.id, { version: recipe.version, inputText: text.trim(), servings, ...(recipe.activity.recipe ? { ingredients } : {}) }))}>{busy ? "A analisar…" : recipe.failedStage && !textChanged ? "Repetir etapa em falta" : "Analisar receita"}</button>}
        <button className="button button-ghost" disabled={busy} onClick={() => void run(() => api.educationCurrent())}>Recuperar estado guardado</button>
      </section>
      {recipe.items.length > 0 && <section className="goal-form education-review"><h2>Rever referências e quantidades</h2>
        {items.map((item, index) => <fieldset className="education-item" key={item.id} disabled={busy || !!recipe.confirmed}><legend>{item.name}</legend><div className="field-grid two-columns"><label>Quantidade<input aria-label={`Quantidade de ${item.name}`} type="number" min="0.001" value={item.quantity} onChange={e => update(index, { quantity: Number(e.target.value) })} /></label><label>Unidade<select value={item.unit} onChange={e => update(index, { unit: e.target.value as "g" | "ml" })}><option value="g">g</option><option value="ml">ml</option></select></label></div>
          <label>Fonte nutricional<select aria-label={`Fonte de ${item.name}`} value={item.selectedCandidateId ?? ""} onChange={e => update(index, { selectedCandidateId: e.target.value || null })}><option value="">Selecionar referência</option>{item.candidates.map(c => <option value={c.id} key={c.id}>{c.productName} · {nutritionSources[c.source]}{!c.nutrientsPer100 ? " · dados incompletos" : ""}</option>)}</select></label>
          {item.note && <p className="alert alert-success">{item.note}</p>}
          {item.selectedCandidateId && <small>{item.candidates.find(c => c.id === item.selectedCandidateId)?.sourceUrl && <a target="_blank" rel="noreferrer" href={item.candidates.find(c => c.id === item.selectedCandidateId)!.sourceUrl!}>Consultar fonte</a>} · valores por {item.candidates.find(c => c.id === item.selectedCandidateId)?.servingBasis === "100ml" ? "100 ml" : "100 g"}</small>}
          {!review[index]?.nutrients && <p>Informação indisponível. Seleciona uma referência completa e uma quantidade em g/ml compatível. Não é zero.</p>}
        </fieldset>)}
        <div className="education-macros">{nutrientFields.map(([key, label, unit]) => <div key={key}><strong>{label}</strong><p>{totals ? `${totals[key]} ${unit}` : "Indisponível"}</p><small>{totals ? `${Math.round(totals[key] / servings * 100) / 100} ${unit} por porção` : "Dados incompletos"}</small></div>)}</div>
        {!recipe.confirmed && <div className="education-actions"><button className="button button-secondary" disabled={busy || !dirty || textChanged || !complete} onClick={() => void run(() => api.educationReview(recipe.id, { version: recipe.version, servings, items: items.map(({ id, quantity, unit, selectedCandidateId }) => ({ id, quantity, unit, selectedCandidateId })) }))}>Guardar revisão</button><button className="button button-primary" disabled={busy || dirty || textChanged || !complete || !!recipe.processingSince} onClick={() => void run(() => api.educationConfirm(recipe.id, recipe.version))}>Confirmar análise educativa</button></div>}
      </section>}
      {recipe.confirmed && <section className="goal-form education-review"><h2>Análise confirmada</h2><p>Guardada em separado do diário. {recipe.delivery === "delivered" ? (realMode ? "Resultados enviados ao Iskra." : "Envio simulado concluído.") : "Envio pendente; análise preservada."}</p><div className="education-actions"><button className="button button-secondary" disabled={busy || recipe.delivery === "delivered"} onClick={() => void run(() => api.educationConfirm(recipe.id, recipe.version))}>Repetir envio</button><button className="button button-secondary" disabled={busy || recipe.delivery !== "delivered"} onClick={() => void run(() => api.educationFeedback(recipe.id))}>{realMode ? "Consultar comentário do Iskra" : "Consultar comentário simulado"}</button></div><p>{recipe.feedback?.comment ?? (realMode ? "A aguardar comentário do Iskra." : "A aguardar comentário do parceiro simulado.")}</p>{recipe.feedback && <small>{recipe.feedback.freshness === "fresh" ? "Atualizado" : recipe.feedback.freshness === "stale" ? "Cópia desatualizada" : "Indisponível"} · {recipe.feedback.fetchedAt ?? "Sem comentário guardado"}</small>}</section>}
      {recipe.error && <p className="alert alert-error" role="alert">{recipe.error}</p>}
    </>}{error && <p role="alert" className="alert alert-error">{error}</p>}
  </section>;
}
