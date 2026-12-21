import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { scaleNutrients } from "@nutriflow/contracts";
import type { Env } from "../src/types";
import { EducationService } from "../src/modules/education/service";
import { PostgresEducationRepository } from "../src/modules/education/repository";
import { SimulatedIskra } from "../src/modules/education/partner";
import { FoodLookup } from "../src/integrations/food-lookup";
import type { MealExtractor } from "../src/integrations/openai/meal-extractor";
import { createApp } from "../src/app";
import { educationDatabase, isolatedUserDatabase, teacherA, teacherB } from "./education-db";

const getClaims = vi.hoisted(() => vi.fn());
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getClaims } }) }));
const env: Env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY: "test", APP_ORIGIN: "http://localhost:5173", EDUCATION_ISKRA_MODE: "simulated", MEAL_DRAFT_LIMIT: { limit: async () => ({ success: true }) } };
let db: PGlite;
let repository: PostgresEducationRepository;
let service: EducationService;
let partner: SimulatedIskra;
let extractor: MealExtractor;
let lookup: FoodLookup;
const extract = vi.fn();
const commercial = { search: vi.fn(async () => ({ candidates: [], unavailable: false })) };
const input = "100 g de banana";
beforeAll(async () => { db = await educationDatabase(); }, 30000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec("TRUNCATE educational_recipes, meals, meal_drafts, nutrition_goals CASCADE");
  extract.mockReset().mockResolvedValue({ mealType: "other", items: [{ name: "banana", searchTerm: "banana", quantity: 100, unit: "g", ambiguity: null }] });
  extractor = { extract }; partner = new SimulatedIskra(); lookup = new FoodLookup(commercial);
  repository = new PostgresEducationRepository(env, isolatedUserDatabase(db));
  service = new EducationService(env, { repository, extractor, lookup, partner });
  getClaims.mockImplementation(async (token: string) => token === "first" || token === "second" ? { data: { claims: { sub: token === "first" ? teacherA : teacherB, role: "authenticated" } }, error: null } : { data: null, error: new Error("invalid") });
});
const openAndAnalyse = async () => { const opened = await service.open(teacherA); return service.analyse(teacherA, opened.id, { version: opened.version, inputText: input, servings: 2 }); };
async function selectAndSave() {
  const s = await openAndAnalyse();
  return service.review(teacherA, s.id, { version: s.version, servings: 2, items: s.items.map(item => ({ id: item.id, quantity: item.quantity, unit: item.unit, selectedCandidateId: item.candidates.find(c => scaleNutrients(c.nutrientsPer100, c.servingBasis, item.quantity, item.unit))!.id })) });
}

