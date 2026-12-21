import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MealLogPage } from "./MealLogPage";
import { ReviewPage } from "./ReviewPage";

const mocks = vi.hoisted(() => ({
  createDraft: vi.fn(), getDraft: vi.fn(), patchDraft: vi.fn(), confirmDraft: vi.fn(), searchDraftNutrition: vi.fn(),
}));

vi.mock("../lib/api", () => ({
  ApiRequestError: class ApiRequestError extends Error {},
  api: {
    createDraft: mocks.createDraft,
    getDraft: mocks.getDraft,
    patchDraft: mocks.patchDraft,
    confirmDraft: mocks.confirmDraft,
    searchDraftNutrition: mocks.searchDraftNutrition,
  },
}));

function renderRoute(path: string, element: React.ReactNode, extra?: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><Routes>
    <Route path={path.includes("review") ? "/app/review/:id" : "/app/log"} element={element} />
    {extra}
  </Routes></MemoryRouter></QueryClientProvider>);
}

describe("critical meal flow", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("submits a natural-language meal and opens review", async () => {
    mocks.createDraft.mockResolvedValue({ draft: { id: "4d52e83b-0648-459a-bc55-c471d2f8e522" } });
    renderRoute("/app/log", <MealLogPage />, <Route path="/app/review/:id" element={<div>Revisão aberta</div>} />);
    await userEvent.type(screen.getByLabelText(/descreve a refeição/i), "150 g de arroz e 120 g de salmão");
    await userEvent.click(screen.getByRole("button", { name: /interpretar refeição/i }));
    await waitFor(() => expect(mocks.createDraft).toHaveBeenCalledTimes(1));
    expect(mocks.createDraft.mock.calls[0]?.[0]).toEqual(expect.objectContaining({ inputText: "150 g de arroz e 120 g de salmão" }));
    expect(await screen.findByText("Revisão aberta")).toBeInTheDocument();
  });

  it("keeps the full meal description and permits retry when interpretation fails", async () => {
    mocks.createDraft.mockRejectedValueOnce(new Error("Temporary upstream failure"))
      .mockResolvedValueOnce({ draft: { id: "retry" } });
    renderRoute("/app/log", <MealLogPage />, <Route path="/app/review/:id" element={<div>Revisão aberta</div>} />);
    const description = screen.getByLabelText(/descreve a refeição/i);
    await userEvent.type(description, "150 g de arroz e uma maçã");
    await userEvent.click(screen.getByRole("button", { name: /interpretar refeição/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Tenta novamente/i);
    expect(description).toHaveValue("150 g de arroz e uma maçã");
    await userEvent.click(screen.getByRole("button", { name: /interpretar refeição/i }));
    expect(await screen.findByText("Revisão aberta")).toBeInTheDocument();
    expect(mocks.createDraft.mock.calls[1]?.[0]).toMatchObject({ inputText: "150 g de arroz e uma maçã" });
  });

  it("preserves review edits and manual nutrition when a new lookup fails", async () => {
    mocks.getDraft.mockResolvedValue({ draft: {
      id: "draft", version: 7, mealType: "lunch", items: [{
        id: "item", displayName: "Arroz", quantity: 100, unit: "g", candidates: [], selectedCandidateId: null,
        nutrients: { caloriesKcal: 130, proteinG: 2.7, carbohydrateG: 28, fatG: 0.3 }, ambiguity: null,
      }],
    } });
    mocks.searchDraftNutrition.mockRejectedValueOnce(new Error("Temporary upstream failure"));
    renderRoute("/app/review/draft", <ReviewPage />);
    const name = await screen.findByLabelText("Alimento");
    await userEvent.type(name, " cozido");
    await userEvent.click(screen.getByRole("button", { name: /voltar a pesquisar alimento/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/tenta novamente/i);
    expect(name).toHaveValue("Arroz cozido");
    expect(screen.getByLabelText("Quantidade")).toHaveValue(100);
    expect(screen.getByLabelText(/calorias/i)).toHaveValue(130);
    expect(screen.getByRole("button", { name: /confirmar e guardar/i })).toBeEnabled();
  });

  it("saves the reviewed values before confirming exactly once", async () => {
    const draft = {
      id: "4d52e83b-0648-459a-bc55-c471d2f8e522", status: "review", inputText: "100 g de arroz",
      mealType: "lunch", eatenAt: "2026-11-16T12:00:00.000Z", version: 1,
      items: [{
        id: "d97591de-3f4f-4dbd-b806-66ea319b7794", position: 0, interpretedName: "arroz",
        displayName: "Arroz branco", quantity: 100, unit: "g", selectedCandidateId: null,
        nutrients: { caloriesKcal: 130, proteinG: 2.7, carbohydrateG: 28, fatG: 0.3 }, candidates: [], ambiguity: null,
      }],
    } as const;
    mocks.getDraft.mockResolvedValue({ draft });
    mocks.patchDraft.mockResolvedValue({ draft: { ...draft, version: 2 } });
    mocks.confirmDraft.mockResolvedValue({ mealId: "7198a5cc-7144-4f51-9e31-80b6204e7ea9" });
    renderRoute("/app/review/4d52e83b-0648-459a-bc55-c471d2f8e522", <ReviewPage />, <Route path="/app/meals/:id" element={<div>Refeição guardada</div>} />);
    await screen.findByDisplayValue("Arroz branco");
    await userEvent.click(screen.getByRole("button", { name: /confirmar e guardar/i }));
    await waitFor(() => expect(mocks.patchDraft).toHaveBeenCalledTimes(1));
    expect(mocks.confirmDraft).toHaveBeenCalledWith(draft.id, expect.objectContaining({ version: 2, name: "Almoço" }));
    expect(await screen.findByText("Refeição guardada")).toBeInTheDocument();
  });

  it.each([
    ["unavailable", /fonte nutricional está temporariamente indisponível/i],
    ["no_match", /não encontrámos correspondências adequadas/i],
  ])("keeps unknown nutrients blank and prevents confirmation after %s", async (nutritionLookupStatus, message) => {
    mocks.getDraft.mockResolvedValue({ draft: {
      id: "draft", version: 1, status: "review", inputText: "Almoço de teste", mealType: "lunch", eatenAt: "2026-11-16T12:00:00.000Z",
      items: [{ id: "item", position: 0, displayName: "Alimento", quantity: 100, unit: "g", candidates: [], selectedCandidateId: null,
        nutrients: null, ambiguity: null, nutritionLookupStatus }],
    } });
    renderRoute("/app/review/draft", <ReviewPage />);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText(/calorias/i)).toHaveValue(null);
    expect(screen.getByText("Total indisponível")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /confirmar e guardar/i })).toBeDisabled();
    expect(mocks.patchDraft).not.toHaveBeenCalled();
  });

  it("recalculates a PortFIR candidate on quantity changes and blocks incompatible units", async () => {
    mocks.getDraft.mockResolvedValue({ draft: {
      id: "draft", version: 1, status: "review", inputText: "100 g de couve", mealType: "lunch", eatenAt: "2026-11-16T12:00:00.000Z",
      items: [{ id: "item", position: 0, displayName: "Couve-roxa", quantity: 100, unit: "g", selectedCandidateId: "portfir",
        nutrients: null, ambiguity: null, nutritionLookupStatus: "matched", candidates: [{ id: "portfir", source: "portfir_insa", sourceRef: "564",
          sourceUrl: "https://portfir.insa.min-saude.pt/pt/", productName: "Couve-roxa crua", servingBasis: "100g", brand: null,
          nutrientsPer100: { caloriesKcal: 30, proteinG: 2, carbohydrateG: 3.9, fatG: 0 } }] }],
    } });
    renderRoute("/app/review/draft", <ReviewPage />);
    expect(await screen.findByRole("link", { name: /INSA/i })).toBeInTheDocument();
    const quantity = screen.getByLabelText("Quantidade");
    await userEvent.clear(quantity);
    await userEvent.type(quantity, "150");
    expect(screen.getByLabelText(/calorias/i)).toHaveValue(45);
    const unit = screen.getByLabelText("Unidade");
    await userEvent.clear(unit);
    await userEvent.type(unit, "ml");
    expect(screen.getByLabelText(/calorias/i)).toHaveValue(null);
    expect(screen.getByRole("button", { name: /confirmar e guardar/i })).toBeDisabled();
  });

  it("refines only the chosen item and asks for a unit weight before confirming", async () => {
    const item = { id: "bar", position: 0, interpretedName: "Barra proteica", displayName: "Barra proteica", quantity: 1, unit: "unidade",
      selectedCandidateId: null, nutrients: null, ambiguity: null, candidates: [] };
    const draft = { id: "draft", version: 1, status: "review", inputText: "Uma barra", mealType: "snack", eatenAt: "2026-11-16T12:00:00.000Z", items: [item] };
    mocks.getDraft.mockResolvedValue({ draft });
    mocks.searchDraftNutrition.mockResolvedValue({ version: 2, item: { ...item, displayName: "Barra proteica Continente caramelo", candidates: [{
      id: "way-up", source: "open_food_facts", sourceRef: "5601312106869", sourceUrl: "https://world.openfoodfacts.org/product/5601312106869",
      productName: "Barra Proteica Sabor a Caramelo", brand: "Way Up", servingBasis: "100g", nutrientsPer100: { caloriesKcal: 427, proteinG: 31, carbohydrateG: 40, fatG: 13 },
    }] } });
    mocks.patchDraft.mockResolvedValue({ draft: { ...draft, version: 3 } });
    mocks.confirmDraft.mockResolvedValue({ mealId: "meal" });
    renderRoute("/app/review/draft", <ReviewPage />, <Route path="/app/meals/:id" element={<div>Refeição guardada</div>} />);
    const food = await screen.findByLabelText("Alimento");
    await userEvent.type(food, " Continente caramelo");
    await userEvent.click(screen.getByRole("button", { name: "Voltar a pesquisar alimento" }));
    expect(mocks.searchDraftNutrition).toHaveBeenCalledWith("draft", "bar", { version: 1, displayName: "Barra proteica Continente caramelo", quantity: 1, unit: "unidade" });
    await screen.findByRole("option", { name: /caramelo.*way up/i });
    await userEvent.selectOptions(screen.getByLabelText("Fonte nutricional"), "way-up");
    expect(screen.getByRole("button", { name: /confirmar e guardar/i })).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/peso por unidade/i), "50");
    expect(screen.getByLabelText(/calorias/i)).toHaveValue(213.5);
    await userEvent.click(screen.getByRole("button", { name: /confirmar e guardar/i }));
    expect(mocks.patchDraft).toHaveBeenCalledWith("draft", expect.objectContaining({ version: 2, items: [expect.objectContaining({ quantity: 50, unit: "g", selectedCandidateId: "way-up" })] }));
  });

  it("uses each selected flavour's documented weight and recalculates the four nutrients and meal total", async () => {
    const source = { source: "open_food_facts", brand: "Way Up", servingBasis: "100g", unitWeightGrams: 50 };
    const draft = { id: "draft", version: 1, status: "review", inputText: "Uma barra", mealType: "snack", eatenAt: "2026-11-16T12:00:00.000Z",
      items: [{ id: "bar", position: 0, displayName: "Barra proteica", quantity: 1, unit: "1 unidade", selectedCandidateId: null,
        nutrients: null, ambiguity: null, candidates: [
          { ...source, id: "caramelo", productName: "Caramelo", nutrientsPer100: { caloriesKcal: 427, proteinG: 27.2, carbohydrateG: 44.5, fatG: 15.3 } },
          { ...source, id: "chocolate", productName: "Chocolate", nutrientsPer100: { caloriesKcal: 352, proteinG: 50, carbohydrateG: 21, fatG: 11 } },
        ] }] };
    mocks.getDraft.mockResolvedValue({ draft });
    mocks.patchDraft.mockResolvedValue({ draft: { ...draft, version: 2 } });
    mocks.confirmDraft.mockResolvedValue({ mealId: "meal" });
    renderRoute("/app/review/draft", <ReviewPage />, <Route path="/app/meals/:id" element={<div>Refeição guardada</div>} />);
    const chooser = await screen.findByLabelText("Fonte nutricional");
    await userEvent.selectOptions(chooser, "caramelo");
    expect(screen.queryByLabelText(/peso por unidade/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/calorias/i)).toHaveValue(213.5);
    expect(screen.getByLabelText(/proteína/i)).toHaveValue(13.6);
    expect(screen.getByLabelText(/hidratos/i)).toHaveValue(22.25);
    expect(screen.getByLabelText(/gordura/i)).toHaveValue(7.65);
    await userEvent.selectOptions(chooser, "chocolate");
    expect(screen.getByLabelText(/calorias/i)).toHaveValue(176);
    const quantity = screen.getByLabelText("Quantidade");
    await userEvent.clear(quantity);
    await userEvent.type(quantity, "2");
    expect(screen.getByLabelText(/calorias/i)).toHaveValue(352);
    expect(screen.getByText("352 kcal estimadas")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /confirmar e guardar/i }));
    expect(mocks.patchDraft).toHaveBeenCalledWith("draft", expect.objectContaining({ items: [expect.objectContaining({ quantity: 100, unit: "g", selectedCandidateId: "chocolate" })] }));
  });

  it("uses the generic slice weight, asks for the brand's slice weight, and leaves whole loaves separate", async () => {
    const candidates = [
      { id: "brand", source: "open_food_facts", productName: "Pão de Forma Integral", brand: "Continente", matchKind: "similar",
        servingBasis: "100g", servingWeightGrams: 21.5, nutrientsPer100: { caloriesKcal: 210, proteinG: 9.5, carbohydrateG: 33, fatG: 2.8 } },
      { id: "generic", source: "usda_food_data_central", productName: "Pão de forma integral", matchKind: "generic",
        servingBasis: "100g", sliceWeightGrams: 32, nutrientsPer100: { caloriesKcal: 252, proteinG: 12.45, carbohydrateG: 42.71, fatG: 3.5 } },
    ];
    mocks.getDraft.mockResolvedValue({ draft: { id: "draft", version: 1, mealType: "snack", items: [
      { id: "bread", displayName: "Pão integral Continente", quantity: 2, unit: "fatias", selectedCandidateId: null, candidates },
    ] } });
    renderRoute("/app/review/draft", <ReviewPage />);
    const chooser = await screen.findByLabelText("Fonte nutricional");
    const calories = screen.getByLabelText(/calorias/i);
    expect(screen.getByText(/valores nutricionais estimados/i)).toBeInTheDocument();
    await userEvent.selectOptions(chooser, "brand");
    expect(calories).toHaveValue(null);
    await userEvent.type(screen.getByLabelText("Peso por fatia (g)"), "25");
    expect(calories).toHaveValue(105);
    await userEvent.selectOptions(chooser, "generic");
    expect(screen.queryByLabelText("Peso por fatia (g)")).not.toBeInTheDocument();
    expect(calories).toHaveValue(161.28);
    const unit = screen.getByLabelText("Unidade");
    await userEvent.clear(unit);
    await userEvent.type(unit, "pães inteiros");
    expect(screen.getByLabelText("Peso por unidade (g)")).toBeInTheDocument();
    expect(calories).toHaveValue(null);
  });

  it("asks for the volume of an unspecified coffee portion and saves the resulting millilitres", async () => {
    const coffee = { id: "coffee", source: "usda_food_data_central", productName: "Café preto filtrado sem açúcar", servingBasis: "100ml",
      nutrientsPer100: { caloriesKcal: 1, proteinG: .12, carbohydrateG: 0, fatG: .02 } };
    const draft = { id: "draft", version: 1, mealType: "other", items: [
      { id: "drink", displayName: "Café preto", quantity: 1, unit: "porção", selectedCandidateId: "coffee", candidates: [coffee] },
    ] };
    mocks.getDraft.mockResolvedValue({ draft });
    mocks.patchDraft.mockResolvedValue({ draft: { ...draft, version: 2 } });
    mocks.confirmDraft.mockResolvedValue({ mealId: "meal" });
    renderRoute("/app/review/draft", <ReviewPage />, <Route path="/app/meals/:id" element={<div>Refeição guardada</div>} />);
    const volume = await screen.findByLabelText("Volume por porção (ml)");
    expect(screen.getByRole("button", { name: /confirmar e guardar/i })).toBeDisabled();
    await userEvent.type(volume, "200");
    expect(screen.getByLabelText(/calorias/i)).toHaveValue(2);
    expect(screen.getByLabelText(/hidratos/i)).toHaveValue(0);
    await userEvent.click(screen.getByRole("button", { name: /confirmar e guardar/i }));
    expect(mocks.patchDraft).toHaveBeenCalledWith("draft", expect.objectContaining({ items: [expect.objectContaining({ quantity: 200, unit: "ml" })] }));
  });

  it("recalculates a yogurt's portion separately from an unknown whole unit", async () => {
    const yogurt = { id: "yogurt", source: "open_food_facts", productName: "Iogurte natural", servingBasis: "100g",
      unitWeightGrams: null, servingWeightGrams: 75, nutrientsPer100: { caloriesKcal: 60, proteinG: 4, carbohydrateG: 5, fatG: 2 } };
    mocks.getDraft.mockResolvedValue({ draft: {
      id: "draft", version: 1, inputText: "Iogurte", mealType: "snack", eatenAt: "2026-11-16T12:00:00.000Z", items: [{
        id: "item", position: 0, displayName: "Iogurte", quantity: 2, unit: "porções", selectedCandidateId: "yogurt", nutrients: null, ambiguity: null, candidates: [yogurt],
      }],
    } });
    renderRoute("/app/review/draft", <ReviewPage />);
    expect(await screen.findByText(/75 g por porção/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/calorias/i)).toHaveValue(90);
    const unit = screen.getByLabelText("Unidade");
    await userEvent.clear(unit);
    await userEvent.type(unit, "iogurtes");
    expect(screen.getByLabelText(/calorias/i)).toHaveValue(null);
    await userEvent.type(screen.getByLabelText(/peso por unidade/i), "125");
    expect(screen.getByLabelText(/calorias/i)).toHaveValue(150);
    expect(screen.getByText("150 kcal estimadas")).toBeInTheDocument();
  });
});

