import { countedPortion, scaleNutrients } from "@nutriflow/contracts";
import { foodReferenceKey, normalizeFoodName, type NutritionCandidateInput } from "../nutrition";
import { indexFoodVariants, type FoodDescription } from "../food-language";
import catalog from "./catalog.json";

const foods = new Map(catalog.flatMap((entry) => entry.aliases.map((alias) => [alias, entry] as const)));
const equivalentNames = new Map([...foods].map(([name, entry]) => [foodReferenceKey(name), entry]));
const variants = indexFoodVariants(catalog);

export function findGenericFood(name: string, quantity: number, unit: string) {
  const entry = foods.get(normalizeFoodName(name)) ?? equivalentNames.get(foodReferenceKey(name));
  if (!entry) return null;
  return makeReference(entry, quantity, unit);
}

export function usdaFoodVariants(description: FoodDescription, quantity: number, unit: string) {
  return variants(description).map(({ entry, ...match }) => ({ ...makeReference(entry, quantity, unit), ...match }));
}

function makeReference(entry: (typeof catalog)[number], quantity: number, unit: string) {
  const portion = entry.portion;
  const count = countedPortion(unit);
  const asPortion = portion && (count === "unit" || count === "serving");
  const densityGramsPerMl = entry.gramsPerFluidOunce ? entry.gramsPerFluidOunce / 29.5735295625 : null;
  const nutrients = densityGramsPerMl ? scaleNutrients(entry.nutrients, "100g", 100 * densityGramsPerMl, "g") : entry.nutrients;
  const candidate: NutritionCandidateInput = {
    source: "usda_food_data_central",
    sourceRef: entry.fdcId,
    sourceUrl: "https://fdc.nal.usda.gov/download-datasets/",
    productName: entry.name,
    brand: null,
    servingBasis: densityGramsPerMl ? "100ml" : "100g",
    nutrientsPer100: nutrients,
    confidence: null,
    snapshot: { dataset: "USDA FoodData Central SR Legacy 2018-04", description: entry.description, matchKind: "generic",
      nutrients, unitWeightGrams: portion?.grams ?? null, servingWeightGrams: portion?.grams ?? null,
      sliceWeightGrams: entry.sliceWeightGrams, ...(densityGramsPerMl ? { densityGramsPerMl, gramsPerFluidOunce: entry.gramsPerFluidOunce, nutrientsPer100Grams: entry.nutrients } : {}),
      ...(asPortion ? { portion } : {}) },
  };
  return {
    candidate,
    quantity: asPortion ? Math.round(quantity * portion.grams * 1_000) / 1_000 : quantity,
    unit: asPortion ? "g" : unit,
    note: asPortion ? `Conversão estimada: ${portion.grams} g de parte edível por unidade de referência USDA.`
      : entry.fdcId === "171890" ? "Referência para café filtrado sem açúcar. Se bebeste um expresso, pesquisa por «café expresso»." : null,
  };
}
