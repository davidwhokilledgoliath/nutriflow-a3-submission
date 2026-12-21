import { countedPortion, type NutrientValues } from "@nutriflow/contracts";
import { z } from "zod";
import { containsWords, foodIdentity, normalizeFoodName, type NutritionCandidateInput, type NutritionSearch, type NutritionSource } from "../nutrition";
import { describeFood, foodWithQualifiers, isKnownIngredient, qualifierFit, regionalFoodName } from "../food-language";

const productFields = {
  nutrition_data_per: z.enum(["100g", "100ml"]).optional().catch(undefined),
  nutriments: z.record(z.string(), z.unknown()).optional().catch(undefined),
  quantity: z.string().max(120).optional().catch(undefined),
  serving_size: z.string().max(120).optional().catch(undefined),
  serving_quantity: z.union([z.number(), z.string().max(30)]).optional().catch(undefined),
  serving_quantity_unit: z.string().max(10).optional().catch(undefined),
  stores_tags: z.array(z.string().max(120)).max(40).optional().catch(undefined),
};
const searchHit = z.object({
  code: z.string().regex(/^\d{4,24}$/),
  product_name: z.string().trim().min(1).max(300).optional().catch(undefined),
  product_name_pt: z.string().trim().min(1).max(300).optional().catch(undefined),
  product_name_en: z.string().trim().min(1).max(300).optional().catch(undefined),
  brands: z.array(z.string().max(120)).max(20).optional().catch(undefined),
  categories_tags: z.array(z.string()).max(200).optional().catch(undefined),
  countries_tags: z.array(z.string()).max(100).optional().catch(undefined),
  ...productFields,
});
const searchBody = z.object({ hits: z.array(z.unknown()).max(20) });
const productBody = z.object({ product: z.object(productFields) });
const ignoreWords = new Set(["a", "da", "das", "de", "do", "dos", "e", "em", "the", "of", "com", "sabor", "flavour", "flavor", "100"]);
const flavourWords = new Set(["caramelo", "morango", "baunilha", "chocolate", "coco", "amendoim", "limão", "limao", "pistacio", "bolacha",
  "strawberry", "vanilla", "coconut", "lemon", "pistachio"]);
const fields = "code,product_name,product_name_pt,product_name_en,brands,quantity,serving_size,serving_quantity,serving_quantity_unit,categories_tags,countries_tags,nutrition_data_per,nutriments,stores_tags";
const measureFields = "quantity,serving_size,serving_quantity,serving_quantity_unit";

function searchWords(text: string) {
  const canonical = normalizeFoodName(text)
    .replace(/\b(?:whole wheat bread|wholemeal bread|whole wheat sandwich bread)\b/g, "pao integral")
    .replace(/\b(?:pao|paes) (?:de )?(?:forma|molde)(?: de trigo)? (?:100 )?integra(?:l|is)\b/g, "pao integral");
  return canonical.split(" ").filter((word) => word && !ignoreWords.has(word)).map((word) => {
    if (/^(bars?|barras?|barrinhas?)$/.test(word)) return "barra";
    if (/^(protein|proteinas?|proteic[ao]s?)$/.test(word)) return "proteica";
    if (/^(caramel|caramelo)$/.test(word)) return "caramelo";
    if (/^(peanuts?|amendoins?|amendoim)$/.test(word)) return "amendoim";
    if (/^(pao|paes)$/.test(word)) return "pao";
    if (/^(integral|integrais)$/.test(word)) return "integral";
    if (/^(cookies?|biscuits?|bolachas?|biscoitos?)$/.test(word)) return "bolacha";
    if (/^(oats?|aveias?)$/.test(word)) return "aveia";
    if (/^(flakes?|flocos?)$/.test(word)) return "floco";
    if (/^(beans?|feij(?:ao|oes))$/.test(word)) return "feijao";
    if (/^(milks?|leites?)$/.test(word)) return "leite";
    if (/^(yoghurts?|yogurts?|iogurtes?)$/.test(word)) return "iogurte";
    return word;
  });
}

