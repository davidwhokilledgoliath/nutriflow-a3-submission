import { z } from "zod";
import { draftCandidateSchema, nutrientValuesSchema } from "@nutriflow/contracts";

export const educationStructuredIngredientSchema = z.object({
  name: z.string().trim().min(1).max(150), quantity: z.number().positive().max(100000),
  unit: z.enum(["g", "kg", "ml", "l", "unit", "tsp", "tbsp", "cup"]),
}).strict();
export const educationSourceRecipeSchema = z.object({
  title: z.string().min(1).max(150), instructions: z.string().max(10000),
  ingredients: z.array(educationStructuredIngredientSchema).min(1).max(20),
}).strict();
export const educationActivitySchema = z.object({
  id: z.string().min(1).max(100), title: z.string().min(1).max(200),
  task: z.string().min(1).max(2000), teacherRef: z.string().min(1).max(100),
  partnerMode: z.enum(["simulated", "real"]),
  workshopRef: z.string().min(1).max(100).optional(),
  sourceVersion: z.number().int().positive().optional(),
  servings: z.number().positive().max(100).optional(),
  recipe: educationSourceRecipeSchema.optional(),
});
export const educationCandidateSchema = draftCandidateSchema.extend({
  source: z.enum(["open_food_facts", "portfir_insa", "usda_food_data_central"]),
  retrievedAt: z.iso.datetime(), sourceSnapshot: z.record(z.string(), z.unknown()),
});
export const educationItemSchema = z.object({
  id: z.uuid(), name: z.string().min(1).max(200), quantity: z.number().positive().max(100000),
  unit: z.enum(["g", "ml"]), candidates: z.array(educationCandidateSchema).max(12),
  selectedCandidateId: z.uuid().nullable(), note: z.string().max(1000).nullable(),
  lookupStatus: z.enum(["matched", "no_match", "unavailable", "incomplete"]),
});
const analysisItemSchema = educationItemSchema.extend({ nutrients: nutrientValuesSchema, source: educationCandidateSchema });
export const educationAnalysisSchema = z.object({
  id: z.uuid(), confirmedAt: z.iso.datetime(), servings: z.number().positive().max(100),
  items: z.array(analysisItemSchema).min(1).max(20), totals: nutrientValuesSchema, perServing: nutrientValuesSchema,
});
const extractedItemSchema = z.object({
  name: z.string().min(1).max(200), quantity: z.number().positive().max(100000), unit: z.enum(["g", "ml"]),
  searchTerm: z.string().max(160), ambiguity: z.string().max(500).nullable(),
  identity: z.object({ food: z.string().max(200), brands: z.array(z.string().max(100)).max(3) }).optional(),
});
export const educationRecipeSchema = z.object({
  id: z.uuid(), version: z.number().int().positive(), activity: educationActivitySchema,
  inputText: z.string().max(4000), servings: z.number().positive().max(100),
  extracted: z.array(extractedItemSchema).min(1).max(20).nullable(), items: z.array(educationItemSchema).max(20),
  processingSince: z.iso.datetime().nullable(), error: z.string().max(500).nullable(),
  failedStage: z.enum(["extraction", "lookup"]).nullable(), confirmed: educationAnalysisSchema.nullable(),
  submissionKey: z.uuid().nullable(), delivery: z.enum(["not_confirmed", "pending_delivery", "delivered"]),
  feedback: z.object({
    status: z.enum(["pending_review", "reviewed"]).nullable(), comment: z.string().max(2000).nullable(),
    freshness: z.enum(["fresh", "stale", "unavailable"]), fetchedAt: z.iso.datetime().nullable(), checkedAt: z.iso.datetime(),
  }).nullable(),
});
export const educationAnalyseInputSchema = z.object({
  version: z.number().int().positive(), inputText: z.string().trim().min(1).max(4000),
  servings: z.number().positive().max(100),
  ingredients: z.array(educationStructuredIngredientSchema).min(1).max(20).optional(),
}).strict();
export const educationOpenInputSchema = z.object({
  code: z.string().min(24).max(128), redemptionKey: z.uuid(),
}).strict();
export const educationReviewInputSchema = z.object({
  version: z.number().int().positive(), servings: z.number().positive().max(100),
  items: z.array(z.object({ id: z.uuid(), quantity: z.number().positive().max(100000), unit: z.enum(["g", "ml"]), selectedCandidateId: z.uuid().nullable() }).strict()).min(1).max(20),
}).strict();
export const educationConfirmInputSchema = z.object({ version: z.number().int().positive(), explicit: z.literal(true) }).strict();
export type EducationRecipe = z.infer<typeof educationRecipeSchema>;
export type EducationItem = z.infer<typeof educationItemSchema>;
export type EducationActivity = z.infer<typeof educationActivitySchema>;
export type EducationAnalysis = z.infer<typeof educationAnalysisSchema>;
export type EducationAnalyseInput = z.infer<typeof educationAnalyseInputSchema>;
export type EducationReviewInput = z.infer<typeof educationReviewInputSchema>;

export function educationTotals(items: { nutrients: z.infer<typeof nutrientValuesSchema> }[]) {
  return items.reduce((sum, item) => {
    for (const key of ["caloriesKcal", "proteinG", "carbohydrateG", "fatG"] as const) sum[key] = Math.round((sum[key] + item.nutrients[key]) * 100) / 100;
    return sum;
  }, { caloriesKcal: 0, proteinG: 0, carbohydrateG: 0, fatG: 0 });
}
