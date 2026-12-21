import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { checkUsability } from "./smoke-usability.mjs";

/* global document, innerWidth -- used only inside Playwright's browser context */

const origin = "https://nutriflow.davi-furtado-df.workers.dev";
const sampleDescription = "Comi 100 g de couve roxa crua, 150 g de arroz cozido, 100 g de banana, 2 ovos cozidos e 100 g de frango.";
let stage = "configuração";
const safeCode = (value) => /^[A-Z_a-z0-9]{1,60}$/.test(value ?? "") ? value : "";

function fail(status, code) {
  const error = new Error("Smoke test failed");
  error.status = status;
  error.code = safeCode(code);
  throw error;
}

async function fetchJson(url, init) {
  const response = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(40_000) });
  return { response, data: await response.json().catch(() => null) };
}

async function app(token, path, expected = 200, method = "GET", payload) {
  const { response, data } = await fetchJson(`${origin}/api/v1${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(payload ? { "Content-Type": "application/json" } : {}),
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  if (response.status !== expected) fail(response.status, data?.code);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  return data;
}

async function takeEvidence(email, password, draftId, phase) {
  const browserModule = process.env.NUTRIFLOW_BROWSER_TEMP;
  if (!browserModule) return;
  const { chromium } = createRequire(join(browserModule, "run.cjs"))("playwright");
  const out = resolve("test-results", "nutriflow-production");
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport, timezoneId: "Europe/Lisbon", locale: "pt-PT" });
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      const suffix = viewport.width === 390 ? "mobile" : "desktop";
      const snapshot = async (name) => {
        stage = `captura ${name} (${suffix})`;
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
        await page.screenshot({ path: join(out, `${name}-${suffix}.png`), animations: "disabled",
          fullPage: !["07-revisao", "09-correcao"].includes(name), mask: [page.locator(".account-email")], maskColor: "#eaf0eb" });
      };
      if (phase === "review") {
        await page.goto(origin, { waitUntil: "domcontentloaded" });
        await page.getByRole("heading", { name: /Conta o que comeste/ }).waitFor();
        await snapshot("01-inicio");
        await page.goto(`${origin}/register`, { waitUntil: "domcontentloaded" });
        await page.getByRole("heading", { name: "Criar conta" }).waitFor();
        await snapshot("02-registo");
      }
      await page.goto(`${origin}/login`, { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: "Iniciar sessão" }).waitFor();
      if (phase === "review") await snapshot("03-login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Entrar" }).click();
      await page.waitForURL("**/app");
      await page.getByRole("heading", { name: "Olá, Teste." }).waitFor();
      if (phase === "review") {
        await page.goto(`${origin}/onboarding`, { waitUntil: "domcontentloaded" });
        await page.getByRole("heading", { name: "O que queres acompanhar?" }).waitFor();
        await snapshot("05-onboarding");
        await page.goto(`${origin}/app/log`, { waitUntil: "domcontentloaded" });
        await page.getByLabel("Descreve a refeição").fill(sampleDescription);
        await snapshot("06-descricao");
        await page.goto(`${origin}/app/review/${draftId}`, { waitUntil: "domcontentloaded" });
        await page.getByRole("heading", { name: "Confirma os detalhes" }).waitFor();
        await page.getByLabel("Alimento").first().waitFor();
        await page.getByRole("link", { name: /INSA/ }).first().waitFor();
        await snapshot("07-revisao");
        await context.close();
        continue;
      }
      await snapshot("04-dashboard");
      await page.goto(`${origin}/app/goals`, { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: "Objetivos nutricionais" }).waitFor();
      await snapshot("10-objetivos");
      // The API smoke already exercised confirmation and updates; avoid extra journal entries.
      await page.goto(`${origin}/app/history`, { waitUntil: "domcontentloaded" });
      const meal = page.getByRole("link").filter({ hasText: "Pequeno-almoço de teste" });
      await meal.waitFor();
      await snapshot("08-historico");
      await meal.click();
      await page.getByRole("button", { name: "Guardar correções" }).waitFor();
      await snapshot("09-correcao");
      await context.close();
    }
  } finally {
    await browser.close();
  }
  if (phase === "saved") console.log("Capturas reais de desktop e mobile em test-results/nutriflow-production.");
}

async function run() {
  const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: publicKey } = parseEnv(
    readFileSync(new URL("../.dev.vars", import.meta.url), "utf8"),
  );
  const passwordDb = readFileSync(0, "utf8");
  assert.match(url ?? "", /^https:\/\/[a-z0-9-]+\.supabase\.co$/);
  assert.match(publicKey ?? "", /^sb_publishable_[\w-]+$/);
  assert.ok(passwordDb.trim() && passwordDb.length < 512);
  const certificate = await fetch("https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt", {
    redirect: "error", signal: AbortSignal.timeout(10_000),
  });
  assert.ok(certificate.ok);
  const db = new Client({
    host: `db.${new URL(url).hostname}`, port: 5432, database: "postgres", user: "postgres",
    password: passwordDb, ssl: { ca: await certificate.text(), rejectUnauthorized: true },
    connectionTimeoutMillis: 8_000, query_timeout: 12_000, application_name: "nutriflow-e2e",
  });
  const auth = { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false };
  const plain = createClient(url, publicKey, { auth });
  const fixtures = [];

  async function fixture() {
    stage = "criar conta fictícia";
    const id = randomUUID();
    const email = `nutriflow-smoke-${id}@example.test`;
    const password = `Aa7!${randomBytes(24).toString("base64url")}`;
    const { rows: [extensions] } = await db.query(`SELECT n.nspname AS name
      FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='pgcrypto'`);
    assert.ok(["extensions", "public"].includes(extensions?.name));
    await db.query("BEGIN");
    try {
      await db.query("SET LOCAL log_statement = 'none'");
      await db.query("SET LOCAL log_min_duration_statement = '-1'");
      await db.query("SET LOCAL log_parameter_max_length = '0'");
      const { rows: [guards] } = await db.query(`SELECT
        current_setting('log_parameter_max_length_on_error') = '0'
        AND coalesce(current_setting('pgaudit.log_parameter', true),'off') = 'off'
        AND current_setting('log_transaction_sample_rate')::numeric = 0
        AND current_setting('log_min_duration_sample') = '-1' AS safe,
        current_setting('auto_explain.log_min_duration', true) IS NOT NULL AS plans`);
      assert.ok(guards.safe);
      if (guards.plans) await db.query("SET LOCAL auto_explain.log_min_duration = '-1'");
      await db.query(`INSERT INTO auth.users
        (id, instance_id, email, aud, role, encrypted_password, email_confirmed_at,
         raw_app_meta_data, raw_user_meta_data, confirmation_token, email_change,
         email_change_token_new, email_change_token_current, recovery_token, phone_change,
         phone_change_token, reauthentication_token, created_at, updated_at)
        VALUES ($1,'00000000-0000-0000-0000-000000000000',$2,'authenticated','authenticated',
          ${extensions.name}.crypt($3,${extensions.name}.gen_salt('bf')),now(),
          '{"provider":"email","providers":["email"]}','{}','','','','','','','','',now(),now())`,
      [id, email, password]);
      await db.query("COMMIT");
    } catch (e) {
      await db.query("ROLLBACK").catch(() => undefined);
      throw e;
    }
    fixtures.push({ id, email });
    stage = "iniciar sessão de teste";
    const login = await plain.auth.signInWithPassword({ email, password });
    if (login.error || !login.data.session?.access_token) fail(login.error?.status, login.error?.code);
    return { userId: id, token: login.data.session.access_token, email, password };
  }

  let failure;
  let outcomes;
  try {
    stage = "ligação de administração temporária";
    await db.connect();
    const foodDescriptions = process.argv.includes("--food-descriptions");
    const usability = foodDescriptions || process.argv.includes("--usability");
    if (usability) {
      stage = "verificar migração nutricional existente";
      const { rows: [row] } = await db.query(`SELECT
        EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public'
          AND table_name='meal_draft_items' AND column_name='nutrition_lookup_status') AS lookup_status,
        EXISTS(SELECT 1 FROM pg_enum WHERE enumtypid='public.nutrition_source'::regtype
          AND enumlabel='usda_food_data_central') AS usda`);
      assert.ok(row.lookup_status && row.usda);
      console.log("Migração nutricional existente verificada em leitura.");
    } else {
    stage = "auditoria de energia em registos anteriores";
    const audit = await db.query(readFileSync(new URL("../../../data/test/audit_nutrition_energy.sql", import.meta.url), "utf8"));
    const counts = audit.rows[0];
    console.log(`Auditoria em leitura: ${counts.confirmed_checked} itens confirmados; ${counts.matching_confirmed} com a assinatura 738 kcal; ${counts.suspects_confirmed} suspeitos confirmados; ${counts.suspects_drafts} candidatos suspeitos em rascunho.`);
    }
    const a = await fixture();
    const b = await fixture();
    stage = "verificar JWT e acesso anónimo";
    assert.equal((await app(a.token, "/auth/me")).userId, a.userId);
    assert.equal((await app(b.token, "/auth/me")).userId, b.userId);
    await app(null, "/dashboard", 401);

    stage = "onboarding e persistência por conta";
    assert.equal((await app(a.token, "/goals/current")).goal, null);
    const goal = { displayName: "Teste NutriFlow", focus: "wellness", timezone: "Europe/Lisbon",
      caloriesKcal: 2000, proteinG: 120, carbohydrateG: 240, fatG: 65 };
    const saved = (await app(a.token, "/goals/current", 200, "PUT", goal)).goal;
    assert.equal((await app(a.token, "/dashboard")).goal.id, saved.id);
    assert.equal((await app(b.token, "/goals/current")).goal, null);
    console.log("Login, objetivos, dashboard inicial e isolamento de objetivos verificados.");

    if (usability) {
      const caseOnly = await checkUsability({ app, a, b, origin, foodDescriptions, setStage: (value) => { stage = value; } });
      outcomes = { usability: true, caseOnly, foodDescriptions };
    } else {
    stage = "interpretar cinco alimentos genéricos com dados oficiais";
    const draft = (await app(a.token, "/meal-drafts", 201, "POST", {
      inputText: sampleDescription,
      mealType: "breakfast",
    })).draft;
    stage = "verificar rascunho estruturado";
    assert.equal(draft.status, "review");
    assert.equal(draft.items.length, 5);
    assert.ok(draft.items.every((item) => item.nutrients?.caloriesKcal > 0 && item.selectedCandidateId));
    const selected = draft.items.map((item) => item.candidates.find((candidate) => candidate.id === item.selectedCandidateId));
    assert.ok(selected.some((candidate) => candidate.source === "portfir_insa"));
    assert.ok(selected.some((candidate) => candidate.source === "usda_food_data_central"));
    const cabbageIndex = selected.findIndex((candidate) => candidate.source === "portfir_insa" && candidate.sourceRef === "564");
    assert.ok(cabbageIndex >= 0);
    assert.equal(draft.items[cabbageIndex].nutrients.caloriesKcal, 30);
    const chickenIndex = selected.findIndex((candidate) => candidate.source === "portfir_insa" && candidate.sourceRef === "246");
    assert.ok(chickenIndex >= 0);
    assert.equal(draft.items[chickenIndex].nutrients.caloriesKcal, 169);
    console.log("100 g de frango: 169 kcal (PortFIR). Couve roxa, arroz, banana e ovos calculados a partir de PortFIR/USDA.");

    stage = "pesquisar produtos comerciais reais no Open Food Facts";
    const branded = (await app(a.token, "/meal-drafts", 201, "POST", {
      inputText: "Comi 20 g de Nutella e bebi 200 ml de Coca-Cola original.", mealType: "snack",
    })).draft;
    assert.equal(branded.items.length, 2);
    for (const item of branded.items) {
      assert.ok(item.nutrients?.caloriesKcal > 0 && item.selectedCandidateId);
      assert.equal(item.candidates.find((candidate) => candidate.id === item.selectedCandidateId)?.source, "open_food_facts");
    }
    console.log("Nutella e Coca-Cola consultadas no Open Food Facts; unidades compatíveis e dados completos.");

    stage = "alternativas da barra Continente e pesquisa no mesmo rascunho";
    const barDraft = (await app(b.token, "/meal-drafts", 201, "POST", {
      inputText: "Comi 1 barra proteica Continente, não sei qual era o sabor.", mealType: "snack",
    })).draft;
    const bar = barDraft.items[0];
    assert.ok(bar.candidates.filter((candidate) => candidate.nutrientsPer100 && /way up/i.test(candidate.brand ?? "")).length >= 2);
    assert.equal(bar.selectedCandidateId, null);
    assert.equal(bar.quantity, 1);
    assert.equal(bar.unit, "unidade");
    const lookupPath = `/meal-drafts/${barDraft.id}/items/${bar.id}/nutrition-search`;
    const searchInput = { version: barDraft.version, displayName: "Barra proteica Continente caramelo", quantity: 1, unit: "unidade" };
    await app(a.token, lookupPath, 404, "POST", searchInput);
    const search = await app(b.token, lookupPath, 200, "POST", searchInput);
    const caramel = search.item.candidates.find((candidate) => candidate.sourceRef === "5601312106869" && candidate.nutrientsPer100);
    assert.ok(caramel);
    await app(b.token, lookupPath, 409, "POST", searchInput);
    const barReviewed = (await app(b.token, `/meal-drafts/${barDraft.id}`, 200, "PATCH", {
      version: search.version, mealType: barDraft.mealType, eatenAt: barDraft.eatenAt,
      items: [{ id: bar.id, displayName: search.item.displayName, quantity: 50, unit: "g", selectedCandidateId: caramel.id, nutrients: caramel.nutrientsPer100 }],
    })).draft;
    assert.equal(barReviewed.items[0].nutrients.caloriesKcal, Math.round(caramel.nutrientsPer100.caloriesKcal * 50) / 100);
    console.log("Barra Continente: várias variantes Way Up, nova pesquisa por caramelo sem refazer o rascunho e cálculo proporcional para 50 g.");

    stage = "recusar confirmação com informação indisponível";
    const unknown = (await app(a.token, "/meal-drafts", 201, "POST", {
      inputText: "Comi 40 g de bolachas da marca fictícia ZXQZVRLQ, que quero registar com essa marca.", mealType: "snack",
    })).draft;
    assert.ok(unknown.items.some((item) => item.nutrients === null));
    await app(a.token, `/meal-drafts/${unknown.id}/confirm`, 422, "POST", {
      name: "Não deve ser guardada", idempotencyKey: randomUUID(), version: unknown.version,
    });
    stage = "verificar que o rascunho ainda não entrou no diário";
    assert.equal((await app(a.token, "/meals")).meals.length, 0);
    await app(b.token, `/meal-drafts/${draft.id}`, 404);
    if (process.env.NUTRIFLOW_BROWSER_TEMP) {
      stage = "capturas da revisão em desktop e mobile";
      await takeEvidence(a.email, a.password, draft.id, "review");
    }

    stage = "rever e confirmar refeição";
    const items = draft.items.map((item, index) => ({
      id: item.id, displayName: item.displayName, quantity: index === cabbageIndex ? 150 : item.quantity, unit: item.unit,
      selectedCandidateId: item.selectedCandidateId, nutrients: item.nutrients,
    }));
    const reviewed = (await app(a.token, `/meal-drafts/${draft.id}`, 200, "PATCH", {
      version: draft.version, mealType: draft.mealType, eatenAt: draft.eatenAt, items,
    })).draft;
    assert.equal(reviewed.items[cabbageIndex].nutrients.caloriesKcal, 45);
    const input = { name: "Pequeno-almoço de teste", idempotencyKey: randomUUID(), version: reviewed.version };
    const { mealId } = await app(a.token, `/meal-drafts/${draft.id}/confirm`, 201, "POST", input);
    assert.equal((await app(a.token, `/meal-drafts/${draft.id}/confirm`, 201, "POST", input)).mealId, mealId);
    assert.equal((await app(a.token, "/meals")).meals.length, 1);

    stage = "corrigir refeição e recalcular dashboard";
    const detailPath = `/meals/${mealId}`;
    const meal = (await app(a.token, detailPath)).meal;
    assert.equal(meal.items[cabbageIndex].source, "portfir_insa");
    const checksum = (await app(a.token, "/dashboard")).totals.caloriesKcal;
    const updated = { ...meal, items: meal.items.map((item, i) => i === 0
      ? { ...item, nutrients: { ...item.nutrients, caloriesKcal: item.nutrients.caloriesKcal + 10 } } : item) };
    await app(a.token, detailPath, 200, "PUT", updated);
    assert.equal(Math.round(((await app(a.token, "/dashboard")).totals.caloriesKcal - checksum) * 100), 1_000);

    stage = "confirmar isolamento público";
    await app(b.token, detailPath, 404);
    await app(b.token, detailPath, 409, "PUT", updated);
    assert.deepEqual((await app(b.token, "/meals")).meals, []);
    for (const jwt of [null, b.token]) {
      const check = await fetchJson(`${url}/rest/v1/meals?select=id&limit=0`, {
        headers: { apikey: publicKey, ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) },
      });
      assert.ok([401, 403, 404].includes(check.response.status));
    }
    outcomes = { generic: draft.items.length, branded: branded.items.length };
    if (process.env.NUTRIFLOW_BROWSER_TEMP) {
      stage = "capturas autenticadas de desktop e mobile";
      await takeEvidence(a.email, a.password, draft.id, "saved");
    }
    }
  } catch (error) {
    failure = error;
  }

  const cleanup = await Promise.allSettled(fixtures.map(async ({ id, email }) => {
    const deletion = await db.query("DELETE FROM auth.users WHERE id=$1 AND email=$2", [id, email]);
    assert.equal(deletion.rowCount, 1);
  }));
  await db.end().catch(() => undefined);
  if (cleanup.some(({ status }) => status !== "fulfilled")) {
    console.error("Não foi possível confirmar a remoção de todas as contas fictícias.");
    process.exitCode = 1;
  } else if (fixtures.length) {
    console.log(`${fixtures.length} conta(s) fictícia(s) removida(s).`);
  }
  if (failure) throw failure;
  if (outcomes.usability) {
    console.log(outcomes.caseOnly ? "Cenário " + outcomes.caseOnly + " validado em produção."
      : outcomes.foodDescriptions ? "Os oito cenários alimentares foram confirmados em produção."
        : "Os nove cenários de usabilidade foram confirmados em produção.");
    return;
  }
  console.log(`E2E real: login, isolamento, objetivos, OpenAI, ${outcomes.generic} alimentos PortFIR/USDA, ${outcomes.branded} produtos Open Food Facts, bloqueio sem dados, revisão, confirmação, histórico, correção e dashboard.`);
}

run().catch((error) => {
  const status = Number.isInteger(error?.status) ? `; HTTP ${error.status}` : "";
  const code = safeCode(error?.code);
  console.error(`Teste interrompido em: ${stage}${status}${code ? `; ${code}` : ""}.`);
  process.exitCode = 1;
});
