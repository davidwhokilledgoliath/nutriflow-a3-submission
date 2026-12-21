import { scaleNutrients } from "@nutriflow/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FoodLookup } from "../src/integrations/food-lookup";
import { describeFood } from "../src/integrations/food-language";
import { OpenFoodFactsClient } from "../src/integrations/open-food-facts/client";

const off = () => ({ search: vi.fn().mockResolvedValue({ candidates: [], unavailable: false }) });
const input = (name: string, searchTerm = name, quantity = 100) => ({ name, searchTerm, quantity, unit: "g", ambiguity: null });

describe("food identity and preparation", () => {
  it.each([
    ["brócolis cozidos", "Brócolos cozidos"],
    ["steamed broccoli", "brócolos a vapor"],
    ["batata inglesa crua", "raw potato"],
    ["berinjela crua em cubos", "diced raw aubergine"],
    ["abobrinha cozida sem sal", "boiled zucchini without salt"],
    ["feijão vermelho escorrido", "drained red kidney beans"],
    ["unsweetened black coffee", "café preto sem açúcar"],
  ])("normalises %s and %s without losing preparation", (a, b) => {
    const first = describeFood(a);
    const second = describeFood(b);
    expect(first.key).toBe(second.key);
    expect(first.features).toEqual(second.features);
  });

  it.each(["Brócolis", "brócolos", "broccoli"])("normalises %s to the available USDA reference", async (name) => {
    const external = off();
    const result = await new FoodLookup(external).lookup(input(name));
    expect(result.requiresSelection).toBe(true);
    expect(result.candidates.map(({ sourceRef }) => sourceRef).sort()).toEqual(["170379"]);
    expect(external.search).not.toHaveBeenCalled();
  });

  it("offers an approximate cooked bean reference for 'sem caldo'", async () => {
    const external = off();
    const result = await new FoodLookup(external).lookup(input("Feijão Sem Caldo"));
    expect(result).toMatchObject({ status: "matched", quantity: 100, unit: "g", requiresSelection: true, note: /não especifica a drenagem/ });
    expect(result.candidates.map(({ sourceRef }) => sourceRef)).toEqual(["173735"]);
    expect(result.candidates.every(({ snapshot }) => snapshot.preparationApproximate)).toBe(true);
    expect(external.search).toHaveBeenCalledOnce();
  });

  it("keeps the bean variety even when the alternative search drops it", async () => {
    const result = await new FoodLookup(off()).lookup(input("feijão preto sem caldo", "feijão cozido"));
    expect(result.candidates.map(({ sourceRef }) => sourceRef)).toEqual(["173735"]);
    expect(result.requiresSelection).toBe(true);
  });

  it("keeps potatoes and sweet potatoes distinct and retains the recorded skin status", async () => {
    const lookup = new FoodLookup(off());
    const ordinary = await lookup.lookup(input("Batata Inglesa"));
    expect(ordinary.candidates.map(({ sourceRef }) => sourceRef)).toEqual(["170440"]);
    expect(ordinary.requiresSelection).toBe(true);
    const peeled = await lookup.lookup(input("batata inglesa cozida sem casca"));
    expect(peeled.candidates.map(({ sourceRef }) => sourceRef)).toEqual(["170440"]);
    const sweet = await lookup.lookup(input("sweet potato baked"));
    expect(sweet.candidates.map(({ sourceRef }) => sourceRef)).toEqual(["168483"]);
  });

  it.each([
    ["zucchini boiled and drained without salt", "169292", 22.5],
  ])("scales a verified reference for %s", async (name, code, caloriesKcal) => {
    const result = await new FoodLookup(off()).lookup(input(name, name, 150));
    const candidate = result.candidates[0]!;
    expect(candidate.sourceRef).toBe(code);
    expect(scaleNutrients(candidate.nutrientsPer100, candidate.servingBasis, result.quantity, result.unit)?.caloriesKcal).toBe(caloriesKcal);
  });

  it.each(["berinjela crua em cubos", "couve-flor cozida", "chicken grilled without skin"])(
    "reports no match for %s when no compatible reference is available",
    async (name) => {
      expect(await new FoodLookup(off()).lookup(input(name))).toMatchObject({ status: "no_match", candidates: [] });
    },
  );

  it("never falls back from a known preparation to an incompatible local record", async () => {
    const external = off();
    const result = await new FoodLookup(external).lookup(input("brócolis a vapor", "brócolos cozidos"));
    expect(result).toMatchObject({ status: "no_match", candidates: [] });
    expect(external.search).toHaveBeenCalledWith("brócolis a vapor", "g", "brócolos cozidos", expect.objectContaining({ food: "brocolos vapor" }));
  });

  it("does not replace a broth, a vegetable mix or a distinct variety with a simplified search hint", async () => {
    const lookup = new FoodLookup(off());
    for (const [meal, hint] of [["caldo de feijão", "feijão preto"], ["mistura de cenoura e ervilhas", "cenoura"], ["feijão verde", "feijão encarnado"]]) {
      const result = await lookup.lookup(input(meal!, hint));
      expect(result.candidates).toEqual([]);
    }
  });
});

describe("qualified product lookup with simulated OFF responses", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("broadens the search term but rejects broth, soup and dry beans", async () => {
    const nutriments = { "energy-kcal_100g": 80, proteins_100g: 6, carbohydrates_100g: 13, fat_100g: 0 };
    const fetch = vi.fn(async (url: URL) => Response.json({ hits: url.searchParams.get("q") === "feijao" ? [
      { code: "10000001", product_name_pt: "Caldo de feijão", nutriments },
      { code: "10000002", product_name_pt: "Sopa de feijão escorrido", nutriments },
      { code: "10000003", product_name_pt: "Feijão cru seco", nutriments },
      { code: "10000004", product_name_pt: "Feijão cozido com caldo", nutriments },
      { code: "10000005", product_name_pt: "Feijão cozido escorrido", nutriments },
    ] : [] }));
    vi.stubGlobal("fetch", fetch);
    const result = await new OpenFoodFactsClient().search("feijão sem caldo", "g");
    expect(fetch.mock.calls.map(([url]) => url.searchParams.get("q"))).toEqual(["feijao sem caldo", "feijao"]);
    expect(result.candidates.map(({ sourceRef }) => sourceRef)).toEqual(["10000005"]);
    expect(result.discardedHits).toBe(4);
  });

  it("does not equate added-sugar claims with unsweetened or allow a conflicting preparation", async () => {
    const nutriments = { "energy-kcal_100g": 5, proteins_100g: 0, carbohydrates_100g: 1, fat_100g: 0 };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ hits: [
      { code: "10000001", product_name_pt: "Bebida de amêndoa sem açúcar adicionado", nutriments, nutrition_data_per: "100ml" },
      { code: "10000002", product_name_pt: "Bebida de amêndoa com açúcar", nutriments, nutrition_data_per: "100ml" },
      { code: "10000003", product_name_en: "Unsweetened bebida de amêndoa", nutriments, nutrition_data_per: "100ml" },
    ] })));
    const result = await new OpenFoodFactsClient().search("bebida de amêndoa sem açúcar", "ml");
    expect(result.candidates.map(({ sourceRef }) => sourceRef)).toEqual(["10000003"]);
  });
});
