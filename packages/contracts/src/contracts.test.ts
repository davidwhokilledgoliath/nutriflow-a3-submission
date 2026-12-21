import { describe, expect, it } from "vitest";
import { confirmDraftInputSchema, createDraftInputSchema, goalInputSchema, patchDraftInputSchema } from "./index";

describe("HTTP contracts", () => {
  it("rejects negative nutrition goals", () => {
    const result = goalInputSchema.safeParse({
      focus: "fitness", timezone: "Europe/Lisbon", caloriesKcal: 2200,
      proteinG: -1, carbohydrateG: 250, fatG: 70,
    });
    expect(result.success).toBe(false);
  });

  it("limits free-text meal descriptions", () => {
    expect(createDraftInputSchema.safeParse({ inputText: "", mealType: "other" }).success).toBe(false);
    expect(createDraftInputSchema.safeParse({ inputText: "150 g de iogurte", mealType: "snack" }).success).toBe(true);
  });

  it("requires reviewed nutrients before patching a draft", () => {
    const result = patchDraftInputSchema.safeParse({
      version: 1, mealType: "lunch", eatenAt: "2026-11-16T12:30:00.000Z",
      items: [{ id: crypto.randomUUID(), displayName: "Arroz", quantity: 150, unit: "g", selectedCandidateId: null }],
    });
    expect(result.success).toBe(false);
  });

  it("requires a sufficiently long idempotency key", () => {
    expect(confirmDraftInputSchema.safeParse({ version: 1, idempotencyKey: "short", name: "Almoço" }).success).toBe(false);
  });
});

