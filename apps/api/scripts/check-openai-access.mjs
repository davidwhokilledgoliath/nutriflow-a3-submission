import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const key = readFileSync(0, "utf8").trim();
const model = "gpt-5.6-luna";
const approvedCodes = new Set([
  "invalid_api_key", "model_not_found", "insufficient_permissions", "permission_denied", "missing_scope",
  "insufficient_quota", "credit_balance_exhausted", "project_spend_limit_exceeded", "country_region_territory_not_supported",
  "invalid_request_error", "invalid_json_schema", "unsupported_value", "rate_limit_exceeded",
]);

async function request(path, payload) {
  const response = await fetch(`https://api.openai.com/v1/${path}`, {
    method: payload ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, ...(payload ? { "Content-Type": "application/json" } : {}) },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
    redirect: "error",
    signal: AbortSignal.timeout(25_000),
  });
  const data = await response.json().catch(() => null);
  const error = data?.error;
  const detail = approvedCodes.has(error?.code) ? `; ${error.code}` : "";
  const knownMissingPermissions = [...new Set((String(error?.message ?? "").match(/(?:api\.)?(?:model\.request|model\.read|responses\.write)/g) ?? []))];
  const scopes = knownMissingPermissions.length ? `; permissões indicadas: ${knownMissingPermissions.join(", ")}` : "";
  console.log(`${path}: HTTP ${response.status}${detail}${scopes}`);
  return response.ok ? data : null;
}

async function run() {
  if (!/^sk-[A-Za-z0-9_-]{20,}$/.test(key)) throw new Error("Invalid key format");
  const models = await request("models");
  if (!models) { process.exitCode = 1; return; }
  if (!models.data?.some(({ id }) => id === model)) {
    console.log(`O modelo ${model} não está disponível para esta chave.`);
    process.exitCode = 1;
    return;
  }
  console.log(`Modelo disponível: ${model}`);
  const result = await request("responses", {
    model, store: false, reasoning: { effort: "none" }, max_output_tokens: 64,
    input: "Teste sintético. Devolve exatamente o texto OK.",
  });
  if (!result || result.status !== "completed") { process.exitCode = 1; return; }
  console.log("Chave e permissão de escrita para Responses verificadas.");
  if (process.argv[2] === "--install") {
    const cli = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
    const upload = spawnSync(process.execPath, [cli, "secret", "put", "OPENAI_API_KEY", "--name", "nutriflow"], {
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      input: key,
      stdio: ["pipe", "pipe", "pipe"],
      timeout: 45_000,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_LOG: "none" },
    });
    if (upload.status !== 0) throw new Error("Cloudflare upload failed");
    console.log("A mesma chave validada foi instalada no Worker NutriFlow.");
  }
}

run().catch(() => {
  console.error("Não foi possível concluir a verificação local. Nenhuma credencial foi apresentada.");
  process.exitCode = 1;
});
