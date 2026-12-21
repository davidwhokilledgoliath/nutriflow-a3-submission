import type { DraftItem } from "@nutriflow/contracts";
import { countedPortion, documentedPortionMeasure, resolveNutritionAmount, scaleNutrients } from "@nutriflow/contracts";
import type { ExtractedMeal } from "./openai/meal-extractor";
import { candidatePortions, containsWords, foodIdentity, normalizeFoodName, type NutritionSource } from "./nutrition";
import { containsKnownIngredient, describeFood, describedQualifiers, foodWithQualifiers, isKnownIngredient, preparationLabel, regionalFoodName } from "./food-language";
import { findGenericFood, usdaFoodVariants } from "./usda/catalog";
import { findPortugueseFood, portugueseFoodVariants } from "./portfir/catalog";

export class FoodLookup {
  constructor(private readonly commercial: NutritionSource, private readonly genericProviders = [findPortugueseFood, findGenericFood]) {}

  async lookup(item: ExtractedMeal["items"][number]) {
    const { name, quantity, unit } = item;
    const byName = describeFood(name);
    const parsed = item.identity ?? foodIdentity(name);
    const identity = isKnownIngredient(byName) ? {
      ...parsed, brands: parsed.brands.filter((brand) => !containsWords(normalizeFoodName(name), normalizeFoodName(brand))),
    } : parsed;
    const branded = identity.brands.length > 0;
    const main = branded ? describeFood(identity.food) : byName;
    const features = describedQualifiers(name, identity.food);
    const findLocal = (term: string) => {
      const references = this.genericProviders.map((provider) => provider(term, quantity, unit)).filter((match) => match !== null);
      return references.find((reference) => {
        const { candidate } = reference;
        const portions = candidatePortions(candidate.snapshot);
        const amount = resolveNutritionAmount(reference.quantity, reference.unit, candidate.servingBasis,
          documentedPortionMeasure({ servingBasis: candidate.servingBasis, ...portions }, reference.unit), portions.densityGramsPerMl);
        return scaleNutrients(candidate.nutrientsPer100, candidate.servingBasis, amount.quantity, amount.unit);
      }) ?? references[0];
    };
    const protectedIdentity = containsKnownIngredient(main);
    const reference = branded || features.size ? undefined : findLocal(name) ?? findLocal(regionalFoodName(name))
      ?? (!protectedIdentity ? findLocal(identity.food) ?? findLocal(item.searchTerm) : undefined);
    if (reference) return { ...reference, status: "matched" as const, candidates: [reference.candidate], requiresSelection: false };

    const description = { ...main, features };
    const variants = [...portugueseFoodVariants(description, quantity, unit), ...usdaFoodVariants(description, quantity, unit)];
    const exact = variants.filter(({ fit }) => fit === "exact");
    const relevant = exact.length ? exact : variants;
    const options = new Map<string, (typeof relevant)[number]>();
    for (const variant of relevant) {
      const key = variant.family ? variant.candidate.sourceRef : variant.preparation ?? "";
      if (!options.has(key)) options.set(key, variant);
    }
    const choices = [...options.values()].slice(0, 4);
    const approximate = choices.some(({ fit }) => fit === "approximate");
    const preparationUnspecified = !preparationLabel(features) && choices.some((choice) => choice.preparation);
    const noteOnVariants = approximate
      ? "Referência aproximada: a ficha indica o alimento cozido, mas não especifica a drenagem. Confirma a variedade e a preparação."
      : choices.length > 1 || preparationUnspecified ? "Escolhe a referência que corresponde à variedade e à preparação consumidas." : null;
    if (!branded && choices.length && !approximate) {
      const single = choices.length === 1 ? choices[0] : undefined;
      return {
        quantity: single?.quantity ?? quantity, unit: single?.unit ?? unit, status: "matched" as const,
        candidates: choices.map(({ candidate }) => candidate),
        note: noteOnVariants ?? single?.note ?? null, requiresSelection: approximate || choices.length > 1 || preparationUnspecified,
      };
    }

    const alternative = normalizeFoodName(name) === normalizeFoodName(item.searchTerm) ? undefined : item.searchTerm.trim() || undefined;
    const result = await this.commercial.search(name, unit, alternative, features.size
      ? { ...identity, food: foodWithQualifiers(main.food, features) } : identity);
    const complete = result.candidates.some((candidate) => candidate.nutrientsPer100);
    const generic = !features.size && ((branded ? findLocal(identity.food) : undefined)
      ?? (!protectedIdentity && !complete && alternative ? findLocal(alternative) : undefined));
    const local = generic ? [generic.candidate] : (complete && approximate ? [] : choices).map(({ candidate, fit }) => fit === "approximate"
      ? { ...candidate, snapshot: { ...candidate.snapshot, preparationApproximate: true } } : candidate);
    const candidates = [...result.candidates.slice(0, 5 - local.length), ...local];
    const status: NonNullable<DraftItem["nutritionLookupStatus"]> = complete
      ? "matched" : result.unavailable ? "unavailable" : (!branded && local.length) ? "matched" : result.candidates.length ? "incomplete" : "no_match";
    const note = (local.length ? noteOnVariants : null) ?? (local.length && !complete
      ? result.unavailable ? "A pesquisa da marca está temporariamente indisponível. Podes repetir a pesquisa ou escolher a referência genérica."
        : "Não foi encontrada uma ficha completa da marca. Confirma se a referência genérica é adequada."
      : generic && countedPortion(unit) === "unit" && generic.candidate.snapshot.sliceWeightGrams
        ? "Se comeste fatias de pão, usa «fatias» como unidade."
        : status === "no_match" && result.discardedHits
          ? "A pesquisa devolveu fichas que não correspondem ao alimento indicado." : null);
    return { candidates, status, quantity, unit, note, requiresSelection: local.length > 0 || branded || (result.requiresSelection ?? false) };
  }
}
