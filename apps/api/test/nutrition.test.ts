import { countedPortion, documentedPortionMeasure, documentedPortionWeight, resolveNutritionAmount, scaleNutrients } from "@nutriflow/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FoodLookup } from "../src/integrations/food-lookup";
import { OpenFoodFactsClient } from "../src/integrations/open-food-facts/client";
import { candidatePortions, foodIdentity, groundFoodIdentity } from "../src/integrations/nutrition";

const per100 = { caloriesKcal: 200, proteinG: 10, carbohydrateG: 20, fatG: 8 };

describe("nutrition calculations", () => {
  it("scales grams, millilitres and their metric multiples using the identified basis", () => {
    expect(scaleNutrients(per100, "100g", 37.5, "g")).toEqual({ caloriesKcal: 75, proteinG: 3.75, carbohydrateG: 7.5, fatG: 3 });
    expect(scaleNutrients(per100, "100g", 0.25, "kg")?.caloriesKcal).toBe(500);
    expect(scaleNutrients(per100, "100ml", 0.25, "l")?.caloriesKcal).toBe(500);
  });

  it("blocks incompatible quantities or unknown nutrition", () => {
    expect(scaleNutrients(per100, "100g", 1, "porção")).toBeNull();
    expect(scaleNutrients(per100, "100g", 100, "ml")).toBeNull();
    expect(scaleNutrients(null, "100g", 100, "g")).toBeNull();
    expect(scaleNutrients({ ...per100, fatG: Number.NaN }, "100g", 100, "g")).toBeNull();
  });

  it("distinguishes units, portions and metric amounts", () => {
    const weights = { unitWeightGrams: 125, servingWeightGrams: 75 };
    expect(countedPortion("1 unid.")).toBe("unit");
    expect(countedPortion("barra de proteína")).toBe("unit");
    expect(countedPortion("porções")).toBe("serving");
    expect(resolveNutritionAmount(2, "unidade(s)", "100g", documentedPortionWeight(weights, "unidade(s)"))).toEqual({ quantity: 250, unit: "g" });
    expect(resolveNutritionAmount(2, "porções", "100g", documentedPortionWeight(weights, "porções"))).toEqual({ quantity: 150, unit: "g" });
    expect(resolveNutritionAmount(50, "ml", "100g", 125)).toEqual({ quantity: 50, unit: "ml" });
  });
});