function amount(value: unknown, max: number): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const converted = Number(value);
  return Number.isFinite(converted) && converted >= 0 && converted <= max ? converted : null;
}

function weightInGrams(value: string) {
  const match = /^(\d+(?:[.,]\d+)?)\s*(g|kg)\s*℮?$/i.exec(value.trim());
  if (!match) return null;
  const grams = Number(match[1]!.replace(",", ".")) * (match[2]!.toLowerCase() === "kg" ? 1_000 : 1);
  return grams > 0 && grams <= 100_000 ? grams : null;
}

function volumeInMillilitres(value: string) {
  const match = /^(\d+(?:[.,]\d+)?)\s*(ml|cl|dl|l)$/i.exec(value.trim());
  if (!match) return null;
  const unit = match[2]!.toLowerCase();
  const ml = Number(match[1]!.replace(",", ".")) * (unit === "l" ? 1000 : unit === "dl" ? 100 : unit === "cl" ? 10 : 1);
  return ml > 0 && ml <= 100_000 ? ml : null;
}

function documentedPortionWeights(name: string, product: z.infer<typeof searchHit> | z.infer<typeof productBody>["product"]) {
  const serving = product.serving_size?.trim() ?? "";
  const unit = "(?:barra|barrinha|bar|unid(?:ade)?|unit|piece|peça|ovo|egg|banana|iogurte|yog(?:h)?urt|copo|pot|pote|lata|can|garrafa|bottle)";
  const explicit = new RegExp(`^1\\s*${unit}\\b\\.?\\s*[(=:\\-]?\\s*(.+?)\\s*\\)?$`, "i").exec(serving)
    ?? new RegExp(`^(.+?)\\s*\\(\\s*1\\s*${unit}\\s*\\)$`, "i").exec(serving);
  const servedWeight = explicit ? weightInGrams(explicit[1]!) : null;
  const labelledWeight = /\(([^()]+)\)\s*$/.exec(serving)?.[1] ?? serving;
  const servingWeightGrams = servedWeight ?? weightInGrams(labelledWeight) ??
    weightInGrams(`${product.serving_quantity ?? ""} ${product.serving_quantity_unit ?? ""}`);
  const unitWeightGrams = servedWeight ?? packagedUnitMeasure(name, product.quantity ?? "", servingWeightGrams, weightInGrams);
  const slicesFirst = /^(\d+)\s*(?:fatias?|slices?|rebanadas?)\b\s*[(=:-]?\s*(.+?)\s*\)?$/i.exec(serving);
  const slicesLast = /^(.+?)\s*\(\s*(\d+)\s*(?:fatias?|slices?|rebanadas?)\s*\)$/i.exec(serving);
  const sliceCount = Number(slicesFirst?.[1] ?? slicesLast?.[2]);
  const sliceTotal = weightInGrams(slicesFirst?.[2] ?? slicesLast?.[1] ?? "");
  const sliceWeightGrams = sliceTotal && sliceCount > 0 ? sliceTotal / sliceCount : null;
  const servingVolumeMl = volumeInMillilitres(explicit?.[1] ?? labelledWeight) ??
    volumeInMillilitres(String(product.serving_quantity ?? "") + " " + (product.serving_quantity_unit ?? ""));
  const unitVolumeMl = (explicit ? volumeInMillilitres(explicit[1]!) : null)
    ?? packagedUnitMeasure(name, product.quantity ?? "", servingVolumeMl, volumeInMillilitres);
  return { unitWeightGrams, servingWeightGrams, sliceWeightGrams, servingVolumeMl, unitVolumeMl };
}

