import { webcrypto } from "node:crypto";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EducationRecipe } from "@nutriflow/contracts/education";
import { EducationPage } from "./EducationPage";
const mock = vi.hoisted(() => ({ educationCurrent: vi.fn(), educationOpen: vi.fn(), educationAnalyse: vi.fn(), educationReview: vi.fn(), educationConfirm: vi.fn(), educationFeedback: vi.fn() }));
vi.mock("../lib/api", () => ({ api: mock }));
const recipe: EducationRecipe = {
  id: "00000000-0000-4000-8000-000000000003", version: 3,
  activity: { id: "test-only-activity", title: "Atividade de teste", task: "Tarefa pedagógica de teste", teacherRef: "test-teacher", partnerMode: "simulated" },
  inputText: "100 g de alimento fictício", servings: 2, extracted: [{ name: "Alimento de teste", quantity: 100, unit: "g", searchTerm: "fixture", ambiguity: null }],
  processingSince: null, error: null, failedStage: null, confirmed: null, submissionKey: null, delivery: "not_confirmed", feedback: null,
  items: [{ id: "00000000-0000-4000-8000-000000000004", name: "Alimento de teste", quantity: 100, unit: "g", selectedCandidateId: "00000000-0000-4000-8000-000000000005", note: null, lookupStatus: "matched", candidates: [{
    id: "00000000-0000-4000-8000-000000000005", productName: "Ficha fictícia de teste", source: "usda_food_data_central", sourceRef: "fixture-only", sourceUrl: "https://example.invalid/fixture", servingBasis: "100g", brand: null, confidence: 1,
    retrievedAt: "2026-12-12T12:00:00Z", sourceSnapshot: { fixture: true }, nutrientsPer100: { caloriesKcal: 200, proteinG: 10, carbohydrateG: 20, fatG: 5 },
  }] }],
};
beforeEach(() => { vi.stubGlobal("crypto", webcrypto); vi.clearAllMocks(); mock.educationCurrent.mockResolvedValue({ recipe: structuredClone(recipe) }); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); window.history.replaceState(null,"","/"); });
describe("educational review UI with explicitly fictional fixtures", () => {
  it("restores title, task, input and per-serving totals without confirming", async () => {
    render(<EducationPage />); expect(await screen.findByText("Atividade de teste")).toBeInTheDocument();
    expect(screen.getByText("Tarefa pedagógica de teste")).toBeInTheDocument();
    expect(screen.getByLabelText("Ingredientes educativos")).toHaveValue(recipe.inputText);
    expect(screen.getByText("100 kcal por porção")).toBeInTheDocument(); expect(mock.educationConfirm).not.toHaveBeenCalled();
  });
  it("recalculates locally and requires saving an edited review before confirmation", async () => {
    const user = userEvent.setup(); render(<EducationPage />); const quantity = await screen.findByLabelText("Quantidade de Alimento de teste");
    await user.clear(quantity); await user.type(quantity, "50");
    expect(screen.getByText("50 kcal por porção")).toBeInTheDocument(); expect(screen.getByRole("button", { name: "Confirmar análise educativa" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Guardar revisão" })).toBeEnabled();
  });
  it("blocks unknown nutrition instead of displaying it as zero", async () => {
    const missing = structuredClone(recipe); missing.items[0]!.candidates[0]!.nutrientsPer100 = null;
    mock.educationCurrent.mockResolvedValue({ recipe: missing }); render(<EducationPage />);
    await screen.findByText("Atividade de teste"); expect(screen.getByRole("button", { name: "Confirmar análise educativa" })).toBeDisabled(); expect(screen.getAllByText("Indisponível")).toHaveLength(4);
  });
  it("only confirms following the explicit button action", async () => {
    mock.educationConfirm.mockResolvedValue({ recipe }); render(<EducationPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar análise educativa" }));
    await waitFor(() => expect(mock.educationConfirm).toHaveBeenCalledWith(recipe.id, recipe.version));
  });
  it("keeps edited input on failed provider requests", async () => {
    mock.educationAnalyse.mockRejectedValue(new Error("Temporariamente indisponível")); render(<EducationPage />);
    const field = await screen.findByLabelText("Ingredientes educativos"); await userEvent.clear(field); await userEvent.type(field, "150 g de banana");
    await userEvent.click(screen.getByRole("button", { name: "Analisar receita" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Temporariamente indisponível"); expect(field).toHaveValue("150 g de banana");
  });
});

describe("structured ingredient import UI", () => {
  it("prefills the partner recipe, permits ingredient correction and submits structured data", async () => {
    const imported=structuredClone(recipe); imported.activity.recipe={title:"Imported recipe",instructions:"Prepare safely",ingredients:[{name:"banana",quantity:100,unit:"g"}]};imported.extracted=null;imported.items=[];imported.inputText="100 g banana";
    mock.educationCurrent.mockResolvedValue({recipe:imported});mock.educationAnalyse.mockResolvedValue({recipe:imported});render(<EducationPage />);
    expect(await screen.findByText("Imported recipe")).toBeInTheDocument();expect(screen.getByText("Prepare safely")).toBeInTheDocument();
    const name=screen.getByLabelText("Ingrediente 1");await userEvent.clear(name);await userEvent.type(name,"cenoura");
    await userEvent.click(screen.getByRole("button",{name:"Analisar receita"}));
    expect(mock.educationAnalyse).toHaveBeenCalledWith(imported.id,expect.objectContaining({ingredients:[{name:"cenoura",quantity:100,unit:"g"}]}));
  });
  it("keeps corrected structured ingredients when analysis fails", async () => {
    const imported=structuredClone(recipe); imported.activity.recipe={title:"Imported recipe",instructions:"",ingredients:[{name:"banana",quantity:1,unit:"unit"}]};imported.extracted=null;imported.items=[];
    mock.educationCurrent.mockResolvedValue({recipe:imported});mock.educationAnalyse.mockRejectedValue(new Error("Documented conversion needed"));render(<EducationPage />);
    const quantity=await screen.findByLabelText("Quantidade importada 1");await userEvent.clear(quantity);await userEvent.type(quantity,"118");await userEvent.selectOptions(screen.getByLabelText("Unidade importada 1"),"g");
    await userEvent.click(screen.getByRole("button",{name:"Analisar receita"}));expect(await screen.findByRole("alert")).toHaveTextContent("Documented conversion needed");expect(quantity).toHaveValue(118);expect(screen.getByLabelText("Unidade importada 1")).toHaveValue("g");
  });
  it("provides real-mode code renewal without presenting a simulated activity", async () => {
    vi.stubEnv("VITE_EDUCATION_PARTNER_MODE","real");mock.educationCurrent.mockResolvedValue({recipe:null});mock.educationOpen.mockResolvedValue({recipe});render(<EducationPage />);
    const code=await screen.findByLabelText("Código de participação");expect(screen.queryByRole("button",{name:"Abrir atividade simulada"})).not.toBeInTheDocument();
    await userEvent.type(code,"f".repeat(48));await userEvent.click(screen.getByRole("button",{name:"Receber receita do Iskra"}));
    await waitFor(()=>expect(mock.educationOpen).toHaveBeenCalledWith({code:"f".repeat(48),redemptionKey:expect.any(String)}));expect(code).toHaveValue("");
  });
});


it("automatically imports the fragment handoff and removes the code from the URL", async () => {
  vi.stubEnv("VITE_EDUCATION_PARTNER_MODE","real");window.history.replaceState(null,"","/app/education#activityCode="+"b".repeat(48));mock.educationOpen.mockResolvedValue({recipe});render(<EducationPage/>);
  await waitFor(()=>expect(mock.educationOpen).toHaveBeenCalledWith({code:"b".repeat(48),redemptionKey:expect.any(String)}));await waitFor(()=>expect(window.location.hash).toBe(""));expect(await screen.findByText("Atividade de teste")).toBeInTheDocument();
});


it("labels hosted delivery and feedback as real Iskra communication", async () => {
  vi.stubEnv("VITE_EDUCATION_PARTNER_MODE", "real");
  const confirmed=structuredClone(recipe);confirmed.activity.partnerMode="real";confirmed.delivery="delivered";
  confirmed.confirmed={id:"00000000-0000-4000-8000-000000000008",confirmedAt:"2026-12-15T00:00:00Z",servings:2,items:[],totals:{caloriesKcal:200,proteinG:10,carbohydrateG:20,fatG:5},perServing:{caloriesKcal:100,proteinG:5,carbohydrateG:10,fatG:2.5}};
  mock.educationCurrent.mockResolvedValue({recipe:confirmed});render(<EducationPage />);
  expect(await screen.findByText(/Resultados enviados ao Iskra/)).toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Consultar comentário do Iskra"})).toBeInTheDocument();
  expect(screen.queryByText(/Envio simulado concluído/)).not.toBeInTheDocument();
});
