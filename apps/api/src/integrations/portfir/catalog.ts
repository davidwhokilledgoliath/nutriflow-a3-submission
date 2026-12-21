import { foodReferenceKey, normalizeFoodName, type NutritionCandidateInput } from "../nutrition";
import { indexFoodVariants, type FoodDescription } from "../food-language";
import localCatalog from "./catalog.json";

interface CatalogEntry {
  code: string;
  name: string;
  aliases: string[];
  description?: string;
  nutrients: NonNullable<NutritionCandidateInput["nutrientsPer100"]>;
}

const catalog: readonly CatalogEntry[] = localCatalog;

const foods = new Map(catalog.flatMap((entry) => [entry.name, ...entry.aliases].map((name) => [normalizeFoodName(name), entry] as const)));
const equivalentNames = new Map([...foods].map(([name, entry]) => [foodReferenceKey(name), entry]));
const variants = indexFoodVariants(catalog);

export function findPortugueseFood(name: string, quantity: number, unit: string) {
  const entry = foods.get(normalizeFoodName(name)) ?? equivalentNames.get(foodReferenceKey(name));
  if (!entry) return null;
  return makeReference(entry, name, quantity, unit);
}

export function portugueseFoodVariants(description: FoodDescription, quantity: number, unit: string) {
  return variants(description).map(({ entry, ...match }) => ({ ...makeReference(entry, description.food, quantity, unit), ...match }));
}

function makeReference(entry: (typeof catalog)[number], name: string, quantity: number, unit: string) {
  const candidate: NutritionCandidateInput = {
    source: "portfir_insa",
    sourceRef: entry.code,
    sourceUrl: "https://portfir.insa.min-saude.pt/pt/",
    productName: entry.name,
    brand: null,
    servingBasis: "100g",
    nutrientsPer100: entry.nutrients,
    confidence: null,
    snapshot: { dataset: "Base de Dados da Composição de Alimentos, INSA, v7.1 (2026)", code: entry.code, matchKind: "generic", nutrients: entry.nutrients },
  };
  const note = /^(frango|chicken)$/.test(normalizeFoodName(name)) ? "O corte e a preparação não foram indicados. Confirma a referência de frango cozido sem pele." : null;
  return { candidate, quantity, unit, note };
}
