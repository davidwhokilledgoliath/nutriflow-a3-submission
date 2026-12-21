import { readFile } from "node:fs/promises";
import { URL } from "node:url";
import { resolve } from "node:path";
import process from "node:process";
import console from "node:console";
const path = process.argv[2];
if (!path) throw Error("Pass the separately approved local staging configuration path.");
const text = await readFile(resolve(path), "utf8");
if (/example\.invalid|example-project|replace_me|0{32}/.test(text)) throw Error("Unresolved staging placeholders; release blocked.");
const config = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));
if (config.name !== "nutriflow-a3-staging") throw Error("Only the independent staging Worker name is permitted.");
if (config.vars?.EDUCATION_ISKRA_MODE !== "real") throw Error("Real integration not enabled in the proposed staging configuration.");
if (Object.keys(config.vars ?? {}).some(key => /API_KEY|SECRET|PASSWORD|TOKEN|ISKRA_INBOUND_KEY|ISKRA_OUTBOUND_KEY|DATABASE_URL/.test(key))) throw Error("Server secrets must use secret bindings, never plaintext vars.");
for (const key of ["APP_ORIGIN", "SUPABASE_URL", "ISKRA_API_ORIGIN"]) {
  const url = new URL(config.vars[key]);
  if (url.protocol !== "https:" || url.origin !== config.vars[key]) throw Error("Staging origins must be HTTPS origins without a path.");
}
if (config.vars?.ISKRA_API_BASE_PATH && (config.vars.ISKRA_API_BASE_PATH !== config.vars.ISKRA_API_BASE_PATH.trim() || !/^(\/[A-Za-z0-9_-]+)+$/.test(config.vars.ISKRA_API_BASE_PATH))) throw Error("Unsafe partner base path.");
const binding = config.hyperdrive?.find(value => value.binding === "HYPERDRIVE");
if (!binding || !/^[a-f0-9]{32}$/.test(binding.id)) throw Error("Missing isolated Hyperdrive binding.");
const production = JSON.parse(await readFile(new URL("../apps/api/wrangler.jsonc", import.meta.url), "utf8"));
if (production.hyperdrive?.some(value => value.id === binding.id)) throw Error("Reusing the A2 production Hyperdrive is forbidden.");
console.log("Static staging checks passed. Secrets, remote permissions and release authorisation are still required. No deployment performed.");
