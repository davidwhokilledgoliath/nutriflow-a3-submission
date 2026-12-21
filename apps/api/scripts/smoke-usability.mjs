import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";

const eggs = { ref: "173424", quantities: [2, 100], units: ["unidade", "unidades", "g"], final: [100, "g"] };
const wheat = { ref: "172688", quantities: [2], units: ["fatia", "fatias"], final: [64, "g"], calories: 161.28 };
const cases = [
  ["Comi duas fatias de pão integral", [wheat]],
  ["Comi duas fatias de pão integral Continente", [{ ref: "5601312182931", alternatives: ["5601312184027", "5601312179115"],
    quantities: [2], units: ["fatia", "fatias"], final: [50, "g"], gramsPerSlice: 25 }]],
  ["Comi uma barra proteica Pingo Doce", [{ ref: "5607047017722", quantities: [1], units: ["unidade"], final: [50, "g"], calories: 195.5 }]],
  ["Comi uma barra proteica Continente Way Up", [{ ref: "5601312106869", quantities: [1], units: ["unidade"], final: [50, "g"], calories: 213.5 }]],
  ["Tomei 200 ml de café preto sem açúcar", [{ ref: "171890", quantities: [200], units: ["ml"], final: [200, "ml"], calories: 2 }]],
  ["Comi 100 g de frango", [{ ref: "246", quantities: [100], units: ["g"], final: [100, "g"], calories: 169 }]],
  ["Comi dois ovos e uma banana", [eggs, { ref: "173944", quantities: [1, 118], units: ["unidade", "g"], final: [118, "g"] }]],
  ["I ate two eggs and two slices of whole wheat bread", [eggs, wheat]],
  ["Comi dois ovos e duas fatias de pão de forma integral", [eggs, wheat]],
];
const measured = (ref, grams, calories, extra = {}) => [{ ref, quantities: [grams], units: ["g"], final: [grams, "g"], calories, ...extra }];
const foodDescriptionCases = [
  ["Comi 100 g de feijão sem caldo", measured("240002", 100, 90, { selection: true, note: /referência aproximada/i })],
  ["Comi 100 g de brócolis", measured("551", 100, 29, { selection: true })],
  ["Comi 100 g de batata inglesa", measured("586", 100, 59, { selection: true })],
  ["Comi 100 g de cenoura", measured("170393", 100, 41)],
  ["Comi 100 g de frango", measured("246", 100, 169)],
  ["I ate 150 g of zucchini, boiled and drained without salt.", measured("169292", 150, 22.5)],
  ["Comi 150 g de berinjela crua em cubos", measured("619", 150, 31.5)],
  ["Comi 120 g de couve-flor cozida", measured("557", 120, 25.2)],
];
const nutrientKeys = ["caloriesKcal", "proteinG", "carbohydrateG", "fatG"];

async function checkHomepage(origin, account, browserModule, review) {
  const { chromium } = createRequire(join(browserModule, "run.cjs"))("playwright");
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(origin);
    await page.getByRole("link", { name: "Entrar", exact: true }).click();
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Password").fill(account.password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL("**/app");
    await page.goto(origin);
    await page.getByRole("link", { name: "Ir ao dashboard", exact: true }).first().waitFor();
    assert.equal(await page.getByRole("link", { name: "Entrar", exact: true }).count(), 0);
    await page.getByRole("link", { name: "Ir ao dashboard", exact: true }).first().click();
    await page.waitForURL("**/app");
    console.log("Homepage com sessão real confirmada em viewport móvel.");
    if (review) {
      await page.goto(origin + "/app/review/" + review.draft.id);
      await page.getByText(/referência aproximada/i).waitFor();
      await page.getByLabel("Fonte nutricional").selectOption(review.selected.patch.selectedCandidateId);
      for (const [key, label] of [["caloriesKcal", "Calorias"], ["proteinG", "Proteína"], ["carbohydrateG", "Hidratos"], ["fatG", "Gordura"]]) {
        assert.equal(Number(await page.getByLabel(new RegExp("^" + label)).inputValue()), review.selected.nutrients[key]);
      }
      assert.equal(await page.getByRole("button", { name: "Confirmar e guardar" }).isEnabled(), true);
      console.log("Revisão autenticada no navegador: aviso, fonte e quatro nutrientes verificados a 390 px.");
    }
  } finally {
    await browser.close();
  }
}

