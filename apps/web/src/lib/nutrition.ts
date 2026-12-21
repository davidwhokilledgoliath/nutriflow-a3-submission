import { nutrientValuesSchema, type DraftCandidate, type NutrientValues } from "@nutriflow/contracts";

export const nutrientFields = [
  ["caloriesKcal", "Calorias", "kcal"], ["proteinG", "Proteína", "g"],
  ["carbohydrateG", "Hidratos", "g"], ["fatG", "Gordura", "g"],
] as const;

export const nutritionSources: Record<DraftCandidate["source"], string> = {
  open_food_facts: "Open Food Facts",
  usda_food_data_central: "USDA FoodData Central",
  portfir_insa: "Base de Dados da Composição de Alimentos · INSA · v7.1 (2026)",
  manual: "Valores manuais",
};

export function manualNutrition(values: Partial<NutrientValues>) {
  const result = nutrientValuesSchema.safeParse(values);
  return result.success && Object.values(result.data).some((value) => value > 0) ? result.data : null;
}