describe("local nutrition providers", () => {
  const lookup = (name: string, quantity = 100, unit = "g") => {
    const external = { search: vi.fn(async () => ({ candidates: [], unavailable: true })) };
    return new FoodLookup(external).lookup({ name, quantity, unit, searchTerm: name, ambiguity: null });
  };

  it("falls back to USDA when the optional PortFIR catalog is empty", async () => {
    expect(await lookup("banana")).toMatchObject({
      status: "matched",
      candidates: [{ source: "usda_food_data_central" }],
    });
  });

  it("uses the USDA edible weight for eggs in units, with an explicit estimate", async () => {
    const result = await lookup("ovos", 2, "unidades");
    expect(result).toMatchObject({ quantity: 100, unit: "g", candidates: [{ source: "usda_food_data_central", sourceRef: "173424" }] });
    expect(result.note).toContain("50 g");
  });

  it("uses the documented USDA banana unit and leaves a generic yogurt without a weight", async () => {
    expect(await lookup("banana", 1, "1 unidade")).toMatchObject({ quantity: 118, unit: "g", candidates: [{ source: "usda_food_data_central" }] });
    expect(await lookup("iogurte natural", 1, "iogurte")).toMatchObject({ quantity: 1, unit: "iogurte", candidates: [{ snapshot: { unitWeightGrams: null } }] });
  });

  it("keeps named products separate and distinguishes no matches from lookup failure", async () => {
    expect(await lookup("iogurte Danone")).toMatchObject({ status: "unavailable", candidates: [] });
    const off = { search: vi.fn(async () => ({ candidates: [], unavailable: false })) };
    const result = await new FoodLookup(off).lookup({ name: "iogurte Danone", searchTerm: "Danone", quantity: 100, unit: "g", ambiguity: null });
    expect(off.search).toHaveBeenCalledWith("iogurte Danone", "g", "Danone", { food: "iogurte", brands: ["Danone"] });
    expect(result.status).toBe("no_match");
  });

  it.each(["Pão integral", "pão de forma integral", "pão de molde integral", "whole-wheat bread", "pães integrais fatiados de trigo"])("scales two slices of %s with the USDA slice reference", async (name) => {
    const result = await lookup(name, 2, "fatias");
    const candidate = result.candidates[0]!;
    expect(candidate).toMatchObject({ source: "usda_food_data_central", sourceRef: "172688" });
    const weights = candidatePortions(candidate.snapshot);
    expect(documentedPortionWeight(weights, "pães inteiros")).toBeNull();
    const amount = resolveNutritionAmount(result.quantity, result.unit, candidate.servingBasis, documentedPortionWeight(weights, result.unit));
    expect(amount).toEqual({ quantity: 64, unit: "g" });
    expect(scaleNutrients(candidate.nutrientsPer100, candidate.servingBasis, amount.quantity, amount.unit)).toEqual({
      caloriesKcal: 161.28, proteinG: 7.97, carbohydrateG: 27.33, fatG: 2.24,
    });
  });

  it("uses the unbranded translated food type while preserving preparation across word order", async () => {
    const off = { search: vi.fn(async () => ({ candidates: [], unavailable: false })) };
    const input = { name: "slow cooked lentils", searchTerm: "lentils", identity: { brands: [], food: "cozidas lentilhas" },
      quantity: 125, unit: "g", ambiguity: null };
    const result = await new FoodLookup(off).lookup(input);
    expect(result.candidates[0]).toMatchObject({ sourceRef: "172421" });
    expect(off.search).not.toHaveBeenCalled();
  });

  it.each(["café preto sem açúcar", "café coado sem açúcar", "black coffee"])("scales %s natively in millilitres from the USDA reference", async (name) => {
    const result = await lookup(name, 200, "ml");
    const candidate = result.candidates[0]!;
    expect(candidate).toMatchObject({ sourceRef: "171890", servingBasis: "100ml", snapshot: { gramsPerFluidOunce: 29.6 } });
    expect(scaleNutrients(candidate.nutrientsPer100, "100ml", result.quantity, result.unit)).toEqual({
      caloriesKcal: 2, proteinG: 0.24, carbohydrateG: 0, fatG: 0.04,
    });
    const amount = resolveNutritionAmount(200, "g", "100ml", null, candidatePortions(candidate.snapshot).densityGramsPerMl);
    expect(amount.unit).toBe("ml");
    expect(amount.quantity).toBeCloseTo(199.821, 3);
    expect(resolveNutritionAmount(200, "g", "100ml", null)).toEqual({ quantity: 200, unit: "g" });
  });

  it.each([true, false])("requires explicit approval for a generic reference if the brand lookup returns no match (outage=%s)", async (unavailable) => {
    const off = { search: vi.fn(async () => ({ candidates: [], unavailable })) };
    const result = await new FoodLookup(off).lookup({ name: "Pão integral Continente", searchTerm: "pão integral", quantity: 2, unit: "fatias", ambiguity: null });
    expect(off.search).toHaveBeenCalledWith("Pão integral Continente", "fatias", "pão integral", { food: "pao integral", brands: ["Continente"] });
    expect(result).toMatchObject({ status: unavailable ? "unavailable" : "no_match", requiresSelection: true, candidates: [
      { sourceRef: "172688", snapshot: { matchKind: "generic", sliceWeightGrams: 32 } },
    ] });
  });

  it("preserves the user's explicit retailer when the extraction dropped it from the food name", async () => {
    const identity = groundFoodIdentity("pão integral", "pão integral", "pão integral", [], "Comi duas fatias de pão integral Continente");
    expect(identity).toEqual({ food: "pao integral", brands: ["Continente"] });
    const off = { search: vi.fn(async () => ({ candidates: [], unavailable: false })) };
    await new FoodLookup(off).lookup({ name: "pão integral", searchTerm: "pão integral", quantity: 2, unit: "fatia", ambiguity: null, identity });
    expect(off.search).toHaveBeenCalledWith("pão integral", "fatia", undefined, identity);
  });

  it("recognises the named retailer across equivalent bread names without copying it to other items", () => {
    const text = "Comi duas fatias de pão de forma integral do Continente e um ovo";
    expect(groundFoodIdentity("pão integral", "pão integral", "pão de forma integral", [], text).brands).toEqual(["Continente"]);
    expect(groundFoodIdentity("ovo", "ovo", "um ovo", ["Continente"], text).brands).toEqual([]);
    expect(groundFoodIdentity("pão integral", "pão integral", "pão integral", [], "Comi pão integral e uma barra proteica Pingo Doce").brands).toEqual([]);
  });
});