describe("educational PostgreSQL integration — real local SQL, mocked extraction/auth/Iskra", () => {
  it("applies all migrations and restores a persisted activity through a new repository", async () => {
    const s = await service.open(teacherA);
    const another = new PostgresEducationRepository(env, isolatedUserDatabase(db));
    expect(await another.current(teacherA)).toEqual(s);
    expect(s.activity.partnerMode).toBe("simulated");
  });
  it("uses existing local PortFIR/USDA provider data with valid provenance", async () => {
    const s = await openAndAnalyse();
    expect(s.extracted).toHaveLength(1); expect(s.items[0]!.candidates[0]!.source).toMatch(/portfir|usda/);
    expect(s.items[0]!.candidates[0]!.sourceUrl).toMatch(/^https:/);
    expect(s.items[0]!.candidates[0]!.nutrientsPer100!.caloriesKcal).toBeGreaterThan(0);
  });
  it("requires a selection and calculates recipe/per-serving values server-side", async () => {
    const s = await selectAndSave(); const done = await service.confirm(teacherA, s.id, s.version);
    expect(done.confirmed!.totals.caloriesKcal).toBeGreaterThan(0);
    expect(done.confirmed!.perServing.caloriesKcal).toBe(Math.round(done.confirmed!.totals.caloriesKcal / 2 * 100) / 100);
    expect(done.delivery).toBe("delivered");
  });
  it("never writes personal meals, drafts, goals, items or changes existing totals", async () => {
    const personal = await db.query<{ id: string }>("INSERT INTO meals(user_id,name,eaten_at) VALUES($1,'Unchanged personal meal',now()) RETURNING id", [teacherA]);
    await db.query("INSERT INTO meal_items(meal_id,position,name,quantity,unit,source,calories_kcal,protein_g,carbohydrate_g,fat_g) VALUES($1,0,'Personal test fixture',100,'g','manual',20,1,2,0.5)", [personal.rows[0]!.id]);
    await db.query("INSERT INTO nutrition_goals(user_id,calories_kcal,effective_from) VALUES($1,2000,CURRENT_DATE)", [teacherA]);
    const before = await db.query("SELECT * FROM meals");
    const beforeTotals = await db.query("SELECT * FROM meal_totals");
    const beforeGoals = await db.query("SELECT * FROM nutrition_goals");
    const s = await selectAndSave(); await service.confirm(teacherA, s.id, s.version);
    expect((await db.query("SELECT * FROM meals")).rows).toEqual(before.rows);
    expect((await db.query("SELECT * FROM meal_totals")).rows).toEqual(beforeTotals.rows);
    expect((await db.query("SELECT * FROM nutrition_goals")).rows).toEqual(beforeGoals.rows);
    expect((await db.query<{ n: number }>("SELECT count(*)::int AS n FROM meal_items")).rows[0]!.n).toBe(1);
    for (const table of ["meal_drafts", "meal_draft_items", "idempotency_keys"]) expect((await db.query<{ count: string }>(`SELECT count(*)::text AS count FROM ${table}`)).rows[0]!.count).toBe("0");
  });
  it("enforces negative ownership and global activity binding", async () => {
    const s = await service.open(teacherA);
    await expect(repository.get(teacherB, s.id)).rejects.toMatchObject({ status: 404 });
    await expect(service.open(teacherB)).rejects.toMatchObject({ status: 403 });
    expect(await service.current(teacherB)).toBeNull();
  });
  it("enforces RLS even without an application WHERE clause", async () => {
    await service.open(teacherA);
    const run = isolatedUserDatabase(db);
    const rows = await run(env, teacherB, c => c.query("SELECT * FROM educational_recipes"));
    expect(rows.rows).toHaveLength(0);
  });
  it("revokes direct browser table access", async () => {
    await db.exec("BEGIN; SET LOCAL ROLE authenticated");
    await expect(db.query("SELECT * FROM educational_recipes")).rejects.toThrow();
    await db.exec("ROLLBACK");
  });
  it("preserves text and activity when extraction fails", async () => {
    const s = await service.open(teacherA); extract.mockRejectedValueOnce(new Error("unavailable"));
    const failed = await service.analyse(teacherA, s.id, { version: s.version, inputText: input, servings: 2 });
    expect(failed.failedStage).toBe("extraction"); expect((await repository.get(teacherA, s.id)).inputText).toBe(input);
    const recovered = await service.analyse(teacherA, s.id, { version: failed.version, inputText: input, servings: 2 }); expect(recovered.extracted).toHaveLength(1);
  });
  it("recovers lookup without another extraction", async () => {
    vi.spyOn(lookup, "lookup").mockRejectedValueOnce(new Error("unavailable"));
    const failed = await openAndAnalyse(); expect(failed.failedStage).toBe("lookup");
    const recovered = await service.analyse(teacherA, failed.id, { version: failed.version, inputText: input, servings: 2 });
    expect(recovered.items[0]!.candidates.length).toBeGreaterThan(0); expect(extract).toHaveBeenCalledTimes(1);
  });
  it("blocks missing references and incompatible g/ml instead of storing zeros", async () => {
    extract.mockResolvedValueOnce({ mealType: "other", items: [{ name: "banana", searchTerm: "banana", quantity: 100, unit: "ml", ambiguity: null }] });
    const s = await openAndAnalyse(); await expect(service.confirm(teacherA, s.id, s.version)).rejects.toMatchObject({ status: 422 });
  });
  it("retains confirmation on partner failure and safely retries after process reconstruction", async () => {
    const submit = vi.spyOn(partner, "submit").mockRejectedValueOnce(new Error("partner"));
    const s = await selectAndSave(); const failed = await service.confirm(teacherA, s.id, s.version);
    expect(failed.delivery).toBe("pending_delivery");
    const nextService = new EducationService(env, { repository: new PostgresEducationRepository(env, isolatedUserDatabase(db)), extractor, lookup, partner });
    const done = await nextService.confirm(teacherA, s.id, failed.version); const repeated = await nextService.confirm(teacherA, s.id, done.version);
    expect(done.confirmed!.id).toBe(failed.confirmed!.id); expect(repeated).toEqual(done);
    expect(submit).toHaveBeenCalledTimes(2); expect(submit.mock.calls[0]![2]).toBe(submit.mock.calls[1]![2]); expect(extract).toHaveBeenCalledTimes(1);
  });
  it("protects confirmed snapshot against direct SQL mutation", async () => {
    const s = await selectAndSave(); const done = await service.confirm(teacherA, s.id, s.version);
    await expect(db.query("UPDATE educational_recipes SET state=jsonb_set(state,'{confirmed,id}',to_jsonb($1::text)) WHERE id=$2", [crypto.randomUUID(), done.id])).rejects.toThrow("immutable");
    await expect(service.analyse(teacherA, s.id, { version: done.version, inputText: input, servings: 3 })).rejects.toMatchObject({ status: 409 });
  });
  it("rejects stale updates and duplicate concurrent confirmations", async () => {
    const s = await selectAndSave(); const results = await Promise.allSettled([service.confirm(teacherA, s.id, s.version), service.confirm(teacherA, s.id, s.version)]);
    expect(results.some(r => r.status === "fulfilled")).toBe(true);
    expect((await db.query("SELECT * FROM educational_recipes")).rows).toHaveLength(1);
    expect((await repository.get(teacherA, s.id)).confirmed).not.toBeNull();
  });
  it("preserves cached feedback with explicit stale status", async () => {
    const s = await selectAndSave(); const done = await service.confirm(teacherA, s.id, s.version);
    const fresh = await service.feedback(teacherA, done.id); vi.spyOn(partner, "review").mockRejectedValueOnce(new Error("offline"));
    const stale = await service.feedback(teacherA, done.id);
    expect(stale.feedback!.freshness).toBe("stale"); expect(stale.feedback!.fetchedAt).toBe(fresh.feedback!.fetchedAt); expect(stale.feedback!.comment).toBe(fresh.feedback!.comment);
  });
  it("restores the persisted snapshot in a newly instantiated PostgreSQL engine", async () => {
    const s = await selectAndSave(); const done = await service.confirm(teacherA, s.id, s.version);
    const dump = await db.dumpDataDir();
    const restored = new PGlite({ loadDataDir: dump, extensions: { pgcrypto, btree_gist } });
    try {
      const restoredRepository = new PostgresEducationRepository(env, isolatedUserDatabase(restored));
      expect(await restoredRepository.get(teacherA, done.id)).toEqual(done);
      expect(await restoredRepository.current(teacherB)).toBeNull();
    } finally { await restored.close(); }
  }, 20000);
  it("rejects forged owner INSERT through RLS WITH CHECK", async () => {
    const state = await service.open(teacherA); const forged = { ...state, id: crypto.randomUUID(), activity: { ...state.activity, id: "forged-other-activity" } };
    const run = isolatedUserDatabase(db);
    await expect(run(env, teacherA, c => c.query("INSERT INTO educational_recipes(id,user_id,activity_ref,version,state) VALUES($1,$2,$3,1,$4)", [forged.id, teacherB, forged.activity.id, JSON.stringify(forged)]))).rejects.toMatchObject({ code: "42501" });
  });
  it("does not grant the Worker permission to transfer ownership", async () => {
    const state = await service.open(teacherA); const run = isolatedUserDatabase(db);
    await expect(run(env, teacherA, c => c.query("UPDATE educational_recipes SET user_id=$1 WHERE id=$2", [teacherB, state.id]))).rejects.toMatchObject({ code: "42501" });
  });
  it("recovers an expired processing lease without losing input", async () => {
    let s = await service.open(teacherA); s.inputText = input; s.processingSince = new Date(Date.now() - 121000).toISOString(); s = await repository.save(teacherA, s, s.version);
    const recovered = await service.analyse(teacherA, s.id, { version: s.version, inputText: input, servings: 2 });
    expect(recovered.processingSince).toBeNull(); expect(recovered.items).toHaveLength(1);
  });
});

