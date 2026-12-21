import { execFileSync } from "node:child_process";
import { createHash, createHmac, pbkdf2Sync, randomBytes, randomUUID, X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseEnv } from "node:util";
import { Client } from "pg";

const apiDir = fileURLToPath(new URL("../", import.meta.url));
const wrangler = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
const resource = "nutriflow-postgres";
const caName = "nutriflow-supabase-root-2021";
let stage = "preflight";

function requireThat(condition) {
  if (!condition) throw new Error("Precondition not met");
}

function wranglerJson(...args) {
  return JSON.parse(execFileSync(process.execPath, [wrangler, ...args], {
    cwd: apiDir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 20_000,
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  }));
}

function cloudflare(account, token) {
  return async (route, body) => {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/${route}`, {
      method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(25_000),
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const answer = await r.json().catch(() => null);
    if (!r.ok || answer?.success !== true) {
      const e = new Error("Cloudflare request failed");
      e.status = r.status;
      e.apiCodes = (answer?.errors ?? []).map(({ code }) => code).filter(Number.isSafeInteger);
      const ray = r.headers.get("cf-ray");
      if (/^[a-f0-9]{16}-[A-Z]{3}$/.test(ray ?? "")) e.ray = ray;
      throw e;
    }
    return answer.result;
  };
}

export function createScramVerifier(password, salt = randomBytes(16)) {
  // The generated password is ASCII; no SASLprep conversion is needed.
  const saltPassword = pbkdf2Sync(password, salt, 4096, 32, "sha256");
  try {
    const key = (label) => createHmac("sha256", saltPassword).update(label).digest();
    const server = key("Server Key").toString("base64");
    const stored = createHash("sha256").update(key("Client Key")).digest("base64");
    return `SCRAM-SHA-256$4096:${salt.toString("base64")}$${stored}:${server}`;
  } finally {
    saltPassword.fill(0);
  }
}

async function useClient(config, action) {
  const client = new Client(config);
  try {
    await client.connect();
    return await action(client);
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function setAppLogin(client, verifier) {
  // Only a locally computed SCRAM verifier with a strict alphabet can enter SQL.
  requireThat(/^SCRAM-SHA-256\$4096:[A-Za-z0-9+/]{22}==\$[A-Za-z0-9+/]{43}=:[A-Za-z0-9+/]{43}=$/.test(verifier));
  await client.query("BEGIN");
  try {
    stage = "database-log-safety";
    // Supabase's documented one-transaction fallback; never change role or database defaults.
    // https://supabase.com/kb/troubleshooting/provisioning-credentials-without-log-exposure
    const { rows: [features] } = await client.query(`SELECT
      current_setting('pgaudit.log', true) IS NOT NULL AS audit_present,
      current_setting('pg_stat_statements.track', true) IS NOT NULL AS stats_present,
      coalesce(current_setting('auto_explain.log_min_duration', true), '-1') <> '-1' AS explain_enabled,
      current_setting('log_min_duration_sample') = '-1' AS sample_disabled,
      current_setting('log_transaction_sample_rate')::numeric = 0 AS transaction_sample_disabled`);
    requireThat(features);
    const protections = [
      ["log_statement", "none"],
      ["log_min_error_statement", "panic"],
      ["log_min_messages", "fatal"],
      ["log_min_duration_statement", "-1"],
    ];
    // Managed PostgreSQL may not grant SET on these settings. If the current
    // values are already safe, leave them alone; the guard below still checks them.
    if (!features.sample_disabled) protections.push(["log_min_duration_sample", "-1"]);
    if (!features.transaction_sample_disabled) protections.push(["log_transaction_sample_rate", "0"]);
    if (features.stats_present) protections.push(["pg_stat_statements.track", "none"]);
    if (features.audit_present) protections.push(["pgaudit.log", "none"]);
    if (features.explain_enabled) protections.push(["auto_explain.log_min_duration", "-1"]);
    for (const [setting, value] of protections) {
      stage = `database-log-safety: ${setting}`;
      await client.query(`SET LOCAL ${setting} = '${value}'`);
    }
    stage = "database-log-safety: verification";
    const { rows: [safety] } = await client.query(`SELECT
      current_setting('log_statement') = 'none' AS statement_log,
      current_setting('log_min_error_statement') = 'panic' AS error_statement,
      current_setting('log_min_messages') = 'fatal' AS error_details,
      current_setting('log_min_duration_statement') = '-1' AS slow_queries,
      current_setting('log_min_duration_sample') = '-1' AS query_sampling,
      current_setting('log_transaction_sample_rate')::numeric = 0 AS transaction_sampling,
      coalesce(current_setting('pg_stat_statements.track', true), 'none') = 'none' AS statement_stats,
      coalesce(current_setting('pgaudit.log', true), 'none') = 'none' AS audit,
      coalesce(current_setting('auto_explain.log_min_duration', true), '-1') = '-1' AS plan_log,
      NOT current_setting('debug_print_parse')::boolean
        AND NOT current_setting('debug_print_rewritten')::boolean
        AND NOT current_setting('debug_print_plan')::boolean AS debug_output`);
    requireThat(safety && Object.keys(safety).length === 10);
    const failedGuards = Object.entries(safety).filter(([, enabled]) => enabled !== true).map(([name]) => name);
    if (failedGuards.length) stage += ` (${failedGuards.join(", ")})`;
    requireThat(failedGuards.length === 0);
    stage = "database-role-check";
    const { rows: [role] } = await client.query(`SELECT rolcanlogin, rolbypassrls, rolsuper, rolcreaterole,
      rolcreatedb, rolreplication FROM pg_roles WHERE rolname='nutriflow_app'`);
    requireThat(role && Object.values(role).every((flag) => flag === false));
    stage = "database-role-enable";
    // PostgreSQL's ALTER ROLE cannot bind parameters. As with psql's \password,
    // send only the verifier in a standard single-quoted clause after verifying the guard.
    await client.query(`ALTER ROLE nutriflow_app LOGIN PASSWORD '${verifier}'`);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw e;
  }
}

async function asOwner(client, owner, action) {
  await client.query("BEGIN");
  try {
    await client.query("SELECT set_config('nutriflow.user_id', $1::text, true)", [owner]);
    const result = await action(client);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw e;
  }
}

async function checkPersistenceAndIsolation(admin, app) {
  const owner = randomUUID();
  const other = randomUUID();
  const emailA = `nutriflow-smoke-${owner}@example.test`;
  const emailB = `nutriflow-smoke-${other}@example.test`;
  await useClient(admin, (client) => client.query(
    "INSERT INTO auth.users (id, email, aud, role) VALUES ($1,$2,'authenticated','authenticated'),($3,$4,'authenticated','authenticated')",
    [owner, emailA, other, emailB],
  ));
  let testFailure;
  try {
    const meal = await useClient(app, (client) => asOwner(client, owner, async (tx) => {
      const { rows: [row] } = await tx.query(
        "INSERT INTO public.meals (user_id, name, eaten_at) VALUES ($1,'NutriFlow smoke test',now()) RETURNING id",
        [owner],
      );
      await tx.query(`INSERT INTO public.meal_items
        (meal_id, position, name, quantity, unit, source, calories_kcal, protein_g, carbohydrate_g, fat_g)
        VALUES ($1,0,'Fixture',100,'g','manual',100,10,10,4)`, [row.id]);
      return row.id;
    }));
    await useClient(app, async (client) => {
      await asOwner(client, owner, async (tx) => {
        const { rows: [row] } = await tx.query(
          "SELECT calories_kcal::int AS kcal FROM public.meal_totals WHERE meal_id=$1", [meal],
        );
        requireThat(row?.kcal === 100);
      });
      const withoutContext = await client.query(
        "SELECT 1 FROM public.meal_totals WHERE meal_id=$1", [meal],
      );
      requireThat(withoutContext.rowCount === 0);
      await asOwner(client, other, async (tx) => {
        const hidden = await tx.query("SELECT 1 FROM public.meal_totals WHERE meal_id=$1", [meal]);
        const blocked = await tx.query("UPDATE public.meals SET name='Must not persist' WHERE id=$1", [meal]);
        requireThat(hidden.rowCount === 0 && blocked.rowCount === 0);
      });
    });
  } catch (error) {
    testFailure = error;
  }
  try {
    const deleted = await useClient(admin, (client) => client.query(
      "DELETE FROM auth.users WHERE (id=$1 AND email=$2) OR (id=$3 AND email=$4)",
      [owner, emailA, other, emailB],
    ));
    requireThat(deleted.rowCount === 2);
  } catch (cause) {
    console.error("Não foi possível confirmar a limpeza dos dois registos de teste (@example.test).");
    throw cause;
  }
  if (testFailure) throw testFailure;
}

async function main() {
  const { SUPABASE_URL: url } = parseEnv(readFileSync(new URL("../.dev.vars", import.meta.url), "utf8"));
  requireThat(/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url ?? ""));
  const projectHost = new URL(url).hostname;
  const host = `db.${projectHost}`;
  const [sessionPooler, ...extra] = process.argv.slice(2);
  requireThat(extra.length === 0 && (!sessionPooler || /^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(sessionPooler)));
  const originHost = sessionPooler || host;
  const originUser = sessionPooler ? `nutriflow_app.${projectHost.split(".")[0]}` : "nutriflow_app";
  const { accounts } = wranglerJson("whoami", "--json");
  const account = accounts?.length === 1 && accounts[0].id;
  const auth = wranglerJson("auth", "token", "--json");
  requireThat(/^[a-f0-9]{32}$/.test(account || "") && auth.type === "oauth"
    && /^cfoat_[a-zA-Z0-9_.-]+$/.test(auth.token ?? ""));
  const cf = cloudflare(account, auth.token);
  const r = await fetch("https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt", {
    redirect: "error", signal: AbortSignal.timeout(10_000),
  });
  requireThat(r.ok);
  const ca = await r.text();
  const trusted = new X509Certificate(ca);
  requireThat(trusted.ca && trusted.subject.includes("Supabase Root 2021 CA"));
  const drives = await cf("hyperdrive/configs");
  requireThat(Array.isArray(drives) && !drives.some((d) => d.name === resource));
  const certs = (await cf("mtls_certificates")).filter((c) => c.name === caName && c.ca);
  requireThat(certs.length === 1 && /^[a-f0-9-]{32,36}$/.test(certs[0].id)
    && new X509Certificate(certs[0].certificates).fingerprint256 === trusted.fingerprint256);

  console.log("Verificações iniciais concluídas. A validar a ligação PostgreSQL.");
  stage = "database-login";
  const adminPassword = readFileSync(0, "utf8");
  requireThat(adminPassword.trim().length > 0 && adminPassword.length <= 512);
  const password = randomBytes(32).toString("base64url");
  const db = {
    host, port: 5432, database: "postgres", ssl: { ca, rejectUnauthorized: true },
    application_name: "nutriflow-provision", connectionTimeoutMillis: 10_000, query_timeout: 10_000,
  };
  const admin = { ...db, user: "postgres", password: adminPassword };
  const app = { ...db, user: "nutriflow_app", password };
  await useClient(admin, (client) => setAppLogin(client, createScramVerifier(password)));
  console.log("Login dedicado ativado.");

  try {
    stage = "database-access";
    await useClient(app, async (client) => {
      const { rows: [check] } = await client.query(`SELECT current_user AS role,
      NOT EXISTS (SELECT 1 FROM public.meal_totals) AS fail_closed,
      NOT has_schema_privilege(current_user, 'public', 'CREATE') AS cannot_create,
      NOT has_table_privilege(current_user, 'public.meals', 'DELETE') AS cannot_delete_meals`);
      requireThat(check?.role === "nutriflow_app" && check.fail_closed && check.cannot_create && check.cannot_delete_meals);
    });
    console.log("Login e permissões essenciais verificados no PostgreSQL real.");

    await checkPersistenceAndIsolation(admin, app);
    console.log("Persistência e isolamento verificados em ligações independentes; registos de teste removidos.");

    if (sessionPooler) {
      stage = "session-pooler";
      await useClient({ ...app, host: originHost, user: originUser }, async (client) => {
        const { rows: [check] } = await client.query(`SELECT current_user AS role,
          NOT EXISTS (SELECT 1 FROM public.meal_totals) AS fail_closed`);
        requireThat(check?.role === "nutriflow_app" && check.fail_closed);
        await client.query("BEGIN");
        await client.query("SELECT set_config('nutriflow.user_id', $1::text, true)", [randomUUID()]);
        await client.query("COMMIT");
        const { rows: [after] } = await client.query(
          "SELECT nullif(current_setting('nutriflow.user_id', true), '') IS NULL AS cleared",
        );
        requireThat(after?.cleared === true);
      });
      console.log("Session pooler validado com TLS, login dedicado e isolamento de transações.");
    }

    stage = "hyperdrive-create";
    const result = await cf("hyperdrive/configs", {
      name: resource,
      origin: { database: "postgres", host: originHost, port: 5432, scheme: "postgresql", user: originUser, password },
      caching: { disabled: true }, origin_connection_limit: 5,
      mtls: { sslmode: "verify-full", ca_certificate_id: certs[0].id },
    });
    requireThat(result?.name === resource && /^[a-f0-9]{32}$/.test(result.id) && result.caching?.disabled === true);
    console.log("Hyperdrive criado, com TLS verificado e cache desativada. Nenhum Worker foi publicado.");
  } catch (error) {
    // Reverse only this run's new login, and only if no binding was created.
    try {
      requireThat(stage === "database-access" || stage === "session-pooler"
        || (error?.status >= 400 && error.status < 500 && error.status !== 408));
      const current = await cf("hyperdrive/configs");
      requireThat(Array.isArray(current) && !current.some((d) => d.name === resource));
      await useClient(admin, (client) => client.query("ALTER ROLE nutriflow_app NOLOGIN PASSWORD NULL"));
      console.log("O login novo foi revertido; nenhum Hyperdrive foi associado.");
    } catch {
      console.error("A reversão não foi confirmada. Verifica o estado antes de repetir.");
    }
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    const code = /^[A-Z0-9]{5}$/.test(error?.code ?? "") ? `; SQLSTATE ${error.code}` : "";
    const status = Number.isSafeInteger(error?.status) ? `; HTTP ${error.status}` : "";
    const api = Array.isArray(error?.apiCodes) && error.apiCodes.length ? `; Cloudflare ${error.apiCodes.join(",")}` : "";
    const ray = error?.ray ? `; referência ${error.ray}` : "";
    console.error(`A configuração parou na etapa ${stage}${code}${status}${api}${ray}. Não voltes a executar sem verificar o estado.`);
    process.exitCode = 1;
  });
}
