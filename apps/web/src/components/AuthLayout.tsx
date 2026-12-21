import type { PropsWithChildren } from "react";
import { Logo } from "./Logo";

export function AuthLayout({ children }: PropsWithChildren) {
  return (
    <div className="auth-layout">
      <div className="auth-brand-panel">
        <Logo />
        <blockquote>“Registar uma refeição deve demorar menos do que escolher o que comer.”</blockquote>
        <p>Valores nutricionais são estimativas para autoacompanhamento, não aconselhamento médico.</p>
      </div>
      <main className="auth-main">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  );
}