describe("educational authenticated HTTP boundaries", () => {
  const request = (path: string, method: string, body?: object, token = "first", override?: Partial<Env>) => createApp(undefined, () => service).request(path, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }, { ...env, ...override });
  it.each(["invalid", "expired"])("rejects %s credentials before providers", async token => { const r = await request("/api/v1/education/recipe", "POST", {}, token); expect(r.status).toBe(401); expect(extract).not.toHaveBeenCalled(); });
  it("stays unavailable without explicit local feature configuration", async () => { expect((await request("/api/v1/education/recipe", "GET", undefined, "first", { EDUCATION_ISKRA_MODE: undefined } as unknown as Partial<Env>)).status).toBe(404); });
  it("requires explicit confirmation and rejects supplied nutrient totals", async () => {
    const s = await service.open(teacherA);
    expect((await request(`/api/v1/education/recipes/${s.id}/confirm`, "POST", { version: 1, explicit: false })).status).toBe(400);
    expect((await request(`/api/v1/education/recipes/${s.id}`, "PATCH", { version: 1, servings: 2, items: [], totals: { caloriesKcal: 9 } })).status).toBe(400);
  });
  it("rejects invalid quantities before extraction", async () => {
    const s = await service.open(teacherA);
    expect((await request(`/api/v1/education/recipes/${s.id}/analyse`, "POST", { version: 1, inputText: input, servings: 0 })).status).toBe(400); expect(extract).not.toHaveBeenCalled();
  });
  it("shares the existing AI rate limit budget and fails closed", async () => {
    const s = await service.open(teacherA); const limit = vi.fn(async () => ({ success: false }));
    const r = await request(`/api/v1/education/recipes/${s.id}/analyse`, "POST", { version: 1, inputText: input, servings: 2 }, "first", { MEAL_DRAFT_LIMIT: { limit } });
    expect(r.status).toBe(429); expect(r.headers.get("Retry-After")).toBe("60"); expect(limit).toHaveBeenCalledWith({ key: `nutriflow-draft:${teacherA}` }); expect(extract).not.toHaveBeenCalled();
  });
  it("rejects oversized education requests", async () => {
    expect((await request("/api/v1/education/recipe", "POST", { unused: "a".repeat(17 * 1024) })).status).toBe(413);
  });
  it("denies authenticated cross-account requests and keeps responses non-cacheable", async () => {
    const s = await service.open(teacherA); const r = await request(`/api/v1/education/recipes/${s.id}/feedback`, "POST", {}, "second");
    expect(r.status).toBe(404); expect(r.headers.get("Cache-Control")).toBe("no-store");
  });
});
