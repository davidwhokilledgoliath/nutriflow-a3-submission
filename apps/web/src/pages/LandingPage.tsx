import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { Logo } from "../components/Logo";

export function LandingPage() {
  const { user, loading } = useAuth();
  return (
    <div className="landing">
      <header className="landing-header">
        <Logo />
        <div className="header-actions" aria-busy={loading}>
          {!loading && (user ? <Link className="button button-primary" to="/app">Ir ao dashboard</Link> : <>
            <Link className="button button-ghost" to="/login">Entrar</Link>
            <Link className="button button-primary" to="/register">Criar conta</Link>
          </>)}
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">Nutrição sem folhas de cálculo</p>
            <h1>Conta o que comeste.<br /><em>Nós organizamos o resto.</em></h1>
            <p className="hero-lead">Regista refeições em linguagem natural, confirma as fontes e acompanha calorias e macronutrientes num só lugar.</p>
            <div className="hero-actions" aria-busy={loading}>
              {!loading && (user ? <Link className="button button-primary button-large" to="/app">Ir ao dashboard</Link>
                : <Link className="button button-primary button-large" to="/register">Começar gratuitamente</Link>)}
              <span>Sem conselhos clínicos. Tu tens sempre a última palavra.</span>
            </div>
          </div>
          <div className="hero-card" aria-label="Exemplo de registo de refeição">
            <img className="hero-photo" src="/meal-hero.webp" alt="" width="1200" height="900" fetchPriority="high" />
            <div className="chat-bubble">Almocei salmão grelhado, arroz e uma salada pequena.</div>
            <div className="analysis-card">
              <div className="analysis-status"><span className="status-dot" /> Pronto para rever</div>
              <div className="food-row"><span>Salmão grelhado</span><strong>180 g</strong></div>
              <div className="food-row"><span>Arroz branco</span><strong>150 g</strong></div>
              <div className="food-row"><span>Salada mista</span><strong>80 g</strong></div>
              <div className="macro-preview"><strong>612 kcal</strong><span>42 g proteína</span></div>
            </div>
          </div>
        </section>
        <section className="trust-row" aria-label="Como funciona">
          <div><span>Descreve</span><p>Escreve como falas.</p></div>
          <div><span>Revê</span><p>Confirma quantidades e fontes.</p></div>
          <div><span>Acompanha</span><p>Vê o teu dia ganhar forma.</p></div>
        </section>
      </main>
    </div>
  );
}