async function checkMeal(app, token, number, inputText, expected, reportStage, verifyReview) {
  reportStage("interpretação da refeição");
  const draft = (await app(token, "/meal-drafts", 201, "POST", { inputText })).draft;
  assert.equal(draft.items.length, expected.length);
  if (verifyReview || number === 2 || number === 8) for (const item of draft.items) {
    const candidates = item.candidates.filter(({ sourceRef }) => /^\d{1,24}$/.test(sourceRef ?? ""));
    const name = item.displayName.replace(/[^\p{L}\p{N} -]/gu, "").slice(0, 100);
    const unit = item.unit.replace(/[^\p{L}\p{N} .-]/gu, "").slice(0, 30);
    console.log("Cenário " + number + " · diagnóstico: " + name + " · " + item.quantity + " " + unit + " · " +
      (item.nutritionLookupStatus ?? "sem estado") + " · " + (candidates.map(({ sourceRef, nutrientsPer100, matchKind }) =>
        sourceRef + "/" + (nutrientsPer100 ? "com nutrientes" : "incompleto") + "/" + (matchKind ?? "sem classe")).join(", ") || "sem fichas"));
  }
  reportStage("referências, unidades e nutrientes");
  const reviewed = expected.map((check) => {
    reportStage("procurar a referência nutricional esperada");
    const refs = [check.ref, ...(check.alternatives ?? [])];
    const item = draft.items.find((entry) => entry.candidates.some(({ sourceRef, nutrientsPer100 }) => refs.includes(sourceRef) && nutrientsPer100));
    assert.ok(item);
    const candidate = refs.map((ref) => item.candidates.find(({ sourceRef, nutrientsPer100 }) => sourceRef === ref && nutrientsPer100)).find(Boolean);
    reportStage("verificar nutrientes e origem da ficha");
    assert.ok(candidate.nutrientsPer100 && candidate.sourceUrl);
    reportStage("verificar a quantidade e a unidade interpretadas");
    assert.ok(check.quantities.includes(item.quantity) && check.units.includes(item.unit.toLowerCase()));
    if (check.selection) assert.equal(item.selectedCandidateId, null);
    if (check.note) assert.match(item.ambiguity ?? "", check.note);
    if (candidate.source === "open_food_facts") {
      reportStage("verificar seleção explícita da variante de marca");
      assert.equal(item.selectedCandidateId, null);
      assert.ok(item.candidates.some((option) => option.matchKind === "similar" || option.matchKind === "exact"));
    }
    const { caloriesKcal, proteinG, carbohydrateG, fatG } = candidate.nutrientsPer100;
    const [quantity, unit] = check.final;
    assert.equal(candidate.servingBasis, unit === "ml" ? "100ml" : "100g");
    const actualQuantity = check.gramsPerSlice ? item.quantity * (candidate.sliceWeightGrams ?? check.gramsPerSlice) : quantity;
    const proportional = (value) => Math.round(value * actualQuantity) / 100;
    const nutrients = { caloriesKcal: proportional(caloriesKcal), proteinG: proportional(proteinG),
      carbohydrateG: proportional(carbohydrateG), fatG: proportional(fatG) };
    if (check.calories !== undefined) assert.ok(Math.abs(nutrients.caloriesKcal - check.calories) < 0.011);
    return {
      source: candidate.source, ref: candidate.sourceRef, quantity: actualQuantity, unit, nutrients,
      patch: { id: item.id, displayName: item.displayName,
        quantity: check.gramsPerSlice && !candidate.sliceWeightGrams ? actualQuantity : item.quantity,
        unit: check.gramsPerSlice && !candidate.sliceWeightGrams ? unit : item.unit,
        selectedCandidateId: candidate.id, nutrients },
    };
  });
  const route = "/meal-drafts/" + draft.id;
  if (verifyReview) {
    reportStage("revisão no navegador em viewport móvel");
    await verifyReview({ draft, selected: reviewed[0] });
  }
  const saveBody = { version: draft.version, mealType: draft.mealType, eatenAt: draft.eatenAt, items: reviewed.map(({ patch }) => patch) };
  if (expected.some((check) => check.gramsPerSlice) && reviewed.some(({ patch }) => patch.unit === "g")) {
    reportStage("bloqueio de confirmação sem peso por fatia");
    await app(token, route, 422, "PATCH", { ...saveBody, items: [{ ...saveBody.items[0], quantity: 2, unit: "fatias" }] });
  }
  // When a product has no measured slice, simulate entering 25 g as the test user's measured weight.
  reportStage("revisão e confirmação");
  const saved = (await app(token, route, 200, "PATCH", saveBody)).draft;
  const confirmation = { name: "Refeição de teste " + number, version: saved.version, idempotencyKey: randomUUID() };
  const { mealId } = await app(token, route + "/confirm", 201, "POST", confirmation);
  reportStage("persistência dos quatro nutrientes e da fonte");
  const { meal } = await app(token, "/meals/" + mealId);
  for (const expectedItem of reviewed) {
    const persisted = meal.items.find((item) => item.sourceRef === expectedItem.ref);
    assert.ok(persisted);
    for (const key of ["source", "quantity", "unit", "nutrients"]) assert.deepEqual(persisted[key], expectedItem[key]);
  }
  return { meal, draft, route, confirmation };
}

