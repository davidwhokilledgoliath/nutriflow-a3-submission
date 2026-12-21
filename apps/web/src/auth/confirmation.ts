export const confirmationPath = "/auth/confirm";

export function confirmationOptions() {
  return { emailRedirectTo: new URL(confirmationPath, window.location.origin).href };
}

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function emailDeliveryError(code?: string) {
  if (code === "email_address_not_authorized") return "O envio de emails está limitado às contas autorizadas neste ambiente. Contacta o responsável pelo NutriFlow.";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit") return "Foram feitos demasiados pedidos. Aguarda um pouco antes de tentar novamente.";
  if (code === "email_address_invalid") return "Verifica o endereço de email e tenta novamente.";
  return null;
}
