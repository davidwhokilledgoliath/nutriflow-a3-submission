import { beforeEach, describe, expect, it, vi } from "vitest";
import { OpenFoodFactsClient } from "../src/integrations/open-food-facts/client";
import { MealService } from "../src/modules/meals/service";
import { withUserDatabase } from "../src/shared/database";
import { AppError } from "../src/shared/errors";

const pg = vi.hoisted(() => ({
  connect: vi.fn<() => Promise<void>>(),
  end: vi.fn<() => Promise<void>>(),
  query: vi.fn<(sql: string, parameters?: string[]) => Promise<unknown>>(),
}));

vi.mock("pg", () => ({
  Client: class {
    connect = pg.connect;
    end = pg.end;
    query = pg.query;
  },
}));

const env = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test",
  APP_ORIGIN: "http://localhost:5173",
  DATABASE_URL: "postgresql://invalid.example/nutriflow",
};
const userId = "00000000-0000-4000-8000-000000000001";
const setOwner = "SELECT set_config('nutriflow.user_id', $1::text, true)";
const recoveredPortions = { unitWeightGrams: 50, servingWeightGrams: 50, sliceWeightGrams: null, servingVolumeMl: null, unitVolumeMl: null };

function mockReview(unitWeightGrams: number | null = null) {
  pg.query
    .mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce({ rows: [{ id: "draft", status: "review", eaten_at: new Date(), version: 1, input_text: "Uma barra" }] })
    .mockResolvedValueOnce({ rows: [{ id: "item", quantity: "1", unit: "unidade", selected_candidate_id: null }] })
    .mockResolvedValueOnce({ rows: [{
      id: "candidate", draft_item_id: "item", source: "open_food_facts", source_ref: "5601312106869", serving_basis: "100g",
      product_name: "Barra Proteica Sabor a Caramelo", source_snapshot: { unitWeightGrams, servingWeightGrams: null },
      calories_kcal_per_100: "427", protein_g_per_100: "27.2", carbohydrate_g_per_100: "44.5", fat_g_per_100: "15.3",
    }] });
}

describe("database identity scope", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    pg.connect.mockResolvedValue(undefined);
    pg.end.mockResolvedValue(undefined);
    pg.query.mockResolvedValue(undefined);
  });

  it("sets a transaction-local user before queries and commits", async () => {
    const result = await withUserDatabase(env, userId, async (client) => {
      await client.query("SELECT 1");
      return "ok";
    });

    expect(result).toBe("ok");
    expect(pg.query.mock.calls).toEqual([["BEGIN"], [setOwner, [userId]], ["SELECT 1"], ["COMMIT"]]);
    expect(pg.end).toHaveBeenCalledOnce();
  });

  it("rolls back and closes on failure", async () => {
    const failure = new Error("test query failure");
    await expect(withUserDatabase(env, userId, async () => { throw failure; })).rejects.toBe(failure);
    expect(pg.query.mock.calls).toEqual([["BEGIN"], [setOwner, [userId]], ["ROLLBACK"]]);
    expect(pg.end).toHaveBeenCalledOnce();
  });

  it("does not run the callback if setting the identity fails", async () => {
    pg.query.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("identity unavailable"));
    const run = vi.fn();
    await expect(withUserDatabase(env, userId, run)).rejects.toThrow("identity unavailable");
    expect(run).not.toHaveBeenCalled();
    expect(pg.query.mock.calls).toEqual([["BEGIN"], [setOwner, [userId]], ["ROLLBACK"]]);
    expect(pg.end).toHaveBeenCalledOnce();
  });

  it("recovers the documented weight even if a draft previously stored both weights as unavailable", async () => {
    mockReview();
    const lookup = vi.spyOn(OpenFoodFactsClient.prototype, "lookupPortionWeights").mockResolvedValue(recoveredPortions);
    const limit = vi.fn().mockResolvedValue({ success: true });
    try {
      const draft = await new MealService({ ...env, MEAL_DRAFT_LIMIT: { limit } }).getDraft(userId, "draft");
      expect(draft.items[0]?.candidates[0]?.unitWeightGrams).toBe(50);
      expect(limit).toHaveBeenCalledWith({ key: "nutriflow-portion-refresh:" + userId });
      expect(lookup).toHaveBeenCalledOnce();
    } finally {
      lookup.mockRestore();
    }
  });

  it.each(["denied", "error", "missing", "already complete"])("keeps the draft readable without an external refresh (%s)", async (mode) => {
    mockReview(mode === "already complete" ? 50 : null);
    const limit = vi.fn().mockResolvedValue({ success: false });
    if (mode === "error") limit.mockRejectedValue(new Error("Limiter unavailable"));
    const service = new MealService(mode === "missing" ? env : { ...env, MEAL_DRAFT_LIMIT: { limit } });
    const lookup = vi.spyOn(OpenFoodFactsClient.prototype, "lookupPortionWeights").mockResolvedValue(recoveredPortions);
    try {
      const draft = await service.getDraft(userId, "draft");
      expect(draft.inputText).toBe("Uma barra");
      expect(lookup).not.toHaveBeenCalled();
      expect(limit).toHaveBeenCalledTimes(mode === "denied" || mode === "error" ? 1 : 0);
    } finally {
      lookup.mockRestore();
    }
  });

  it("preserves a reviewed item and its version when a provider outage leaves only a generic fallback", async () => {
    pg.query.mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ rows: [{ version: 1, status: "review", quantity: "100", unit: "g" }] });
    const search = vi.fn().mockResolvedValue({ candidates: [], unavailable: true });
    const service = new MealService(env, { nutrition: { search } });
    await expect(service.searchDraftNutrition(userId, "draft", "item", { version: 1, displayName: "Arroz cozido Marca Teste" }))
      .rejects.toMatchObject({ status: 503, code: "NUTRITION_UNAVAILABLE" });
    expect(search).toHaveBeenCalledOnce();
    expect(pg.query.mock.calls.some(([sql]) => /\b(?:UPDATE|INSERT|DELETE)\b/i.test(sql))).toBe(false);
  });

  it("keeps the input on the failed draft when interpretation is temporarily unavailable", async () => {
    pg.query.mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ rows: [{ id: "draft" }] });
    const extract = vi.fn().mockRejectedValue(new AppError(502, "AI_TIMEOUT", "Interpretação temporariamente indisponível."));
    const service = new MealService(env, { extractor: { extract } });
    const inputText = "O meu almoço de teste";
    await expect(service.createDraft(userId, { inputText, mealType: "lunch" })).rejects.toMatchObject({ code: "AI_TIMEOUT" });
    expect(pg.query).toHaveBeenCalledWith(expect.stringContaining("INSERT INTO meal_drafts"), [userId, inputText, "lunch", null]);
    expect(pg.query).toHaveBeenCalledWith(expect.stringContaining("status='failed'"), ["draft", "AI_TIMEOUT", userId]);
  });
});
