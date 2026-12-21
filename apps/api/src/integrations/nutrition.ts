import type { DraftCandidate, NutrientValues, ServingBasis } from "@nutriflow/contracts";

export interface NutritionCandidateInput {
  source: Exclude<DraftCandidate["source"], "manual">;
  sourceRef: string;
  sourceUrl: string;
  productName: string;
  brand: string | null;
  servingBasis: ServingBasis;
  nutrientsPer100: NutrientValues | null;
  confidence: number | null;
  snapshot: Record<string, unknown>;
}

export interface NutritionSearch {
  candidates: NutritionCandidateInput[];
  unavailable: boolean;
  requiresSelection?: boolean;
  discardedHits?: number;
}

export interface NutritionSource {
  search(term: string, unit: string, alternative?: string, identity?: FoodIdentity): Promise<NutritionSearch>;
}

export function normalizeFoodName(name: string): string {
  return name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const referenceConnectors = new Set(["de", "da", "do", "das", "dos", "em", "the", "of", "fatiado", "fatiada", "fatiados", "fatiadas", "sliced"]);

export function foodReferenceKey(name: string) {
  return normalizeFoodName(name).split(" ").filter((word) => word && !referenceConnectors.has(word))
    .map((word) => word === "paes" ? "pao" : word.replace(/ais$/, "al").replace(/oes$/, "ao").replace(/([aeiou])s$/, "$1"))
    .sort().join(" ");
}

export interface FoodIdentity {
  food: string;
  brands: string[];
}

const descriptors = new Set(["sem", "com", "forma", "integral", "integrais", "preto", "branco", "natural", "original", "light", "zero",
  "proteica", "proteico", "proteína", "chocolate", "caramelo", "baunilha", "morango", "cozido", "cru", "grelhado", "assado", "meio", "gordo",
  "uht", "g", "ml", "pack", "de", "do", "da"]);

function brandInText(text: string) {
  const marked = /(?:^|\s)(?:marca|brand)\s+([\p{L}\p{N}&'. -]{2,70})/iu.exec(text)?.[1];
  if (marked) return marked.split(/\s+(?:com|sem|sabor|flavou?r)\b/i)[0]?.trim();
  const names = text.match(/(?<=\p{Ll}\s)(?:\p{Lu}[\p{L}\p{N}'’-]*)(?:\s+\p{Lu}[\p{L}\p{N}'’-]*)*/gu) ?? [];
  return names.find((name) => !normalizeFoodName(name).split(" ").some((word) => descriptors.has(word)));
}

export function containsWords(text: string, phrase: string) {
  return Boolean(phrase) && ` ${text} `.includes(` ${phrase} `);
}

export function foodIdentity(name: string, groundedBrands: string[] = [], genericName?: string): FoodIdentity {
  const brands = groundedBrands.length ? groundedBrands : [brandInText(name) ?? ""];
  const labels = [...new Map(brands.filter(Boolean).map((label) => [normalizeFoodName(label), label] as const)).values()].slice(0, 3);
  const normalized = normalizeFoodName(name);
  let withoutBrand = ` ${normalized} `;
  for (const label of labels) withoutBrand = withoutBrand.replaceAll(` ${normalizeFoodName(label)} `, " ");
  const food = withoutBrand.trim().replace(/\s+(?:(?:da|de|do) marca|da|de|do|marca)$/, "").replace(/\s+/g, " ");
  return { food: (labels.length > 0 && genericName?.trim() && normalizeFoodName(genericName)) || food || normalized, brands: labels };
}

export function groundedFoodPhrase(name: string, genericName: string, quote: string, description: string) {
  const lower = description.toLocaleLowerCase("pt-PT");
  const anchors = [quote, name, genericName].filter((value) => value.trim().length >= 3);
  const anchor = anchors.find((value) => lower.includes(value.toLocaleLowerCase("pt-PT")));
  const position = anchor ? lower.indexOf(anchor.toLocaleLowerCase("pt-PT")) : -1;
  return anchor && position >= 0
    ? anchor + (description.slice(position + anchor.length).split(/[,;.!?\n]|\s+(?:e|and)\s+/i)[0] ?? "")
    : "";
}

export function groundFoodIdentity(name: string, genericName: string, quote: string, proposedBrands: string[], description: string) {
  const normalizedDescription = normalizeFoodName(description);
  const originalPhrase = groundedFoodPhrase(name, genericName, quote, description);
  const normalizedQuote = normalizeFoodName(originalPhrase);
  const confirmed = proposedBrands.filter((brand) => {
    const normalizedBrand = normalizeFoodName(brand);
    return containsWords(normalizedQuote || normalizedDescription, normalizedBrand);
  });
  if (!confirmed.length) {
    const inferred = brandInText(originalPhrase) ?? brandInText(name);
    if (inferred && containsWords(normalizedDescription, normalizeFoodName(inferred))) confirmed.push(inferred);
  }
  return confirmed.length ? foodIdentity(name, confirmed, genericName)
    : { food: normalizeFoodName(genericName) || normalizeFoodName(name), brands: [] };
}

export function candidatePortions(snapshot: Record<string, unknown> | null) {
  const positive = (value: unknown) => value === null || (typeof value === "number" && Number.isFinite(value) && value > 0) ? value : undefined;
  return {
    unitWeightGrams: positive(snapshot?.unitWeightGrams), servingWeightGrams: positive(snapshot?.servingWeightGrams),
    sliceWeightGrams: positive(snapshot?.sliceWeightGrams), densityGramsPerMl: positive(snapshot?.densityGramsPerMl),
    servingVolumeMl: positive(snapshot?.servingVolumeMl), unitVolumeMl: positive(snapshot?.unitVolumeMl),
  };
}
