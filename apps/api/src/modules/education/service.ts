import { scaleNutrients } from "@nutriflow/contracts";
import {
  educationRecipeSchema, educationCandidateSchema, educationTotals,
  type EducationRecipe, type EducationAnalyseInput, type EducationReviewInput,
} from "@nutriflow/contracts/education";
import { AppError } from "../../shared/errors";
import type { Env } from "../../types";
import { OpenAiMealExtractor, DEFAULT_OPENAI_MODEL, type MealExtractor } from "../../integrations/openai/meal-extractor";
import { FoodLookup } from "../../integrations/food-lookup";
import { OpenFoodFactsClient, looksLikeKjAsKcal } from "../../integrations/open-food-facts/client";
import { candidatePortions } from "../../integrations/nutrition";
import { PostgresEducationRepository, type EducationRepository } from "./repository";
import { SimulatedIskra, HttpIskra, type EducationPartner } from "./partner";

const PROCESSING_LEASE_MS = 120_000;
type Lookup = Pick<FoodLookup, "lookup">;
type Dependencies = { repository?: EducationRepository; extractor?: MealExtractor; lookup?: Lookup; partner?: EducationPartner };

export class EducationService {
  private readonly repository: EducationRepository;
  private readonly partner: EducationPartner;
  private readonly lookup: Lookup;
  constructor(private readonly env: Env, private readonly dependencies: Dependencies = {}) {
    this.repository = dependencies.repository ?? new PostgresEducationRepository(env);
    this.partner = dependencies.partner ?? (env.EDUCATION_ISKRA_MODE === "real" ? new HttpIskra(env) : new SimulatedIskra());
    this.lookup = dependencies.lookup ?? new FoodLookup(new OpenFoodFactsClient(env.OFF_USER_AGENT));
  }
  current(userId: string) { return this.repository.current(userId); }
  async open(userId: string, redemption?: { code: string; redemptionKey: string }) {
    if (redemption) {
      if (!this.partner.redeem) throw new AppError(400, "EDUCATION_MODE", "A ligação real não está ativa.");
      const { activity, grant } = await this.partner.redeem(redemption.code, redemption.redemptionKey);
      // Persist access before any nutritional provider runs. Renewal retains all work.
      return this.repository.create(userId, activity, grant);
    }
    const current = await this.repository.current(userId);
    if (current) return current;
    return this.repository.create(userId, await this.partner.context());
  }
  private assertEditable(state: EducationRecipe) {
    if (state.confirmed) throw new AppError(409, "EDUCATION_CONFIRMED", "A análise já foi confirmada e está preservada.");
    if (state.processingSince && Date.now() - Date.parse(state.processingSince) < PROCESSING_LEASE_MS) {
      throw new AppError(409, "EDUCATION_BUSY", "A análise está em curso. Aguarda ou recupera o estado guardado.");
    }
  }
  async analyse(userId: string, id: string, input: EducationAnalyseInput) {
    let state = await this.repository.get(userId, id);
    this.assertEditable(state);
    if (state.version !== input.version) throw new AppError(409, "EDUCATION_CONFLICT", "Recupera a versão guardada antes de continuar.");
    const structured = input.ingredients?.map(item => {
      if (!["g", "kg", "ml", "l"].includes(item.unit)) throw new AppError(422, "EDUCATION_CONVERSION_REQUIRED", "Indica uma equivalência documentada em g/ml para unidades, colheres e chávenas.");
      const quantity = item.quantity * (item.unit === "kg" || item.unit === "l" ? 1000 : 1);
      return { name: item.name, quantity, unit: item.unit === "ml" || item.unit === "l" ? "ml" : "g", searchTerm: item.name, ambiguity: null };
    });
    if (structured) {
      const parsed = educationRecipeSchema.shape.extracted.parse(structured);
      if (JSON.stringify(parsed) !== JSON.stringify(state.extracted)) state.items = [];
      state.extracted = parsed;
    } else if (state.activity.recipe) {
      throw new AppError(422, "EDUCATION_INGREDIENTS_REQUIRED", "Revê os ingredientes recebidos do Iskra antes de analisar.");
    } else if (state.inputText !== input.inputText) { state.extracted = null; state.items = []; }
    state.inputText = input.inputText; state.servings = input.servings; state.processingSince = new Date().toISOString(); state.error = null;
    state = await this.repository.save(userId, state, state.version);
    if (!state.extracted) {
      try {
        const extractor = this.dependencies.extractor ?? (this.env.OPENAI_API_KEY
          ? new OpenAiMealExtractor(this.env.OPENAI_API_KEY, this.env.OPENAI_MODEL ?? DEFAULT_OPENAI_MODEL) : undefined);
        if (!extractor) throw new Error("OpenAI not configured");
        const extracted = await extractor.extract(state.inputText);
        state.extracted = educationRecipeSchema.shape.extracted.parse(extracted.items.map(item => ({ ...item, unit: item.unit.toLowerCase() })));
      } catch {
        state.processingSince = null; state.failedStage = "extraction";
        state.error = "Não foi possível interpretar a receita. Usa quantidades em g/ml. O texto foi guardado; verifica a configuração OpenAI ou tenta novamente.";
        return this.repository.save(userId, state, state.version);
      }
      state = await this.repository.save(userId, state, state.version);
    }
    // Providers run outside SQL transactions. Persist each result immediately.
    for (let index = 0; index < state.extracted!.length; index++) {
      if (state.items[index]?.lookupStatus === "matched" && state.items[index]!.candidates.some(c => c.nutrientsPer100)) continue;
      const item = state.extracted![index]!;
      try {
        const { identity, ...lookupItem } = item;
        const result = await this.lookup.lookup({ ...lookupItem, ...(identity ? { identity } : {}) });
        const candidates = result.candidates.map(candidate => educationCandidateSchema.parse({
          id: crypto.randomUUID(), source: candidate.source, sourceRef: candidate.sourceRef, sourceUrl: candidate.sourceUrl,
          productName: candidate.productName, brand: candidate.brand, servingBasis: candidate.servingBasis,
          ...candidatePortions(candidate.snapshot), confidence: candidate.confidence,
          nutrientsPer100: candidate.source === "open_food_facts" && candidate.nutrientsPer100 && looksLikeKjAsKcal(candidate.nutrientsPer100) ? null : candidate.nutrientsPer100,
          retrievedAt: new Date().toISOString(), sourceSnapshot: candidate.snapshot,
        }));
        const preferred = result.requiresSelection ? undefined : candidates.find(c => scaleNutrients(c.nutrientsPer100, c.servingBasis, item.quantity, item.unit));
        state.items[index] = { id: state.items[index]?.id ?? crypto.randomUUID(), name: item.name, quantity: item.quantity, unit: item.unit,
          candidates, selectedCandidateId: preferred?.id ?? null, note: [item.ambiguity, result.note].filter(Boolean).join(" ").slice(0, 1000) || null, lookupStatus: result.status };
      } catch {
        state.items[index] = { id: state.items[index]?.id ?? crypto.randomUUID(), name: item.name, quantity: item.quantity, unit: item.unit,
          candidates: [], selectedCandidateId: null, note: "Pesquisa temporariamente indisponível. A receita foi preservada.", lookupStatus: "unavailable" };
      }
      state = await this.repository.save(userId, state, state.version);
    }
    state.processingSince = null;
    state.failedStage = state.items.some(item => item.lookupStatus === "unavailable" || item.lookupStatus === "no_match" || item.lookupStatus === "incomplete") ? "lookup" : null;
    return this.repository.save(userId, state, state.version);
  }
  async review(userId: string, id: string, input: EducationReviewInput) {
    const state = await this.repository.get(userId, id); this.assertEditable(state);
    if (state.version !== input.version || input.items.length !== state.items.length) throw new AppError(409, "EDUCATION_CONFLICT", "Recupera a revisão guardada antes de continuar.");
    const used = new Set<string>();
    state.items = input.items.map(edit => {
      const item = state.items.find(i => i.id === edit.id);
      if (!item || used.has(edit.id) || (edit.selectedCandidateId && !item.candidates.some(c => c.id === edit.selectedCandidateId))) throw new AppError(400, "EDUCATION_INVALID_SELECTION", "Seleciona uma referência desta receita.");
      used.add(edit.id);
      return { ...item, quantity: edit.quantity, unit: edit.unit, selectedCandidateId: edit.selectedCandidateId };
    });
    state.servings = input.servings; state.processingSince = null;
    return this.repository.save(userId, state, input.version);
  }
  async confirm(userId: string, id: string, version: number) {
    let state = await this.repository.get(userId, id);
    if (!state.confirmed) {
      this.assertEditable(state);
      if (version !== state.version || !state.items.length || state.items.length !== state.extracted?.length) throw new AppError(409, "EDUCATION_CONFLICT", "Guarda e recupera a revisão antes de confirmar.");
      const items = state.items.map(item => {
        const source = item.candidates.find(c => c.id === item.selectedCandidateId);
        const nutrients = source && scaleNutrients(source.nutrientsPer100, source.servingBasis, item.quantity, item.unit);
        if (!source || !nutrients) throw new AppError(422, "EDUCATION_INCOMPLETE", "Seleciona referências completas e quantidades em g/ml antes de confirmar.");
        return { ...item, source, nutrients };
      });
      const totals = educationTotals(items);
      const perServing = Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, Math.round(value / state.servings * 100) / 100])) as typeof totals;
      state.confirmed = { id: crypto.randomUUID(), confirmedAt: new Date().toISOString(), servings: state.servings, items, totals, perServing };
      state.submissionKey = crypto.randomUUID(); state.delivery = "pending_delivery"; state.processingSince = null; state.failedStage = null; state.error = null;
      state = await this.repository.save(userId, state, state.version);
    }
    if (state.delivery === "delivered") return state;
    try { await this.partner.submit(state.activity, state.confirmed!, state.submissionKey!, state.activity.partnerMode === "real" ? await this.repository.grant(userId, state.activity.id) : undefined); }
    catch (error) {
      // A committed association can outlive a lost acknowledgement.
      if (state.activity.partnerMode === "real") {
        let associated = false;
        try {
          await this.partner.review(state.activity, state.confirmed!.id, await this.repository.grant(userId, state.activity.id));
          associated = true;
        } catch { /* No authenticated matching association; retain pending delivery. */ }
        if (associated) {
          state.delivery = "delivered"; state.error = null;
          return this.repository.save(userId, state, state.version);
        }
      }
      state.error = error instanceof AppError ? error.message : "O envio ao parceiro falhou. A análise está confirmada e guardada; podes repetir o envio sem nova interpretação.";
      return this.repository.save(userId, state, state.version);
    }
    state.delivery = "delivered"; state.error = null;
    return this.repository.save(userId, state, state.version);
  }
  async feedback(userId: string, id: string) {
    const state = await this.repository.get(userId, id);
    if (!state.confirmed || state.delivery !== "delivered") throw new AppError(409, "EDUCATION_NOT_DELIVERED", "Envia a análise confirmada antes de consultar o comentário.");
    const checkedAt = new Date().toISOString();
    try {
      const review = await this.partner.review(state.activity, state.confirmed.id, state.activity.partnerMode === "real" ? await this.repository.grant(userId, state.activity.id) : undefined);
      state.feedback = { ...review, freshness: "fresh", fetchedAt: checkedAt, checkedAt }; state.error = null;
    } catch {
      state.feedback = state.feedback ? { ...state.feedback, freshness: "stale", checkedAt } : { status: null, comment: null, freshness: "unavailable", fetchedAt: null, checkedAt };
      state.error = "Não foi possível atualizar o comentário. A última cópia, quando existente, foi preservada.";
    }
    return this.repository.save(userId, state, state.version);
  }
  async partnerSnapshot(analysisId: string, grantRef: string) {
    const { state } = await this.repository.snapshot(analysisId, grantRef);
    const analysis = state.confirmed!;
    const nutrients = (value: typeof analysis.totals) => ({ kcal: value.caloriesKcal, proteinG: value.proteinG, carbohydrateG: value.carbohydrateG, fatG: value.fatG });
    return { id: analysis.id, activityId: state.activity.id, version: 1, status: "confirmed", confirmedAt: analysis.confirmedAt, servings: analysis.servings,
      items: analysis.items.map(item => ({ name: item.name, quantity: item.quantity, unit: item.unit, source: item.source.source, sourceRef: item.source.sourceRef, sourceUrl: item.source.sourceUrl, retrievedAt: item.source.retrievedAt, basis: item.source.servingBasis, per100: nutrients(item.source.nutrientsPer100!), totals: nutrients(item.nutrients) })),
      totals: nutrients(analysis.totals), perServing: nutrients(analysis.perServing) };
  }
}
