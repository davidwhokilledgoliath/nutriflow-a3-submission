// Only an idempotency key and a one-way fingerprint survive a page reload.
// Never persist the participation code or grant in browser storage.
const attempts = new Map<string, string>();
export async function educationRedemptionKey(code: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code)));
  const storageKey = `nutriflow-education-attempt:${Array.from(hash, b => b.toString(16).padStart(2, "0")).join("")}`;
  let stored = attempts.get(storageKey);
  try { stored = sessionStorage.getItem(storageKey) ?? stored; } catch { /* Restricted browser storage: retain an in-memory retry key. */ }
  if (stored) return stored;
  const key = crypto.randomUUID();
  attempts.set(storageKey, key);
  try { sessionStorage.setItem(storageKey, key); } catch { /* The current page can still retry safely. */ }
  return key;
}

export function educationReturnPath(value: unknown): string {
  return import.meta.env.VITE_EDUCATION_ENABLED === "true" && typeof value === "string" && /^\/app\/education(?:#activityCode=[a-f0-9]{48})?$/.test(value) ? value : "/app";
}
