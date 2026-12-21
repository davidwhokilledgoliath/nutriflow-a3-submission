import { expect, it, vi } from "vitest";
import { findPortugueseFood } from "../src/integrations/portfir/catalog";

vi.mock("../src/integrations/portfir/catalog.json", () => ({
  default: [{
    code: "synthetic-01",
    name: "Synthetic vegetable",
    aliases: ["Synthetic alias"],
    nutrients: { caloriesKcal: 12, proteinG: 1, carbohydrateG: 2, fatG: 0 },
  }],
}));

it("recognises aliases and retains PortFIR provenance with a supplied local catalog", () => {
  expect(findPortugueseFood("Synthetic alias", 120, "g")).toMatchObject({
    quantity: 120,
    unit: "g",
    candidate: {
      source: "portfir_insa",
      sourceRef: "synthetic-01",
      servingBasis: "100g",
      nutrientsPer100: { caloriesKcal: 12 },
    },
  });
});
