import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { EducationService } from "../src/modules/education/service";
import { HttpIskra } from "../src/modules/education/partner";
import { PostgresEducationRepository } from "../src/modules/education/repository";
import { FoodLookup } from "../src/integrations/food-lookup";
import { createApp } from "../src/app";
import type { Env } from "../src/types";
import { educationDatabase, isolatedUserDatabase, teacherA, teacherB } from "./education-db";
const env: Env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY: "fixture", APP_ORIGIN: "https://example.invalid", EDUCATION_ISKRA_MODE: "real", ISKRA_API_ORIGIN: "https://partner.example.invalid", ISKRA_OUTBOUND_KEY: "fictional-outbound-credential-for-tests", ISKRA_INBOUND_KEY: "fictional-inbound-credential-for-tests" };
const code = "f".repeat(48), grantRef = "a".repeat(64), redemptionKey = "00000000-0000-4000-8000-000000000003";
const activity = { id: "fixture-activity", workshopRef: "fixture-workshop", title: "Recipe class", task: "Learn portions", servings: 4, version: 1, recipe: { title: "Fruit", instructions: "Prepare safely", ingredients: [{ name: "banana", quantity: 0.1, unit: "kg" as const }] } };
const review = (analysisId: string) => ({ activityId: activity.id, analysisId, status: "pending_review", comment: null, version: 1, updatedAt: new Date().toISOString() });
let db: PGlite, repository: PostgresEducationRepository, service: EducationService;
let transport: ReturnType<typeof vi.fn<typeof fetch>>;
const extract = vi.fn();
beforeAll(async () => { db = await educationDatabase(); }, 30000);
afterAll(async () => { await db.close(); });
beforeEach(async () => {
  await db.exec("TRUNCATE educational_recipes CASCADE"); extract.mockReset();
  transport = vi.fn<typeof fetch>(async (_url, init) => {
    if (String(_url).endsWith("/redeem")) return Response.json({ grantRef, adultRef: "fixture-teacher", expiresAt: new Date(Date.now()+3600000).toISOString(), activity });
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    return Response.json(review(body?.analysisId ?? (await repository.current(teacherA))?.confirmed?.id));
  });
  repository = new PostgresEducationRepository(env, isolatedUserDatabase(db));
  service = new EducationService(env, { repository, partner: new HttpIskra(env, transport), extractor: { extract }, lookup: new FoodLookup({ search: async () => ({ candidates: [], unavailable: false }) }) });
});
async function analyse() {
  const s = await service.open(teacherA, { code, redemptionKey });
  return service.analyse(teacherA, s.id, { version: s.version, inputText: s.inputText, servings: s.servings, ingredients: activity.recipe.ingredients as { name: string; quantity: number; unit: "kg" }[] });
}
async function confirm() {
  let s = await analyse();
  s = await service.review(teacherA, s.id, { version: s.version, servings: s.servings, items: s.items.map(i => ({ id: i.id, quantity: i.quantity, unit: i.unit, selectedCandidateId: i.candidates.find(c => c.nutrientsPer100 && c.servingBasis === "100g")!.id })) });
  return service.confirm(teacherA, s.id, s.version);
}
describe("provisional Iskra structured-context adapter â€” mocked HTTP, real isolated SQL", () => {
  it("imports structured ingredients, normalises kg and never extracts through OpenAI", async () => {
    const s = await analyse(); expect(s.items[0]!.quantity).toBe(100); expect(s.items[0]!.unit).toBe("g"); expect(s.servings).toBe(4); expect(s.items[0]!.candidates.length).toBeGreaterThan(0); expect(extract).not.toHaveBeenCalled();
    expect(JSON.stringify(s)).not.toContain(grantRef); expect(JSON.stringify(s)).not.toContain(code);
  });
  it("preserves source ingredients while allowing teacher corrections without AI", async () => {
    let s = await analyse(); s = await service.analyse(teacherA,s.id,{version:s.version,inputText:s.inputText,servings:3,ingredients:[{name:"cenoura",quantity:200,unit:"g"}]});
    expect(s.activity.recipe!.ingredients[0]!.name).toBe("banana"); expect(s.items[0]!.name).toBe("cenoura"); expect(extract).not.toHaveBeenCalled();
  });
  it("does not infer weights for units or teaspoons", async () => {
    const s=await service.open(teacherA,{code,redemptionKey});
    await expect(service.analyse(teacherA,s.id,{version:s.version,inputText:s.inputText,servings:4,ingredients:[{name:"egg",quantity:1,unit:"unit"}]})).rejects.toMatchObject({status:422});
    expect(await repository.grant(teacherA,activity.id)).toBeDefined(); expect(extract).not.toHaveBeenCalled();
  });
  it("renews access without replacing reviewed work or the confirmed analysis", async () => {
    const s=await confirm(); const renewed=await service.open(teacherA,{code,redemptionKey}); expect(renewed).toEqual(s); expect(renewed.delivery).toBe("delivered");
  });
  it("rejects transfer to a different owner or a different partner teacher", async () => {
    await analyse(); await expect(service.open(teacherB,{code,redemptionKey})).rejects.toMatchObject({status:403});
    transport.mockResolvedValueOnce(Response.json({grantRef,adultRef:"different-teacher",expiresAt:new Date(Date.now()+3600000).toISOString(),activity}));
    await expect(service.open(teacherA,{code,redemptionKey})).rejects.toMatchObject({status:403});
  });
  it("scopes callback snapshots to the current unexpired grant and omits owner/access secrets", async () => {
    const s=await confirm();const snap=await service.partnerSnapshot(s.confirmed!.id,grantRef);
    expect(snap.activityId).toBe(activity.id);expect(snap.perServing.kcal).toBeGreaterThan(0);expect(JSON.stringify(snap)).not.toContain(teacherA);expect(JSON.stringify(snap)).not.toContain(grantRef);
    await expect(service.partnerSnapshot(s.confirmed!.id,"b".repeat(64))).rejects.toMatchObject({status:404});
    await db.query("UPDATE educational_partner_grants SET expires_at=now()-interval '1 second'");
    await expect(service.partnerSnapshot(s.confirmed!.id,grantRef)).rejects.toMatchObject({status:404});
  });
  it("protects grant storage through RLS and browser privilege revocation", async () => {
    await analyse();expect(await repository.grant(teacherB,activity.id)).toBeUndefined();
    await db.exec("BEGIN; SET LOCAL ROLE authenticated");await expect(db.query("SELECT * FROM educational_partner_grants")).rejects.toThrow();await db.exec("ROLLBACK");
  });
  it("preserves confirmation and idempotency key after callback timeout", async () => {
    transport.mockImplementation(async (url,init) => {
      if(String(url).endsWith("/redeem"))return Response.json({grantRef,adultRef:"fixture-teacher",expiresAt:new Date(Date.now()+3600000).toISOString(),activity});
      if(String(url).endsWith("/analysis"))throw new DOMException("Timeout","TimeoutError");
      return Response.json(review(JSON.parse(String(init?.body)).analysisId));
    });
    const failed=await confirm();expect(failed.delivery).toBe("pending_delivery");
    transport.mockImplementation(async (_url,init)=>Response.json(review(JSON.parse(String(init?.body)).analysisId)));
    const done=await service.confirm(teacherA,failed.id,failed.version);expect(done.confirmed).toEqual(failed.confirmed);expect(done.submissionKey).toBe(failed.submissionKey);expect(done.delivery).toBe("delivered");expect(extract).not.toHaveBeenCalled();
  });
  it("supports an isolated partner path and rejects unsafe prefixes", async () => {
    transport.mockResolvedValue(Response.json({grantRef,adultRef:"fixture-teacher",expiresAt:new Date(Date.now()+3600000).toISOString(),activity}));
    await new HttpIskra({...env,ISKRA_API_BASE_PATH:"/a3-staging"},transport).redeem(code,redemptionKey);
    expect(String(transport.mock.calls.at(-1)![0])).toBe(`${env.ISKRA_API_ORIGIN}/a3-staging/api/integration/v1/activity-grants/redeem`);
    for (const prefix of ["/../production", "//other.invalid", "/stage?x=1", "/stage/", "/stage\n", "https://other.invalid"]) {
      await expect(new HttpIskra({...env,ISKRA_API_BASE_PATH:prefix},transport).redeem(code,redemptionKey)).rejects.toMatchObject({status:503});
    }
  });
  it("rejects expired grants before sending requests", async () => {
    const partner=new HttpIskra(env,transport);await expect(partner.review({ ...activity,teacherRef:"fixture-teacher",partnerMode:"real" },"fixture",{grantRef,adultRef:"fixture-teacher",expiresAt:"2020-01-01T00:00:00Z"})).rejects.toMatchObject({status:403});expect(transport).not.toHaveBeenCalled();
  });
  it("rejects malformed or mismatched partner responses and refuses HTTP origins", async () => {
    transport.mockResolvedValueOnce(Response.json({grantRef,activity}));await expect(new HttpIskra(env,transport).redeem(code,redemptionKey)).rejects.toThrow();
    await expect(new HttpIskra({...env,ISKRA_API_ORIGIN:"http://example.invalid"},transport).redeem(code,redemptionKey)).rejects.toMatchObject({status:503});
    const s=await confirm();transport.mockResolvedValueOnce(Response.json({...review(s.confirmed!.id),activityId:"other-activity"}));expect((await service.feedback(teacherA,s.id)).feedback!.freshness).toBe("unavailable");
  });
  it("requires the directional application credential and grant at the snapshot endpoint", async () => {
    const s=await confirm();const app=createApp(undefined,()=>service);const path=`/api/integration/v1/analyses/${s.confirmed!.id}`;
    expect((await app.request(path,{},env)).status).toBe(401);
    expect((await app.request(path,{headers:{Authorization:`Bearer ${env.ISKRA_INBOUND_KEY}`,"X-Activity-Grant":grantRef}},env)).status).toBe(200);
    expect((await app.request(path,{headers:{Authorization:`Bearer ${env.ISKRA_OUTBOUND_KEY}`,"X-Activity-Grant":grantRef}},env)).status).toBe(401);
  });
});


