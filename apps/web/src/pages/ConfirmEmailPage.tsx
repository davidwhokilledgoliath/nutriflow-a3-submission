import { useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { confirmationOptions, confirmationPath, emailDeliveryError, normalizeEmail, validEmail } from "../auth/confirmation";
import { AuthLayout } from "../components/AuthLayout";
import { supabase } from "../lib/supabase";

const linkError = "Este link expirou, já foi usado ou é inválido. Se já confirmaste o email, podes iniciar sessão. Caso contrário, pede um novo email de confirmação.";
const connectionError = "Não foi possível contactar o serviço de autenticação. Tenta novamente.";

export function ConfirmationRoute({ fallback }: { fallback?: ReactNode }) {
  const { search, hash } = useLocation();
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.slice(1));
  const hasError = [query, fragment].some((params) => params.has("error") || params.has("error_code"));

  if (hasError) return <Navigate to={confirmationPath} replace state={{ linkFailed: true }} />;
  return fallback ?? <ConfirmEmailPage />;
}

function ConfirmEmailPage() {
  const { user } = useAuth();
  const { state } = useLocation();
  const [email, setEmail] = useState(typeof state?.email === "string" ? state.email : "");
  const [error, setError] = useState<string | null>(state?.linkFailed ? linkError : null);
  const [notice, setNotice] = useState<string | null>(state?.signupRequested
    ? "Se o registo estiver pendente, receberás um email com um link de confirmação." : null);
  const [pending, setPending] = useState(false);

  if (user) return <Navigate to="/app" replace />;

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const address = normalizeEmail(email);
    if (!validEmail(address)) {
      setError("Indica o endereço de email usado no registo.");
      return;
    }
    setPending(true);
    try {
      const { error: resendError } = await supabase.auth.resend({ type: "signup", email: address, options: confirmationOptions() });
      if (resendError) {
        setError(emailDeliveryError(resendError.code) ?? "Não foi possível reenviar o email de confirmação. Tenta novamente.");
        return;
      }
      setNotice("Se o registo ainda estiver pendente, receberás outro email. Abre o link da mensagem mais recente. Se já confirmaste o email, inicia sessão.");
    } catch {
      setError(connectionError);
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout>
      <h1>Confirma o teu email</h1>
      <p>Abre o link do email de confirmação. Podes pedir um novo email se a mensagem não chegou ou se o link deixou de funcionar.</p>
      <form onSubmit={resend} noValidate>
        <label>Email<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {notice && <div className="alert alert-success" role="status">{notice}</div>}
        <button className="button button-primary button-full" disabled={pending}>{pending ? "A reenviar…" : "Reenviar email de confirmação"}</button>
      </form>
      <p className="auth-switch">Já confirmaste o email? <Link to="/login">Iniciar sessão</Link></p>
    </AuthLayout>
  );
}
