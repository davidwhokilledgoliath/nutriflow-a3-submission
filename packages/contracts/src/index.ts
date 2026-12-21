import { z } from "zod";

export const focusSchema = z.enum(["wellness", "fitness"]);

export const goalInputSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  focus: focusSchema,
  timezone: z.string().trim().min(1).max(64),
  caloriesKcal: z.number().int().min(1).max(20_000),
  proteinG: z.number().min(0).max(2_000),
  carbohydrateG: z.number().min(0).max(3_000),
  fatG: z.number().min(0).max(2_000),
});

export type GoalInput = z.infer<typeof goalInputSchema>;

export const nutritionTotalsSchema = z.object({
  caloriesKcal: z.number(),
  proteinG: z.number(),
  carbohydrateG: z.number(),
  fatG: z.number(),
});

export const currentGoalSchema = goalInputSchema.extend({
  id: z.string().uuid(),
  effectiveFrom: z.string(),
});

export type CurrentGoal = z.infer<typeof currentGoalSchema>;

export const dashboardSchema = z.object({
  date: z.string(),
  goal: currentGoalSchema.nullable(),
  totals: nutritionTotalsSchema,
  meals: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      mealType: z.enum(["breakfast", "lunch", "dinner", "snack", "other"]),
      eatenAt: z.string(),
      totals: nutritionTotalsSchema,
    }),
  ),
});

export type Dashboard = z.infer<typeof dashboardSchema>;

export const apiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
  requestId: z.string(),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

export const mealTypeSchema = z.enum(["breakfast", "lunch", "dinner", "snack", "other"]);

export const createDraftInputSchema = z.object({
  inputText: z.string().trim().min(1).max(4_000),
  mealType: mealTypeSchema.default("other"),
  eatenAt: z.string().datetime().optional(),
});
export type CreateDraftInput = z.infer<typeof createDraftInputSchema>;

export const nutrientValuesSchema = z.object({
  caloriesKcal: z.number().min(0),
  proteinG: z.number().min(0),
  carbohydrateG: z.number().min(0),
  fatG: z.number().min(0),
});
export type NutrientValues = z.infer<typeof nutrientValuesSchema>;

export const nutritionSourceSchema = z.enum(["open_food_facts", "usda_food_data_central", "portfir_insa", "manual"]);
export const nutritionLookupStatusSchema = z.enum(["matched", "no_match", "unavailable", "incomplete"]);
export type ServingBasis = "100g" | "100ml";

export function countedPortion(unit: string): "unit" | "serving" | "slice" | null {
  const label = unit.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim()
    .replace(/^\d+(?:[.,]\d+)?\s+/, "").replace(/\(s\)/g, "s").replace(/[.]/g, "").replace(/\s+/g, " ").trim();
  if (/^(porc(?:ao|oes)|doses?|servings?)$/.test(label)) return "serving";
  if (/^(fatias?|rebanadas?|slices?)$/.test(label)) return "slice";
  return /^(u|un|ud|unid|unids|und|unds|unidades?|units?|pcs?|pieces?|pecas?|ovos?|eggs?|bananas?|iogurtes?|yogurts?|yoghurts?|barras?(?: proteicas?| de proteina)?|bars?|barrinhas?|potes?|copos?|garrafas?|latas?|bottles?|cans?|embalagem|embalagens|pao(?: inteiro)?|paes(?: inteiros)?|loaf|loaves)$/.test(label) ? "unit" : null;
}

export function isCountUnit(unit: string): boolean {
  return countedPortion(unit) !== null;
}

const metricAmounts: Record<ServingBasis, Record<string, number>> = {
  "100g": { g: 1, grama: 1, gramas: 1, gram: 1, grams: 1, kg: 1000, quilograma: 1000, quilogramas: 1000 },
  "100ml": { ml: 1, mililitro: 1, mililitros: 1, cl: 10, dl: 100, l: 1000, litro: 1000, litros: 1000 },
};

export function metricMultiplier(unit: string, basis: ServingBasis) {
  const normalized = unit.trim().toLowerCase();
  return Object.hasOwn(metricAmounts[basis], normalized) ? metricAmounts[basis][normalized] : undefined;
}

export function resolveNutritionAmount(quantity: number, unit: string, basis: ServingBasis | undefined, amountPerCount: number | null | undefined, densityGramsPerMl?: number | null) {
  if (basis && isCountUnit(unit) && amountPerCount && Number.isFinite(amountPerCount) && amountPerCount > 0) {
    return { quantity: Math.round(quantity * amountPerCount * 1_000) / 1_000, unit: basis === "100g" ? "g" : "ml" };
  }
  if (basis === "100ml" && densityGramsPerMl && Number.isFinite(densityGramsPerMl) && densityGramsPerMl > 0) {
    const grams = metricMultiplier(unit, "100g");
    if (grams) return { quantity: Math.round(quantity * grams / densityGramsPerMl * 1_000) / 1_000, unit: "ml" };
  }
  return { quantity, unit };
}

export function scaleNutrients(per100: NutrientValues | null, basis: ServingBasis, quantity: number, unit: string): NutrientValues | null {
  if (!per100 || !Number.isFinite(quantity) || quantity <= 0 || quantity > 9_999_999) return null;
  if (Object.values(per100).some((value) => typeof value !== "number" || !Number.isFinite(value) || value < 0)) return null;
  const multiplier = metricMultiplier(unit, basis);
  if (!multiplier) return null;
  const factor = quantity * multiplier / 100;
  const round = (value: number) => Math.round(value * factor * 100) / 100;
  const totals = { caloriesKcal: round(per100.caloriesKcal), proteinG: round(per100.proteinG), carbohydrateG: round(per100.carbohydrateG), fatG: round(per100.fatG) };
  return Object.values(totals).every((value) => value <= 99_999_999.99) ? totals : null;
}