it("does not bind the Workers global fetch to the partner instance", async () => {
  vi.stubGlobal("fetch", function (this: unknown) {
    if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
    return Promise.resolve(Response.json({ grantRef, adultRef: "fixture-teacher", expiresAt: new Date(Date.now()+3600000).toISOString(), activity }));
  });
  try { expect((await new HttpIskra(env).redeem(code, redemptionKey)).activity.id).toBe(activity.id); }
  finally { vi.unstubAllGlobals(); }
});

it("reconciles an association committed before acknowledgement loss", async () => {
 let committedId: string | undefined; let submissions=0;
 transport.mockImplementation(async (url,init) => {
  if(String(url).endsWith("/redeem"))return Response.json({grantRef,adultRef:"fixture-teacher",expiresAt:new Date(Date.now()+3600000).toISOString(),activity});
  if(String(url).endsWith("/analysis")){submissions++;committedId=JSON.parse(String(init?.body)).analysisId;throw new DOMException("Timeout","TimeoutError");}
  return Response.json(review(committedId!));
 });
 const saved=await confirm();expect(saved.delivery).toBe("delivered");expect(saved.error).toBeNull();
 const retry=await service.confirm(teacherA,saved.id,saved.version);expect(retry.confirmed).toEqual(saved.confirmed);expect(retry.submissionKey).toBe(saved.submissionKey);expect(submissions).toBe(1);expect(extract).not.toHaveBeenCalled();
});

it("does not reconcile a different partner analysis after acknowledgement failure", async () => {
 transport.mockImplementation(async (url) => {
  if(String(url).endsWith("/redeem"))return Response.json({grantRef,adultRef:"fixture-teacher",expiresAt:new Date(Date.now()+3600000).toISOString(),activity});
  if(String(url).endsWith("/analysis"))throw new DOMException("Timeout","TimeoutError");
  return Response.json(review("different-analysis"));
 });
 const saved=await confirm();expect(saved.delivery).toBe("pending_delivery");expect(saved.confirmed).not.toBeNull();
});
