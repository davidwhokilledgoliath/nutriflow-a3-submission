import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import type { MealSummary } from "@nutriflow/contracts";

export function HistoryPage() {
  const query = useQuery({ queryKey: ["meals"], queryFn: api.listMeals });
  if (query.isLoading) return <div className="page-loader" role="status">A carregar o histórico…</div>;
  if (query.error) return <div className="error-state"><h2>Não foi possível carregar</h2><button className="button button-secondary" onClick={() => void query.refetch()}>Tentar novamente</button></div>;
  const meals = query.data?.meals ?? [];
  const grouped = meals.reduce<Map<string, MealSummary[]>>((map, meal) => {
    const date = meal.eatenAt.slice(0, 10);
    const existing = map.get(date) ?? [];
    existing.push(meal);
    map.set(date, existing);
    return map;
  }, new Map());
  return <div className="content-page history-page"><div className="section-heading"><div><p className="eyebrow">Diário</p><h1>Histórico</h1><p>Refeições confirmadas, com os valores usados naquele momento.</p></div><Link className="button button-primary" to="/app/log">＋ Nova refeição</Link></div>
    {meals.length === 0 ? <div className="empty-state"><div className="empty-icon">✦</div><h2>O teu histórico está vazio</h2><p>Depois de rever e confirmar uma refeição, ela aparece aqui.</p><Link className="button button-secondary" to="/app/log">Registar refeição</Link></div> :
      <div className="history-groups">{Array.from(grouped.entries()).map(([date, dayMeals]) => <section key={date}><h2>{formatDay(date)}</h2><div className="meal-list">{dayMeals.map((meal) => <Link className="meal-row history-meal" to={`/app/meals/${meal.id}`} key={meal.id}><div><span>{label(meal.mealType)}</span><h3>{meal.name}</h3><time>{new Date(meal.eatenAt).toLocaleTimeString("pt-PT",{hour:"2-digit",minute:"2-digit"})}</time></div><div className="meal-macros"><strong>{Math.round(meal.totals.caloriesKcal)} kcal</strong><span>{meal.totals.proteinG.toFixed(1)} g proteína</span></div></Link>)}</div></section>)}</div>}
  </div>;
}
function formatDay(value: string) { return new Intl.DateTimeFormat("pt-PT",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date(`${value}T12:00:00`)); }
function label(type: string) { return ({breakfast:"Pequeno-almoço",lunch:"Almoço",dinner:"Jantar",snack:"Lanche",other:"Refeição"} as Record<string,string>)[type] ?? "Refeição"; }

