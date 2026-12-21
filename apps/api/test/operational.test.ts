import type { DraftItem, MealDraft } from "@nutriflow/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { OpenAiMealExtractor } from "../src/integrations/openai/meal-extractor";
import { MealService } from "../src/modules/meals/service";
import type { Env } from "../src/types";

const getClaims = vi.hoisted(() => vi.fn());
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getClaims } }) }));

const firstUser = "00000000-0000-4000-8000-000000000001";
const secondUser = "00000000-0000-4000-8000-000000000002";
const draftId = "00000000-0000-4000-8000-000000000003";
const itemId = "00000000-0000-4000-8000-000000000004";
const nutritionPath = "/api/v1/meal-drafts/" + draftId + "/items/" + itemId + "/nutrition-search";
const draftInput = { inputText: "100 g de arroz" };
const nutritionInput = { version: 1, displayName: "arroz" };
const item: DraftItem = {
  id: itemId, position: 0, interpretedName: "arroz", displayName: "arroz", quantity: 100, unit: "g",
  selectedCandidateId: null, nutrients: null, candidates: [], ambiguity: null,
};
const draft: MealDraft = {
  id: draftId, status: "review", inputText: draftInput.inputText, mealType: "other", eatenAt: "2026-11-22T12:00:00Z", version: 1, items: [item],
};
const env: Env = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test",
  OPENAI_API_KEY: "test-only",
  APP_ORIGIN: "http://localhost:5173",
};
const app = createApp();
const request = (path: string, body: object, token?: string, overrides?: Partial<Env>) =>
  app.request(path, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: JSON.stringify(body) }, { ...env, ...overrides });

beforeEach(() => {
  getClaims.mockImplementation(async (token: string) => {
    if (token === "first") return { data: { claims: { sub: firstUser, role: "authenticated" } }, error: null };
    if (token === "second") return { data: { claims: { sub: secondUser, role: "authenticated" } }, error: null };
    if (token === "anonymous") return { data: { claims: { sub: firstUser, role: "anon" } }, error: null };
    return { data: null, error: new Error("Invalid or expired token") };
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("operational safeguards", () => {
  it.each([undefined, "invalid", "expired", "anonymous"])("rejects unverified sessions before calling the limiter or interpretation (%s)", async (token) => {
    const limit = vi.fn();
    const create = vi.spyOn(MealService.prototype, "createDraft").mockResolvedValue(draft);
    const response = await request("/api/v1/meal-drafts", draftInput, token, { MEAL_DRAFT_LIMIT: { limit } });
    expect(response.status).toBe(401);
    expect(limit).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("validates the 4,000-character boundary before spending the interpretation quota", async () => {
    const limit = vi.fn().mockResolvedValue({ success: true });
    const create = vi.spyOn(MealService.prototype, "createDraft").mockResolvedValue(draft);
    const send = (length: number) => request("/api/v1/meal-drafts", { inputText: "x".repeat(length) }, "first", { MEAL_DRAFT_LIMIT: { limit } });
    expect((await send(4_001)).status).toBe(400);
    expect(limit).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect((await send(4_000)).status).toBe(201);
    expect(create).toHaveBeenCalledWith(firstUser, expect.objectContaining({ inputText: "x".repeat(4_000) }));
  });

  it("keeps interpretation and re-search quotas separate per authenticated account", async () => {
    const counts = new Map<string, number>();
    const limit = vi.fn(async ({ key }: { key: string }) => {
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return { success: count <= 4 };
    });
    const overrides = { MEAL_DRAFT_LIMIT: { limit } };
    const create = vi.spyOn(MealService.prototype, "createDraft").mockResolvedValue(draft);
    const search = vi.spyOn(MealService.prototype, "searchDraftNutrition").mockResolvedValue({ version: 2, item });
    for (let i = 0; i < 4; i += 1) {
      expect((await request("/api/v1/meal-drafts", draftInput, "first", overrides)).status).toBe(201);
      expect((await request(nutritionPath, nutritionInput, "first", overrides)).status).toBe(200);
    }
    const rejected = await request("/api/v1/meal-drafts", draftInput, "first", overrides);
    expect(rejected.status).toBe(429);
    expect(rejected.headers.get("Retry-After")).toBe("60");
    const searchRejected = await request(nutritionPath, nutritionInput, "first", overrides);
    expect(searchRejected.status).toBe(429);
    expect(searchRejected.headers.get("Retry-After")).toBe("60");
    expect((await request("/api/v1/meal-drafts", draftInput, "second", overrides)).status).toBe(201);
    expect((await request(nutritionPath, nutritionInput, "second", overrides)).status).toBe(200);
    expect(create).toHaveBeenCalledTimes(5);
    expect(search).toHaveBeenCalledTimes(5);
  });

  it("fails closed when an outbound provider route lacks its rate limiter", async () => {
    const create = vi.spyOn(MealService.prototype, "createDraft").mockResolvedValue(draft);
    const search = vi.spyOn(MealService.prototype, "searchDraftNutrition").mockResolvedValue({ version: 2, item });
    const interpretation = await request("/api/v1/meal-drafts", draftInput, "first");
    const rescan = await request(nutritionPath, nutritionInput, "first");
    expect(interpretation.status).toBe(503);
    expect(rescan.status).toBe(503);
    expect(create).not.toHaveBeenCalled();
    expect(search).not.toHaveBeenCalled();
  });

  it("returns a safe OpenAI error without retrying billable requests", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ error: { message: "private upstream detail" } }, { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    await expect(new OpenAiMealExtractor("test-only", "test-model").extract("100 g de arroz"))
      .rejects.toMatchObject({ status: 502, code: "AI_PROVIDER", message: "A interpretação está temporariamente indisponível. Podes tentar novamente." });
    expect(fetch).toHaveBeenCalledOnce();
  });
});