describe("Open Food Facts response", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("queries Portuguese and English, filters unrelated hits and preserves missing nutrition", async () => {
    const hit = { code: "1234567890123", product_name_pt: "Aveia", brands: ["A Marca"], nutriments: {
      "energy-kcal_100g": 360, proteins_100g: "", carbohydrates_100g: 60, fat_100g: 5,
    } };
    const fetch = vi.fn(async (_url: URL) => Response.json({ hits: [null, hit, hit, { code: "12345678", product_name: "Bolacha" }] }));
    vi.stubGlobal("fetch", fetch);
    const result = await new OpenFoodFactsClient().search("AVÊIA", "g");
    expect(fetch.mock.calls[0]?.[0].searchParams.get("q")).toBe("aveia");
    expect(fetch.mock.calls[0]?.[0].searchParams.get("langs")).toBe("pt,en");
    expect(result).toMatchObject({ unavailable: false, candidates: [{ sourceUrl: "https://world.openfoodfacts.org/product/1234567890123", nutrientsPer100: null }] });
  });

  it("confirms the per-100ml basis and uses reported kJ when kcal is unavailable", async () => {
    const fetch = vi.fn(async (url: URL) => Response.json(url.pathname === "/search"
      ? { hits: [{ code: "12345678", product_name: "Cola", quantity: "330 ml" }] }
      : { product: { nutrition_data_per: "100ml", nutriments: { "energy-kj_100g": 167.36, proteins_100g: 0, carbohydrates_100g: 10, fat_100g: 0 } } }));
    vi.stubGlobal("fetch", fetch);
    const result = await new OpenFoodFactsClient().search("cola", "ml");
    expect(result.candidates[0]).toMatchObject({ servingBasis: "100ml", nutrientsPer100: { caloriesKcal: 40, proteinG: 0 } });
  });

  it.each([
    [{ "energy-kcal_100g": 175, "energy-kj_100g": 738 }, 175],
    [{ "energy-kj_100g": 738 }, 176.39],
    [{ energy_100g: 738, energy_unit: "kcal" }, 176.39],
    [{ "energy-kcal_100g": 738, energy_100g: 738 }, 176.39],
    [{ "energy-kcal_100g": 738 }, undefined],
  ])("normalizes reported energy without turning 738 kJ into 738 kcal", async (energy, expected) => {
    const nutriments = { proteins_100g: 16, carbohydrates_100g: 3.1, fat_100g: 11.2, ...energy };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ hits: [{ code: "12345678", product_name: "Frango", nutriments }] })));
    const result = await new OpenFoodFactsClient().search("frango", "g");
    expect(result.candidates[0]?.nutrientsPer100?.caloriesKcal).toBe(expected);
  });

  it("finds Way Up variants for an unspecified Continente protein bar and asks for an explicit choice", async () => {
    const nutriments = { "energy-kcal_100g": 427, proteins_100g: 33, carbohydrates_100g: 38, fat_100g: 14 };
    const fetch = vi.fn(async (url: URL) => url.pathname !== "/search" ? Response.json({ product: {
      quantity: "50 g", serving_size: "50 g", stores_tags: ["Continente"],
    } }) : url.searchParams.get("q")?.includes("brands_tags") ? Response.json({ hits: [] }) : Response.json({ hits: [
      { code: "12345678", product_name: "Barra Proteica a Caramelo", brands: ["Way Up"], quantity: "50 g", nutriments },
      { code: "87654321", product_name: "Protein Bar Chocolate", brands: ["Way Up"], quantity: "50g", nutriments },
      { code: "87654322", product_name: "Barra de cereais", brands: ["Carrefour"], nutriments },
    ] }));
    vi.stubGlobal("fetch", fetch);
    const result = await new OpenFoodFactsClient().search("Barra de proteína Continente", "unidade");
    expect(fetch.mock.calls[0]?.[0].searchParams.get("q")).toContain('brands_tags:"continente"');
    expect(fetch.mock.calls[1]?.[0].searchParams.get("q")).toContain('countries_tags:"en:portugal"');
    expect(result.requiresSelection).toBe(true);
    expect(result.candidates.map((candidate) => candidate.sourceRef)).toEqual(["12345678", "87654321"]);
    expect(result.candidates.map((candidate) => candidate.snapshot.unitWeightGrams)).toEqual([50, 50]);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it.each([
    ["Barra Proteica", "50 g", "50 g", 50],
    ["Pack 4 barras", "4 × 50 g", "50 g", 50],
    ["Pack 4 barras", "200 g", "50 g", null],
    ["Barra Proteica", "200 g", "50 g", null],
    ["Pack 4 barras", "200 g", "1 barra (50 g)", 50],
    ["Produto sem unidade", "200 g", "50 g", null],
    ["Iogurtes naturais", "4 x 125 g", "100 g", 125],
    ["Iogurte natural", "500 g", "1 copo (125 g)", 125],
    ["Iogurte natural", "500 g", "125 g", null],
  ])("derives a documented unit weight from the product record for %s", async (name, quantity, serving_size, weight) => {
    const fetch = vi.fn(async () => Response.json({ product: { quantity, serving_size } }));
    vi.stubGlobal("fetch", fetch);
    expect((await new OpenFoodFactsClient().lookupPortionWeights("5601312106869", name))?.unitWeightGrams).toBe(weight);
  });

  it("retrieves a structured serving weight without treating it as the weight of one unit", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ product: { quantity: "500 g", serving_quantity: 125, serving_quantity_unit: "g" } })));
    expect(await new OpenFoodFactsClient().lookupPortionWeights("5601312106869", "Iogurte natural")).toMatchObject({ unitWeightGrams: null, servingWeightGrams: 125 });
  });

  it("finds the Pingo Doce variants via their brand taxon and converts a documented single bar", async () => {
    const nutriments = { "energy-kcal_100g": 391, proteins_100g: 50, carbohydrates_100g: 23, fat_100g: 12 };
    const fetch = vi.fn(async (_url: URL) => Response.json({ hits: [
      { code: "5607047017722", product_name_pt: "Barra Proteica com Sabor a Cookie & Cream", brands: ["Go Active", "Pingo Doce"], quantity: "50 g", serving_size: "50 g", nutriments },
      { code: "5607047003169", product_name_pt: "Barra Proteica Pistachio Crocante", brands: ["Go Active", "Pingo Doce"], quantity: "105 (3 x 35 g)", nutriments },
      { code: "5601009995523", product_name_pt: "Barras de cereais", brands: ["Pingo Doce"], nutriments },
    ] }));
    vi.stubGlobal("fetch", fetch);
    const result = await new OpenFoodFactsClient().search("BARRINHAS de proteína Pingo Doce", "unidade");
    expect(fetch.mock.calls[0]?.[0].searchParams.get("q")).toBe('barra proteica brands_tags:"pingo-doce"');
    expect(result).toMatchObject({ requiresSelection: true, discardedHits: 1, candidates: [
      { sourceRef: "5607047017722", snapshot: { unitWeightGrams: 50, matchKind: "exact" } },
      { sourceRef: "5607047003169", snapshot: { unitWeightGrams: 35 } },
    ] });
    expect(scaleNutrients(result.candidates[0]!.nutrientsPer100, "100g", 50, "g")).toEqual({
      caloriesKcal: 195.5, proteinG: 25, carbohydrateG: 11.5, fatG: 6,
    });
  });

  it("matches integral bread by brand regardless of the requested unit and does not treat a plain serving as a slice", async () => {
    const nutriments = { "energy-kcal_100g": 210, proteins_100g: 9.5, carbohydrates_100g: 33, fat_100g: 2.8 };
    const fetch = vi.fn(async (url: URL) => url.pathname === "/search" ? Response.json({ hits: [
      { code: "5601312182931", product_name_pt: "Pão de Forma Integral", brands: ["Continente"], quantity: "475 g", nutriments },
      { code: "5601312105435", product_name_pt: "Arroz integral", brands: ["Continente"], nutriments },
    ] }) : Response.json({ product: { serving_size: "21,5 g", quantity: "475 g", nutrition_data_per: "100g", nutriments } }));
    vi.stubGlobal("fetch", fetch);
    const result = await new OpenFoodFactsClient().search("Pães integrais Continente", "fatias");
    expect(fetch.mock.calls[0]?.[0].searchParams.get("q")).toBe('pao integral brands_tags:"continente"');
    expect(result).toMatchObject({ discardedHits: 1, candidates: [
      { sourceRef: "5601312182931", snapshot: { servingWeightGrams: 21.5, sliceWeightGrams: null, unitWeightGrams: null }, nutrientsPer100: { caloriesKcal: 210, proteinG: 9.5, carbohydrateG: 33, fatG: 2.8 } },
    ] });
    const differentUnit = await new OpenFoodFactsClient().search("Pães integrais Continente", "ml");
    expect(differentUnit.candidates[0]).toMatchObject({ servingBasis: "100g", nutrientsPer100: { caloriesKcal: 210, proteinG: 9.5, carbohydrateG: 33, fatG: 2.8 } });
  });

  it.each(["2 fatias (52 g)", "52 g (2 slices)", "2 rebanadas: 52 g"])("derives an explicitly reported slice from %s", async (serving_size) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ product: { quantity: "475 g", serving_size } })));
    expect(await new OpenFoodFactsClient().lookupPortionWeights("5601312182931", "Pão de Forma Integral"))
      .toMatchObject({ sliceWeightGrams: 26, unitWeightGrams: null });
  });

  it("labels a fallback flavour as similar and keeps it unselected", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ hits: [] })).mockResolvedValueOnce(Response.json({ hits: [
      { code: "5601312106869", product_name_pt: "Barra Proteica Sabor a Caramelo", brands: ["Way Up"], quantity: "50 g",
        nutriments: { "energy-kcal_100g": 427, proteins_100g: 27.2, carbohydrates_100g: 44.5, fat_100g: 15.3 } },
    ] })));
    expect(await new OpenFoodFactsClient().search("Barra proteica Continente de morango", "unidade"))
      .toMatchObject({ requiresSelection: true, candidates: [{ snapshot: { matchKind: "similar" } }] });
  });

  it.each([429, 503])("distinguishes provider HTTP %s from a successful empty search", async (status) => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status })).mockResolvedValueOnce(Response.json({ hits: [] }));
    vi.stubGlobal("fetch", fetch);
    const client = new OpenFoodFactsClient();
    expect(await client.search("nutella", "g")).toEqual({ candidates: [], unavailable: true });
    expect(await client.search("nutella", "g")).toEqual({ candidates: [], unavailable: false });
  });
});

