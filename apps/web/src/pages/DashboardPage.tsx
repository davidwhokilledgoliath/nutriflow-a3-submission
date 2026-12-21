import { useQuery } from "@tanstack/react-query";
import { Link, Navigate } from "react-router-dom";
import { api, ApiRequestError } from "../lib/api";

export function DashboardPage() {
  const query = useQuery({ queryKey: ["dashboard"], queryFn: () => api.getDashboard() });
  if (query.isLoading) return <div className="page-loader" role="status">A calcular o teu dia…</div>;
  if (query.error) return <ErrorState error={query.error} retry={() => void query.refetch()} />;
  if (!query.data?.goal) return <Navigate to="/onboarding" replace />;

  const { goal, totals, meals, date } = query.data;
  const firstName = goal.displayName?.split(" ")[0];
  return (
    <div className="dashboard-page">
      <section className="dashboard-heading">
        <div><p className="eyebrow">{formatDate(date)}</p><h1>{firstName ? `Olá, ${firstName}.` : "O teu dia."}</h1><p>Um registo honesto vale mais do que um dia perfeito.</p></div>
        <Link className="button button-primary button-large" to="/app/log"><span aria-hidden="true">＋</span> Registar refeição</Link>
      </section>

      <section className="progress-grid" aria-label="Progresso nutricional">
        <ProgressCard label="Calorias" value={totals.caloriesKcal} target={goal.caloriesKcal} unit="kcal" featured />
        <ProgressCard label="Proteína" value={totals.proteinG} target={goal.proteinG} unit="g" />
        <ProgressCard label="Hidratos" value={totals.carbohydrateG} target={goal.carbohydrateG} unit="g" />
        <ProgressCard label="Gordura" value={totals.fatG} target={goal.fatG} unit="g" />
      </section>

      <section className="diary-section">
        <div className="section-heading"><div><p className="eyebrow">Diário</p><h2>Refeições de hoje</h2></div><Link to="/app/history">Ver histórico</Link></div>
        {meals.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon" aria-hidden="true">✦</div>
            <h3>Ainda não registaste refeições</h3>
            <p>Conta-nos o que comeste. Podes rever tudo antes de guardar.</p>
            <Link className="button button-secondary" to="/app/log">Registar a primeira refeição</Link>
          </div>
        ) : (
          <div className="meal-list">{meals.map((meal) => <article className="meal-row" key={meal.id}><div><span>{mealTypeLabel(meal.mealType)}</span><h3>{meal.name}</h3><time>{new Date(meal.eatenAt).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}</time></div><strong>{Math.round(meal.totals.caloriesKcal)} kcal</strong></article>)}</div>
        )}
      </section>
    </div>
  );
}

function ProgressCard({ label, value, target, unit, featured = false }: { label: string; value: number; target: number; unit: string; featured?: boolean }) {
  const percentage = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
  const displayedValue = Math.round(value);
  const displayedTarget = Math.round(target);
  const remaining = Math.max(0, displayedTarget - displayedValue);
  return <article className={featured ? "progress-card featured" : "progress-card"} style={{ "--progress": `${percentage * 3.6}deg` } as React.CSSProperties}><div className="progress-ring"><div><strong>{Math.round(value)}</strong><span>{unit}</span></div></div><div><span className="progress-label">{label}</span><p><strong>{Math.round(remaining)}</strong> {unit} restantes</p><small>Objetivo: {Math.round(target)} {unit}</small></div></article>;
}

function ErrorState({ error, retry }: { error: Error; retry(): void }) {
  const message = error instanceof ApiRequestError ? error.message : "Não foi possível carregar o dashboard.";
  return <div className="error-state" role="alert"><h2>Não conseguimos abrir o teu dia</h2><p>{message}</p><button className="button button-secondary" onClick={retry}>Tentar novamente</button></div>;
}

function formatDate(date: string) { return new Intl.DateTimeFormat("pt-PT", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${date}T12:00:00`)); }
function mealTypeLabel(type: string) { return ({ breakfast: "Pequeno-almoço", lunch: "Almoço", dinner: "Jantar", snack: "Lanche", other: "Refeição" } as Record<string, string>)[type] ?? "Refeição"; }