function packagedUnitMeasure(name: string, quantity: string, serving: number | null, readMeasure: (value: string) => number | null) {
  const label = normalizeFoodName(name);
  const multipack = /^\d+\s*[x×]\s*(.+)$/i.exec(quantity.trim());
  if (multipack) return readMeasure(multipack[1]!);
  const labelledPack = /^(\d+(?:[.,]\d+)?)\s*(g|kg|ml|cl|dl|l)?\s*\(\s*(\d+)\s*[x×]\s*(.+?)\s*\)$/i.exec(quantity.trim());
  if (labelledPack) {
    const perUnit = readMeasure(labelledPack[4]!);
    const total = labelledPack[2] ? readMeasure(labelledPack[1] + " " + labelledPack[2]) : Number(labelledPack[1]!.replace(",", "."));
    return perUnit && total !== null && Math.abs(perUnit * Number(labelledPack[3]) - total) < .01 ? perUnit : null;
  }
  if (/\b(?:packs?|multipacks?|caixas?|fardos?|embalagens|unidades)\b/.test(label)) return null;
  const packageSize = readMeasure(quantity);
  return serving === packageSize ? packageSize : null;
}

export function looksLikeKjAsKcal({ caloriesKcal, proteinG, carbohydrateG, fatG }: NutrientValues): boolean {
  const macroEnergy = 4 * (proteinG + carbohydrateG) + 9 * fatG;
  return caloriesKcal > 360 && macroEnergy > 0 && Math.abs(caloriesKcal / 4.184 - macroEnergy) <= macroEnergy * 0.1;
}

function readNutrients(values: Record<string, unknown> = {}): NutrientValues | null {
  const energyKj = amount(values["energy-kj_100g"], 4_184) ?? amount(values.energy_100g, 4_184);
  const explicitKcal = amount(values["energy-kcal_100g"], 1_000);
  const proteinG = amount(values.proteins_100g, 100);
  const carbohydrateG = amount(values.carbohydrates_100g, 100);
  const fatG = amount(values.fat_100g, 100);
  if (proteinG === null || carbohydrateG === null || fatG === null) return null;
  const macroEnergy = 4 * (proteinG + carbohydrateG) + 9 * fatG;
  const looksLikeKj = explicitKcal !== null && looksLikeKjAsKcal({ caloriesKcal: explicitKcal, proteinG, carbohydrateG, fatG });
  // A label occasionally duplicates its kJ entry in the kcal field. Require corroborating source data.
  const kcal = looksLikeKj
    ? energyKj !== null && Math.abs(energyKj / 4.184 - macroEnergy) <= macroEnergy * 0.1 ? energyKj / 4.184 : null
    : explicitKcal ?? (energyKj === null ? null : energyKj / 4.184);
  if (kcal === null) return null;
  if (kcal === 0 && proteinG + carbohydrateG + fatG > 0) return null;
  return { caloriesKcal: Math.round(kcal * 100) / 100, proteinG: Math.round(proteinG * 100) / 100,
    carbohydrateG: Math.round(carbohydrateG * 100) / 100, fatG: Math.round(fatG * 100) / 100 };
}

export class OpenFoodFactsClient implements NutritionSource {
  constructor(private readonly userAgent = "NutriFlow/0.1 (https://nutriflow.davi-furtado-df.workers.dev)") {}

  private async request(url: URL, timeout: number): Promise<unknown> {
    const response = await fetch(url, {
      headers: { "User-Agent": this.userAgent, Accept: "application/json" },
      signal: AbortSignal.timeout(timeout),
    });
    if (!response.ok) throw new Error("OFF HTTP failure");
    return response.json();
  }

  async lookupPortionWeights(code: string, name: string) {
    if (!/^\d{4,24}$/.test(code)) return null;
    try {
      const url = new URL(`https://world.openfoodfacts.org/api/v2/product/${code}.json`);
      url.searchParams.set("fields", measureFields);
      const { product } = productBody.parse(await this.request(url, 2_500));
      return documentedPortionWeights(name, product);
    } catch {
      return null;
    }
  }