export async function checkUsability({ app, a, b, origin, setStage, foodDescriptions = false }) {
  const startedAt = Date.now();
  const caseOnly = process.argv.find((argument) => /^--case=[1-9]$/.test(argument))?.at(-1);
  const completed = [];
  let interrupted = false;
  const activeCases = foodDescriptions ? foodDescriptionCases : cases;
  const browserModule = process.env.NUTRIFLOW_BROWSER_TEMP;
  for (const [index, [text, expected]] of activeCases.entries()) {
    const number = index + 1;
    if (caseOnly && caseOnly !== String(number)) continue;
    if (number === 9 && !caseOnly) await setTimeout(Math.max(0, 62_000 - (Date.now() - startedAt)));
    const owner = caseOnly || index % 2 === 0 ? a : b;
    let step;
    try {
      const result = await checkMeal(app, owner.token, number, text, expected, (value) => {
        step = value;
        setStage("cenário de usabilidade " + number + " · " + value);
      }, foodDescriptions && number === 1 && browserModule ? (review) => checkHomepage(origin, a, browserModule, review) : undefined);
      completed.push({ owner, ...result });
      console.log("Cenário " + number + ": confirmado · " + result.meal.items.map(({ nutrients, source, quantity, unit }) =>
        quantity + " " + unit + " · " + nutrients.caloriesKcal + " kcal (" + source + ")").join(" + "));
    } catch (error) {
      interrupted = true;
      const code = /^[A-Z_a-z0-9]{1,60}$/.test(error?.code ?? "") ? " " + error.code : "";
      const status = Number.isInteger(error?.status) ? " HTTP " + error.status : "";
      console.log("Cenário " + number + ": falhou em " + step + status + code + ".");
    }
  }
  setStage("histórico, isolamento e correção após confirmação");
  assert.ok(completed.length > 0);
  const sample = completed.find(({ owner }) => owner === a);
  assert.ok(sample);
  assert.equal((await app(a.token, sample.route + "/confirm", 201, "POST", sample.confirmation)).mealId, sample.meal.id);
  await app(b.token, sample.route, 404);
  await app(b.token, "/meals/" + sample.meal.id, 404);
  const before = (await app(a.token, "/dashboard")).totals;
  const ownMeals = completed.filter(({ owner }) => owner === a);
  for (const key of nutrientKeys) {
    const expected = ownMeals.reduce((sum, { meal }) => sum + meal.totals[key], 0);
    assert.ok(Math.abs(before[key] - expected) < .011);
  }
  const history = (await app(a.token, "/meals")).meals;
  assert.deepEqual(history.map(({ id }) => id).sort(), ownMeals.map(({ meal }) => meal.id).sort());
  const items = sample.meal.items.map((item, index) => index === 0
    ? { ...item, nutrients: { ...item.nutrients, caloriesKcal: item.nutrients.caloriesKcal + 10 } } : item);
  await app(a.token, "/meals/" + sample.meal.id, 200, "PUT", { ...sample.meal, items });
  const after = (await app(a.token, "/dashboard")).totals;
  assert.ok(Math.abs(after.caloriesKcal - before.caloriesKcal - 10) < .011);
  console.log("Histórico, dashboard, isolamento entre contas, idempotência e correção verificados.");
  if (browserModule && !foodDescriptions) {
    setStage("homepage com sessão autenticada");
    await checkHomepage(origin, a, browserModule);
  }
  setStage("resultado dos cenários de usabilidade");
  assert.equal(interrupted, false);
  return caseOnly;
}
