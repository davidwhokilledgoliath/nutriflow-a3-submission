import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Logo } from "./Logo";
import { useAuth } from "../auth/AuthProvider";
import { educationEnabled } from "../pages/EducationPage";

export function AppShell() {
  const { signOut, user } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="app-shell">
      <header className="app-header">
        <Logo />
        <nav aria-label="Navegação principal">
          <NavLink to="/app" end>Hoje</NavLink>
          <NavLink to="/app/history">Histórico</NavLink>
          <NavLink to="/app/goals">Objetivos</NavLink>
          {educationEnabled && <NavLink to="/app/education">Educação</NavLink>}
        </nav>
        <div className="account-menu">
          <span className="account-email" title={user?.email}>{user?.email}</span>
          <button className="button button-ghost button-small" onClick={async () => {
            await signOut();
            navigate("/");
          }}>Sair</button>
        </div>
      </header>
      <main className="app-main"><Outlet /></main>
      <nav className="mobile-nav" aria-label="Navegação móvel">
        <NavLink to="/app" end>Hoje</NavLink>
        <NavLink to="/app/history">Histórico</NavLink>
        <NavLink to="/app/goals">Objetivos</NavLink>
        {educationEnabled && <NavLink to="/app/education">Educação</NavLink>}
      </nav>
    </div>
  );
}