describe("coverage matrix with simulated providers", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["Flocos de aveia Quaker", "Aveia em flocos", "QUAKER", "quaker"],
    ["Feijão preto Compal", "Feijão Preto", "Compal", "compal"],
    ["biscoito maria Cuétara", "Bolacha Maria", "CUETARA", "cuetara"],
    ["Bolachas Maria da marca artigo azul", "Bolachas Maria", "Artigo Azul", "artigo-azul"],
  ])("uses the same search and relevance rules for %s", async (input, product, brand, taxon) => {
    const nutriments = { "energy-kcal_100g": 200, proteins_100g: 10, carbohydrates_100g: 20, fat_100g: 8 };
    const fetch = vi.fn(async (_url: URL) => Response.json({ hits: [
      { code: "12345678", product_name_pt: product, brands: [brand], nutriments },
      { code: "12345679", product_name_pt: "Arroz branco", brands: [brand], nutriments },
    ] }));
    vi.stubGlobal("fetch", fetch);
    const result = await new OpenFoodFactsClient().search(input, "g");
    expect(fetch.mock.calls[0]?.[0].searchParams.get("q")).toContain('brands_tags:"' + taxon + '"');
    expect(result).toMatchObject({ discardedHits: 1, requiresSelection: true, candidates: [
      { sourceRef: "12345678", snapshot: { matchKind: "exact" }, nutrientsPer100: per100 },
    ] });
  });

  it("grounds an unfamiliar lowercase brand in the user text and rejects a brand proposed for the wrong item", () => {
    const description = "I had oat flakes from acorn valley and a green apple";
    expect(groundFoodIdentity("flocos de aveia", "flocos de aveia", "oat flakes from acorn valley", ["acorn valley", "made up"], description))
      .toEqual({ food: "flocos de aveia", brands: ["acorn valley"] });
    expect(groundFoodIdentity("maçã verde", "maçã verde", "a green apple", ["acorn valley"], description).brands).toEqual([]);
    expect(foodIdentity("Leite UHT meio-gordo Mimosa").brands).toEqual(["Mimosa"]);
  });

  it("converts a declared bottle volume and keeps grams incompatible without documented density", async () => {
    const nutriments = { "energy-kcal_100g": 40, proteins_100g: 0, carbohydrates_100g: 10, fat_100g: 0 };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ hits: [{
      code: "12345678", product_name_pt: "Sumo de maçã", brands: ["Pomar Azul"], quantity: "720 ml (4 × 18 cl)",
      serving_size: "1 garrafa (180 ml)", nutrition_data_per: "100ml", nutriments,
    }] })));
    const result = await new OpenFoodFactsClient().search("Sumo de maçã Pomar Azul", "garrafa");
    const candidate = result.candidates[0]!;
    const measure = documentedPortionMeasure({ servingBasis: candidate.servingBasis, ...candidatePortions(candidate.snapshot) }, "garrafa");
    expect(measure).toBe(180);
    expect(resolveNutritionAmount(2, "garrafas", "100ml", measure)).toEqual({ quantity: 360, unit: "ml" });
    expect(scaleNutrients(candidate.nutrientsPer100, "100ml", 360, "ml")).toEqual({ caloriesKcal: 144, proteinG: 0, carbohydrateG: 36, fatG: 0 });
    expect(scaleNutrients(candidate.nutrientsPer100, "100ml", 180, "g")).toBeNull();
  });
});
