import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthPage } from "./AuthPage";
import { ConfirmationRoute } from "./ConfirmEmailPage";

const auth = vi.hoisted(() => ({ signUp: vi.fn(), signInWithPassword: vi.fn(), resend: vi.fn(), useAuth: vi.fn() }));
vi.mock("../lib/supabase", () => ({ supabase: { auth } }));
vi.mock("../auth/AuthProvider", () => ({ useAuth: auth.useAuth }));

const email = "tester@example.org";
const redirect = `${window.location.origin}/auth/confirm`;

function CurrentUrl() {
  const { pathname, search, hash } = useLocation();
  return <output aria-label="Current URL">{pathname}{search}{hash}</output>;
}

function open(path: string) {
  render(<MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/" element={<ConfirmationRoute fallback={<h1>NutriFlow</h1>} />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/auth/confirm" element={<ConfirmationRoute />} />
      <Route path="/app" element={<h1>Área autenticada</h1>} />
    </Routes>
    <CurrentUrl />
  </MemoryRouter>);
  return userEvent.setup();
}

describe("signup email confirmation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    auth.useAuth.mockReturnValue({ user: null });
  });
  afterEach(cleanup);

  it("requests a signup email and shows the confirmation instructions", async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    const user = open("/register");
    await user.type(screen.getByLabelText("Email"), "Tester@Example.org");
    await user.type(screen.getByLabelText("Password"), "test-password");
    await user.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(auth.signUp).toHaveBeenCalledWith({ email, password: "test-password", options: { emailRedirectTo: redirect } });
    expect(await screen.findByRole("heading", { name: "Confirma o teu email" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue(email);
    expect(screen.getByText(/email com um link de confirmação/i)).toBeInTheDocument();
    expect(auth.resend).not.toHaveBeenCalled();
  });

  it("opens the app once the Supabase callback establishes a session", async () => {
    auth.useAuth.mockReturnValue({ user: { id: "test-user" } });
    open("/auth/confirm");
    expect(await screen.findByRole("heading", { name: "Área autenticada" })).toBeInTheDocument();
  });

  it.each(["/#error=access_denied&error_code=otp_expired", "/auth/confirm?error_code=otp_expired"])(
    "cleans a rejected legacy callback and offers recovery from %s", async (path) => {
      open(path);
      expect(await screen.findByRole("alert")).toHaveTextContent(/link expirou, já foi usado ou é inválido/i);
      expect(screen.getByLabelText("Current URL")).toHaveTextContent(/^\/auth\/confirm$/);
      expect(screen.getByRole("button", { name: "Reenviar email de confirmação" })).toBeEnabled();
      expect(screen.getByRole("link", { name: "Iniciar sessão" })).toHaveAttribute("href", "/login");
      expect(auth.resend).not.toHaveBeenCalled();
    },
  );

  it("requests a new signup link after a failed callback", async () => {
    auth.resend.mockResolvedValue({ error: null });
    const user = open("/auth/confirm#error=access_denied&error_code=otp_expired");
    await screen.findByRole("alert");
    await user.type(screen.getByLabelText("Email"), email);
    await user.click(screen.getByRole("button", { name: "Reenviar email de confirmação" }));
    expect(auth.resend).toHaveBeenCalledWith({ type: "signup", email, options: { emailRedirectTo: redirect } });
    expect(screen.getByText(/abre o link da mensagem mais recente/i)).toBeInTheDocument();
  });

  it("offers resend after login with an unconfirmed account and reports a send rate limit", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: "email_not_confirmed" } });
    auth.resend.mockResolvedValue({ error: { code: "over_email_send_rate_limit" } });
    const user = open("/login");
    await user.type(screen.getByLabelText("Email"), email);
    await user.type(screen.getByLabelText("Password"), "test-password");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("heading", { name: "Confirma o teu email" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue(email);
    await user.click(screen.getByRole("button", { name: "Reenviar email de confirmação" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/demasiados pedidos/i);
  });
});