export const nutritionMatchKindSchema = z.enum(["exact", "similar", "generic"]);
export const draftCandidateSchema = z.object({
  id: z.string().uuid(),
  source: nutritionSourceSchema,
  sourceRef: z.string().nullable(),
  sourceUrl: z.string().nullable(),
  productName: z.string(),
  brand: z.string().nullable(),
  servingBasis: z.enum(["100g", "100ml"]),
  unitWeightGrams: z.number().positive().nullable().optional(),
  servingWeightGrams: z.number().positive().nullable().optional(),
  sliceWeightGrams: z.number().positive().nullable().optional(),
  servingVolumeMl: z.number().positive().nullable().optional(),
  unitVolumeMl: z.number().positive().nullable().optional(),
  densityGramsPerMl: z.number().positive().nullable().optional(),
  matchKind: nutritionMatchKindSchema.optional(),
  nutrientsPer100: nutrientValuesSchema.nullable(),
  confidence: z.number().min(0).max(1).nullable(),
});
export type DraftCandidate = z.infer<typeof draftCandidateSchema>;

export function documentedPortionWeight(candidate: Pick<DraftCandidate, "unitWeightGrams" | "servingWeightGrams" | "sliceWeightGrams">, unit: string) {
  const portion = countedPortion(unit);
  if (portion === "slice") return candidate.sliceWeightGrams;
  return portion === "serving" ? candidate.servingWeightGrams : candidate.unitWeightGrams;
}

export function documentedPortionMeasure(candidate: Pick<DraftCandidate,
  "servingBasis" | "unitWeightGrams" | "servingWeightGrams" | "sliceWeightGrams" | "servingVolumeMl" | "unitVolumeMl">, unit: string) {
  if (candidate.servingBasis === "100g") return documentedPortionWeight(candidate, unit);
  const count = countedPortion(unit);
  return count === "serving" ? candidate.servingVolumeMl : count === "unit" ? candidate.unitVolumeMl : undefined;
}

export const draftItemSchema = z.object({
  id: z.string().uuid(),
  position: z.number().int().min(0),
  interpretedName: z.string(),
  displayName: z.string(),
  quantity: z.number().positive(),
  unit: z.string(),
  selectedCandidateId: z.string().uuid().nullable(),
  nutrients: nutrientValuesSchema.nullable(),
  candidates: z.array(draftCandidateSchema),
  nutritionLookupStatus: nutritionLookupStatusSchema.nullable().optional(),
  ambiguity: z.string().nullable(),
});
export type DraftItem = z.infer<typeof draftItemSchema>;

export const mealDraftSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["interpreting", "review", "confirmed", "failed", "expired"]),
  inputText: z.string(),
  mealType: mealTypeSchema,
  eatenAt: z.string(),
  version: z.number().int().positive(),
  items: z.array(draftItemSchema),
});
export type MealDraft = z.infer<typeof mealDraftSchema>;

export const patchDraftInputSchema = z.object({
  version: z.number().int().positive(),
  mealType: mealTypeSchema,
  eatenAt: z.string().datetime(),
  items: z.array(z.object({
    id: z.string().uuid(),
    displayName: z.string().trim().min(1).max(200),
    quantity: z.number().positive(),
    unit: z.string().trim().min(1).max(30),
    selectedCandidateId: z.string().uuid().nullable(),
    nutrients: nutrientValuesSchema,
  })).min(1),
});
export type PatchDraftInput = z.infer<typeof patchDraftInputSchema>;

export const searchDraftNutritionInputSchema = z.object({
  version: z.number().int().positive(),
  displayName: z.string().trim().min(1).max(200),
  quantity: z.number().min(0.001).max(9_999_999).optional(),
  unit: z.string().trim().min(1).max(30).optional(),
});
export type SearchDraftNutritionInput = z.infer<typeof searchDraftNutritionInputSchema>;

export const confirmDraftInputSchema = z.object({
  version: z.number().int().positive(),
  idempotencyKey: z.string().min(8).max(200),
  name: z.string().trim().min(1).max(120),
});
export type ConfirmDraftInput = z.infer<typeof confirmDraftInputSchema>;

export const mealSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  mealType: mealTypeSchema,
  eatenAt: z.string(),
  version: z.number().int().positive(),
  totals: nutrientValuesSchema,
});
export type MealSummary = z.infer<typeof mealSummarySchema>;

export const mealDetailSchema = mealSummarySchema.extend({
  items: z.array(z.object({
    id: z.string().uuid(),
    name: z.string(),
    quantity: z.number().positive(),
    unit: z.string(),
    source: nutritionSourceSchema,
    sourceRef: z.string().nullable(),
    sourceUrl: z.string().nullable(),
    nutrients: nutrientValuesSchema,
  })),
});
export type MealDetail = z.infer<typeof mealDetailSchema>;

const nutritionReferenceUrl = z.url().refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password && (
    url.hostname === "openfoodfacts.org" || url.hostname.endsWith(".openfoodfacts.org") ||
    url.hostname === "fdc.nal.usda.gov" || url.hostname === "portfir.insa.min-saude.pt"
  );
});

export const updateMealInputSchema = z.object({
  version: z.number().int().positive(),
  name: z.string().trim().min(1).max(120),
  mealType: mealTypeSchema,
  eatenAt: z.string().datetime(),
  items: z.array(z.object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(200),
    quantity: z.number().positive(),
    unit: z.string().trim().min(1).max(30),
    source: nutritionSourceSchema,
    sourceRef: z.string().nullable(),
    sourceUrl: nutritionReferenceUrl.nullable(),
    nutrients: nutrientValuesSchema,
  })).min(1),
});
export type UpdateMealInput = z.infer<typeof updateMealInputSchema>;

