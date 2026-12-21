import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const apiDir = fileURLToPath(new URL("../", import.meta.url));
const cli = join(apiDir, "node_modules/wrangler/bin/wrangler.js");
const args = process.argv.slice(2);
const dryRun = args.length === 1 && args[0] === "--dry-run";
const childEnv = { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_LOG: "none" };

function requireThat(condition, stage) {
  if (!condition) throw new Error(stage);
}

function cliJson(...argv) {
  return JSON.parse(execFileSync(process.execPath, [cli, ...argv], {
    cwd: apiDir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 20_000, env: childEnv,
  }));
}

async function main() {
  requireThat(args.length === 0 || dryRun, "invalid arguments");
  const cfg = JSON.parse(readFileSync(join(apiDir, "wrangler.jsonc"), "utf8"));
  requireThat(cfg.name === "nutriflow" && cfg.workers_dev === true && cfg.preview_urls === false &&
    !cfg.routes?.length && !cfg.route && !cfg.env, "routing preflight");
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = parseEnv(readFileSync(join(apiDir, ".dev.vars"), "utf8"));
  requireThat(/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(SUPABASE_URL ?? "") &&
    /^sb_publishable_[a-zA-Z0-9_-]+$/.test(SUPABASE_PUBLISHABLE_KEY ?? ""), "Supabase public config");
  const { accounts } = cliJson("whoami", "--json");
  const { token, type } = cliJson("auth", "token", "--json");
  const account = accounts?.length === 1 && accounts[0].id;
  requireThat(/^[a-f0-9]{32}$/.test(account || "") && type === "oauth" && token, "Cloudflare account");
  const originResponse = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/subdomain`, {
    headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal: AbortSignal.timeout(10_000),
  });
  const details = await originResponse.json();
  const subdomain = details.result?.subdomain;
  requireThat(originResponse.ok && details.success === true && /^[a-z0-9-]+$/.test(subdomain ?? ""), "workers.dev preflight");
  const origin = `https://nutriflow.${subdomain}.workers.dev`;

  const dir = mkdtempSync(join(apiDir, ".wrangler", "publish-"));
  const file = join(dir, "worker.json");
  try {
    delete cfg.$schema;
    cfg.account_id = account;
    cfg.main = "../../src/index.ts";
    cfg.assets.directory = "../../../web/dist";
    cfg.vars = { APP_ORIGIN: origin, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY };
    writeFileSync(file, JSON.stringify(cfg), { encoding: "utf8", flag: "wx" });
    const result = spawnSync(process.execPath, [
      cli, "deploy", "--config", file, "--no-autoconfig",
      ...(dryRun ? ["--dry-run"] : []),
    ], { cwd: apiDir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120_000, env: childEnv });
    if (result.status !== 0) {
      const codes = [...`${result.stdout ?? ""}\n${result.stderr ?? ""}`.matchAll(/\[code:\s*(\d+)\]/gi)]
        .map(([, code]) => code);
      throw new Error(`Wrangler deploy${codes.length ? ` (Cloudflare ${codes.join(",")})` : ""}`);
    }
    console.log(`${dryRun ? "Dry run" : "Deployment"} completed: ${origin}`);
  } finally {
    rmSync(file, { force: true });
  }
}

main().catch((error) => {
  const message = /^(?:invalid arguments|routing preflight|Supabase public config|Cloudflare account|workers\.dev preflight|Wrangler deploy(?: \(Cloudflare [\d,]+\))?)$/.test(error?.message ?? "")
    ? error.message : "unexpected preflight error";
  console.error(`NutriFlow deployment stopped: ${message}`);
  process.exitCode = 1;
});