  async search(term: string, unit: string, alternative?: string, identity = foodIdentity(term)): Promise<NutritionSearch> {
    const query = normalizeFoodName(term).slice(0, 160).trim();
    const description = describeFood(identity.food);
    const qualified = description.features.size > 0;
    const terms = searchWords(qualified ? description.food : regionalFoodName(identity.food));
    if (!terms.length) return { candidates: [], unavailable: false };
    const brands = identity.brands.map(normalizeFoodName).filter(Boolean);
    const named = brands.length > 0;
    const alternativeQuery = alternative && normalizeFoodName(alternative).slice(0, 160).trim();
    const productQuery = foodWithQualifiers(terms.join(" "), description.features).slice(0, 160).trim();
    const typeTerms = terms.filter((word) => !flavourWords.has(word));
    // Keep descriptive constraints intact. Relax flavour only when a food type remains.
    const marketTerms = typeTerms.length >= 2 && !terms.includes("sem") ? typeTerms : terms;
    const queries = named
      ? [...brands].reverse().slice(0, 2).map((brand) => ({ text: productQuery + ' brands_tags:"' + brand.replaceAll(" ", "-") + '"', scoped: true }))
      : [{ text: qualified ? productQuery : regionalFoodName(query), scoped: true }];
    if (alternativeQuery && alternativeQuery !== query && alternativeQuery !== productQuery) queries.push({ text: alternativeQuery, scoped: false });
    if (named || marketTerms.length < terms.length) {
      queries.push({ text: marketTerms.join(" ").slice(0, 160).trim() + ' countries_tags:"en:portugal"', scoped: false });
    }
    if (qualified && !named) queries.push({ text: description.food, scoped: false });
    const candidates = new Map<string, NutritionCandidateInput>();
    let unavailable = false;
    let discardedHits = 0;
    let detailBudget = 5;
    const count = countedPortion(unit);

    for (const { text: search, scoped } of queries.slice(0, 4)) {
      if ([...candidates.values()].some((candidate) => candidate.nutrientsPer100 && candidate.snapshot.matchKind === "exact")) break;
      const url = new URL("https://search.openfoodfacts.org/search");
      url.search = new URLSearchParams({ q: search, langs: "pt,en", page_size: "16", boost_phrase: "true", fields }).toString();
      try {
        const { hits } = searchBody.parse(await this.request(url, 3_500));
        const matching = new Map<string, { hit: z.infer<typeof searchHit>; name: string; exact: boolean; score: number }>();
        for (const entry of hits) {
          const result = searchHit.safeParse(entry);
          if (!result.success) { discardedHits += 1; continue; }
          const hit = result.data;
          if (matching.has(hit.code) || candidates.has(hit.code)) continue;
          const name = hit.product_name_pt ?? hit.product_name ?? hit.product_name_en;
          if (!name) { discardedHits += 1; continue; }
          const labels = [name, hit.product_name, hit.product_name_en].filter(Boolean).map((label) => regionalFoodName(label!));
          const profiles = labels.map(describeFood);
          const matchingPreparation = !qualified || profiles.some((profile) => qualifierFit(description.features, profile.features)
            && (!isKnownIngredient(description) || profile.key === description.key));
          if (!matchingPreparation) { discardedHits += 1; continue; }
          const labelText = (qualified ? profiles.map((profile) => profile.food) : labels).join(" ");
          const categoryLabels = (hit.categories_tags ?? []).map((tag) => tag.split(":").at(-1)).join(" ");
          const foodNames = new Set(searchWords(labelText));
          const foods = new Set([...foodNames, ...searchWords(categoryLabels)]);
          const labelsWithBrand = new Set(searchWords(labelText + " " + (hit.brands ?? []).join(" ")));
          const matchesBrand = (hit.brands ?? []).some((label) => brands.includes(normalizeFoodName(label)));
          const partialBrand = (hit.brands ?? []).some((label) => brands.some((brand) => containsWords(brand, normalizeFoodName(label))));
          const matchedStore = (hit.stores_tags ?? []).some((label) => brands.includes(normalizeFoodName(label)));
          const wordSet = named ? foods : new Set([...foods, ...labelsWithBrand]);
          const matchesFood = terms.every((word) => wordSet.has(word));
          const matchesName = terms.every((word) => (named ? foodNames : labelsWithBrand).has(word));
          const matchesType = marketTerms.every((word) => wordSet.has(word));
          const exact = matchesName && (!named || matchesBrand);
          if ((!matchesFood && (scoped || !matchesType)) || (scoped && named && !matchesBrand && !partialBrand)) {
            discardedHits += 1;
            continue;
          }
          const literal = [name, hit.product_name, hit.product_name_en].some((label) => label && normalizeFoodName(label) === query);
          const score = (literal ? 16 : 0) + (exact ? 8 : 0) + (partialBrand || matchedStore ? 4 : 0) +
            (hit.countries_tags?.includes("en:portugal") ? 2 : 0) + (readNutrients(hit.nutriments) ? 1 : 0);
          matching.set(hit.code, { hit, name, exact, score });
        }
        const ranked = [...matching.values()].sort((a, b) => b.score - a.score).slice(0, 5);
        const found = await Promise.all(ranked.map(async ({ hit, name, exact }, index) => {
          let product: z.infer<typeof productBody>["product"] = hit;
          const liquid = hit.categories_tags?.includes("en:beverages") || /\d\s*(?:ml|cl|dl|l)\b/i.test(hit.quantity ?? "");
          let weights = documentedPortionWeights(name, hit);
          const weight = liquid ? count === "serving" ? weights.servingVolumeMl : weights.unitVolumeMl
            : count === "slice" ? weights.sliceWeightGrams : count === "serving" ? weights.servingWeightGrams : weights.unitWeightGrams;
          const missingBasis = Boolean(liquid && !hit.nutrition_data_per);
          const missingMeasure = count && !weight && readNutrients(hit.nutriments);
          const checkStore = named && !exact && !scoped;
          if (detailBudget > 0 && (missingBasis || ((exact || !scoped) && missingMeasure) || checkStore)) {
            detailBudget -= 1;
            try {
              const detail = new URL(`https://world.openfoodfacts.org/api/v2/product/${hit.code}.json`);
              detail.searchParams.set("fields", measureFields + (missingBasis ? ",nutrition_data_per,nutriments" : "") + (checkStore ? ",stores_tags" : ""));
              const response = productBody.parse(await this.request(detail, 2_500)).product;
              product = { ...hit, ...response, nutriments: response.nutriments ?? hit.nutriments };
              weights = documentedPortionWeights(name, product);
            } catch {
              if (liquid && !hit.nutrition_data_per) unavailable = true;
            }
          }
          const basis = product.nutrition_data_per ?? (liquid ? null : "100g");
          const nutrients = basis ? readNutrients(product.nutriments) : null;
          const relatedStore = (product.stores_tags ?? []).some((label) => brands.includes(normalizeFoodName(label)));
          const candidate: NutritionCandidateInput = {
            source: "open_food_facts", sourceRef: hit.code, sourceUrl: `https://world.openfoodfacts.org/product/${hit.code}`,
            productName: name, brand: hit.brands?.join(", ") || null, servingBasis: basis ?? "100g",
            nutrientsPer100: nutrients, confidence: (exact ? .95 : relatedStore ? .8 : .65) - index * .01,
            snapshot: { code: hit.code, product_name: name, brands: hit.brands ?? [], nutrients, ...weights, basis,
              matchKind: exact ? "exact" : "similar" },
          };
          return candidate;
        }));
        for (const candidate of found) candidates.set(candidate.sourceRef, candidate);
      } catch {
        unavailable = true;
      }
    }
    const choices = [...candidates.values()].sort((a, b) => Number(Boolean(b.nutrientsPer100)) - Number(Boolean(a.nutrientsPer100))
      || (b.confidence ?? 0) - (a.confidence ?? 0)).slice(0, 5);
    return { candidates: choices, unavailable, ...(discardedHits ? { discardedHits } : {}),
      ...(named || choices.some((candidate) => candidate.snapshot.matchKind === "similar") ? { requiresSelection: true } : {}) };
  }
}
