import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useLocation } from "react-router-dom";
import { educationReturnPath } from "../lib/education-handoff";
import { useAuth } from "../auth/AuthProvider";
import { confirmationOptions, confirmationPath, emailDeliveryError, normalizeEmail, validEmail } from "../auth/confirmation";
import { AuthLayout } from "../components/AuthLayout";
import { supabase } from "../lib/supabase";

function authMessage(mode: "login" | "register", code?: string): string {
  if (code === "weak_password") return "Escolhe uma password mais forte e tenta novamente.";
  return emailDeliveryError(code) ?? (mode === "login"
    ? "Não foi possível entrar. Confirma os dados e tenta novamente."
    : "Não foi possível criar a conta. Tenta novamente.");
}

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = educationReturnPath((location.state as { from?: unknown } | null)?.from);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={destination} replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const address = normalizeEmail(email);
    if (!validEmail(address) || !password || (mode === "register" && password.length < 8)) {
      setError(mode === "register" ? "Indica um email válido e uma password com pelo menos 8 caracteres." : "Indica o email e a password.");
      return;
    }
    setSubmitting(true);
    try {
      const result = mode === "register"
        ? await supabase.auth.signUp({ email: address, password, options: confirmationOptions() })
        : await supabase.auth.signInWithPassword({ email: address, password });
      if (result.error) {
        if (mode === "login" && result.error.code === "email_not_confirmed") {
          navigate(confirmationPath, { state: { email: address }, replace: true });
          return;
        }
        setError(authMessage(mode, result.error.code));
        return;
      }
      if (mode === "register" && !result.data.session) {
        navigate(confirmationPath, { state: { email: address, signupRequested: true }, replace: true });
        return;
      }
      navigate(mode === "register" ? "/onboarding" : destination);
    } catch {
      setError("Não foi possível contactar o serviço de autenticação. Tenta novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <p className="eyebrow">{mode === "login" ? "Bem-vindo de volta" : "O teu diário começa aqui"}</p>
      <h1>{mode === "login" ? "Iniciar sessão" : "Criar conta"}</h1>
      <p>{mode === "login" ? "Continua de onde paraste." : "Define os teus objetivos e regista a primeira refeição."}</p>
      <form onSubmit={submit} noValidate>
        <label>Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <button className="button button-primary button-full" disabled={submitting}>{submitting ? "A processar…" : mode === "login" ? "Entrar" : "Criar conta"}</button>
      </form>
      <p className="auth-switch">{mode === "login" ? "Ainda não tens conta?" : "Já tens conta?"} <Link to={mode === "login" ? "/register" : "/login"}>{mode === "login" ? "Criar conta" : "Entrar"}</Link></p>
      {mode === "login" && <p className="auth-switch"><Link to={confirmationPath}>Reenviar email de confirmação</Link></p>}
    </AuthLayout>
  );
}

