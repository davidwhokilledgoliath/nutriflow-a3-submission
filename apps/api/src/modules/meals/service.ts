import type {
  ConfirmDraftInput, CreateDraftInput, DraftCandidate, DraftItem, MealDetail, MealDraft,
  MealSummary, NutrientValues, PatchDraftInput, SearchDraftNutritionInput, UpdateMealInput,
} from "@nutriflow/contracts";
import { documentedPortionMeasure, isCountUnit, resolveNutritionAmount, scaleNutrients } from "@nutriflow/contracts";
import { createHash } from "node:crypto";
import { AppError } from "../../shared/errors";
import { withUserDatabase, type DatabaseQueries } from "../../shared/database";
import type { Env } from "../../types";
import { DEFAULT_OPENAI_MODEL, MEAL_PROMPT_VERSION, OpenAiMealExtractor, type MealExtractor } from "../../integrations/openai/meal-extractor";
import { looksLikeKjAsKcal, OpenFoodFactsClient } from "../../integrations/open-food-facts/client";
import { FoodLookup } from "../../integrations/food-lookup";
import { candidatePortions, type NutritionCandidateInput, type NutritionSource } from "../../integrations/nutrition";

type DraftRow = {
  id: string; status: MealDraft["status"]; input_text: string; meal_type: MealDraft["mealType"];
  eaten_at: Date; version: number;
};
type ItemRow = {
  id: string; position: number; interpreted_name: string; display_name: string; ambiguity: string | null; quantity: string;
  unit: string; selected_candidate_id: string | null; manual_calories_kcal: string | null;
  manual_protein_g: string | null; manual_carbohydrate_g: string | null; manual_fat_g: string | null;
  nutrition_lookup_status: DraftItem["nutritionLookupStatus"];
};
type CandidateRow = {
  id: string; draft_item_id: string; source: DraftCandidate["source"]; source_ref: string | null;
  source_url: string | null; product_name: string; brand: string | null; serving_basis: "100g" | "100ml";
  calories_kcal_per_100: string | null; protein_g_per_100: string | null;
  carbohydrate_g_per_100: string | null; fat_g_per_100: string | null; confidence: string | null;
  retrieved_at: Date | null; source_snapshot: Record<string, unknown> | null;
};

function candidateNutrients(row: CandidateRow): NutrientValues | null {
  if ([row.calories_kcal_per_100, row.protein_g_per_100, row.carbohydrate_g_per_100, row.fat_g_per_100].some((v) => v === null)) return null;
  const values = {
    caloriesKcal: Number(row.calories_kcal_per_100), proteinG: Number(row.protein_g_per_100),
    carbohydrateG: Number(row.carbohydrate_g_per_100), fatG: Number(row.fat_g_per_100),
  };
  return row.source === "open_food_facts" && looksLikeKjAsKcal(values) ? null : values;
}

function nutritionAmount(quantity: number, unit: string, basis: CandidateRow["serving_basis"], snapshot: CandidateRow["source_snapshot"]) {
  const portions = candidatePortions(snapshot);
  return resolveNutritionAmount(quantity, unit, basis, documentedPortionMeasure({ servingBasis: basis, ...portions }, unit), portions.densityGramsPerMl);
}

function displayCandidate(row: CandidateRow): DraftCandidate {
  const kind = row.source_snapshot?.matchKind;
  const matchKind = kind === "exact" || kind === "similar" || kind === "generic" ? kind : undefined;
  return { id: row.id, source: row.source, sourceRef: row.source_ref, sourceUrl: row.source_url,
    productName: row.product_name, brand: row.brand, servingBasis: row.serving_basis,
    ...candidatePortions(row.source_snapshot), matchKind,
    nutrientsPer100: candidateNutrients(row), confidence: row.confidence === null ? null : Number(row.confidence) };
}

async function storeCandidate(client: DatabaseQueries, itemId: string, candidate: NutritionCandidateInput, refresh = false) {
  const result = await client.query<CandidateRow>(
    `INSERT INTO meal_draft_candidates
      (draft_item_id, source, source_ref, source_url, product_name, brand, serving_basis,
        calories_kcal_per_100, protein_g_per_100, carbohydrate_g_per_100, fat_g_per_100, confidence, source_snapshot)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     ${refresh ? `ON CONFLICT (draft_item_id, source, source_ref) DO UPDATE SET
       product_name=EXCLUDED.product_name, brand=EXCLUDED.brand, serving_basis=EXCLUDED.serving_basis,
       calories_kcal_per_100=EXCLUDED.calories_kcal_per_100, protein_g_per_100=EXCLUDED.protein_g_per_100,
       carbohydrate_g_per_100=EXCLUDED.carbohydrate_g_per_100, fat_g_per_100=EXCLUDED.fat_g_per_100,
       confidence=EXCLUDED.confidence, source_snapshot=EXCLUDED.source_snapshot, retrieved_at=now()` : ""}
     RETURNING *`,
    [itemId, candidate.source, candidate.sourceRef, candidate.sourceUrl, candidate.productName, candidate.brand,
      candidate.servingBasis, candidate.nutrientsPer100?.caloriesKcal ?? null, candidate.nutrientsPer100?.proteinG ?? null,
      candidate.nutrientsPer100?.carbohydrateG ?? null, candidate.nutrientsPer100?.fatG ?? null, candidate.confidence, JSON.stringify(candidate.snapshot)],
  );
  return displayCandidate(result.rows[0]!);
}

function manualNutrients(row: ItemRow): NutrientValues | null {
  if ([row.manual_calories_kcal, row.manual_protein_g, row.manual_carbohydrate_g, row.manual_fat_g].some((v) => v === null)) return null;
  return {
    caloriesKcal: Number(row.manual_calories_kcal), proteinG: Number(row.manual_protein_g),
    carbohydrateG: Number(row.manual_carbohydrate_g), fatG: Number(row.manual_fat_g),
  };
}

function includesNutrition(values: NutrientValues): boolean {
  return Object.values(values).some((value) => value > 0);
}

export class MealService {
  private readonly extractor: MealExtractor | undefined;
  private readonly nutrition: FoodLookup;

  constructor(private readonly env: Env, dependencies?: { extractor?: MealExtractor; nutrition?: NutritionSource }) {
    this.extractor = dependencies?.extractor;
    this.nutrition = new FoodLookup(dependencies?.nutrition ?? new OpenFoodFactsClient(env.OFF_USER_AGENT));
  }

  private createExtractor(): MealExtractor {
    if (!this.env.OPENAI_API_KEY) throw new AppError(503, "OPENAI_NOT_CONFIGURED", "A interpretação ainda não está configurada.");
    return new OpenAiMealExtractor(this.env.OPENAI_API_KEY, this.env.OPENAI_MODEL ?? DEFAULT_OPENAI_MODEL);
  }

  async createDraft(userId: string, input: CreateDraftInput): Promise<MealDraft> {
    const extractor = this.extractor ?? this.createExtractor();
    const draftId = await withUserDatabase(this.env, userId, async (client) => {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO meal_drafts (user_id, input_text, meal_type, eaten_at)
         VALUES ($1,$2,$3,COALESCE($4::timestamptz,now())) RETURNING id`,
        [userId, input.inputText, input.mealType, input.eatenAt ?? null],
      );
      return inserted.rows[0]!.id;
    });

    try {
      const extracted = await extractor.extract(input.inputText);
      const lookups: Awaited<ReturnType<FoodLookup["lookup"]>>[] = [];
      for (let offset = 0; offset < extracted.items.length; offset += 3) {
        lookups.push(...await Promise.all(extracted.items.slice(offset, offset + 3).map((item) => this.nutrition.lookup(item))));
      }
      await withUserDatabase(this.env, userId, async (client) => {
        for (let index = 0; index < extracted.items.length; index += 1) {
          const item = extracted.items[index]!;
          const { candidates, quantity, unit, status, note, requiresSelection } = lookups[index]!;
          const suggestions = candidates.map((candidate) => {
            const amount = nutritionAmount(quantity, unit, candidate.servingBasis, candidate.snapshot);
            return { candidate, nutrients: scaleNutrients(candidate.nutrientsPer100, candidate.servingBasis, amount.quantity, amount.unit) };
          });
          const single = suggestions.length === 1 ? suggestions[0] : undefined;
          const preferred = requiresSelection ? undefined : suggestions.find((match) => match.nutrients)
            ?? (single?.candidate.nutrientsPer100 ? single : undefined);
          const nutrients = preferred?.nutrients;
          const ambiguity = [note, item.ambiguity].filter(Boolean).join(" ").slice(0, 500) || null;
          const itemResult = await client.query<{ id: string }>(
            `INSERT INTO meal_draft_items
              (draft_id, position, interpreted_name, display_name, ambiguity, quantity, unit, nutrition_lookup_status,
               manual_calories_kcal, manual_protein_g, manual_carbohydrate_g, manual_fat_g)
             VALUES ($1,$2,$3,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
            [draftId, index, item.name, ambiguity, quantity, unit, status, nutrients?.caloriesKcal ?? null,
              nutrients?.proteinG ?? null, nutrients?.carbohydrateG ?? null, nutrients?.fatG ?? null],
          );
          const itemId = itemResult.rows[0]!.id;
          let selectedId: string | null = null;
          for (const candidate of candidates) {
            const saved = await storeCandidate(client, itemId, candidate);
            if (candidate === preferred?.candidate) selectedId = saved.id;
          }
          if (selectedId) await client.query(
            `UPDATE meal_draft_items SET selected_candidate_id=$1 WHERE id=$2
               AND EXISTS (SELECT 1 FROM meal_drafts d WHERE d.id=draft_id AND d.user_id=$3)`,
            [selectedId, itemId, userId],
          );
        }
        await client.query(
          `UPDATE meal_drafts SET status='review', meal_type=$2, llm_model=$3, prompt_version=$4, updated_at=now()
            WHERE id=$1 AND user_id=$5`,
          [draftId, extracted.mealType, this.env.OPENAI_MODEL ?? DEFAULT_OPENAI_MODEL, MEAL_PROMPT_VERSION, userId],
        );
      });
    } catch (error) {
      await withUserDatabase(this.env, userId, async (client) => {
        await client.query("UPDATE meal_drafts SET status='failed', error_code=$2, updated_at=now() WHERE id=$1 AND user_id=$3", [draftId, error instanceof AppError ? error.code : "INTERPRETATION_FAILED", userId]);
      });
      throw error;
    }
    return this.getDraft(userId, draftId, { retryMissingWeights: false });
  }

  async getDraft(userId: string, draftId: string, { retryMissingWeights = true } = {}): Promise<MealDraft> {
    const draft = await withUserDatabase(this.env, userId, async (client) => {
      const draftResult = await client.query<DraftRow>("SELECT id,status,input_text,meal_type,eaten_at,version FROM meal_drafts WHERE id=$1 AND user_id=$2", [draftId, userId]);
      const draft = draftResult.rows[0];
      if (!draft) throw new AppError(404, "DRAFT_NOT_FOUND", "Rascunho não encontrado.");
      const itemsResult = await client.query<ItemRow>(
        `SELECT i.* FROM meal_draft_items i JOIN meal_drafts d ON d.id=i.draft_id
          WHERE i.draft_id=$1 AND d.user_id=$2 ORDER BY i.position`, [draftId, userId],
      );
      const candidatesResult = await client.query<CandidateRow>(
        `SELECT c.* FROM meal_draft_candidates c JOIN meal_draft_items i ON i.id=c.draft_item_id
           JOIN meal_drafts d ON d.id=i.draft_id WHERE i.draft_id=$1 AND d.user_id=$2
           AND (c.id=i.selected_candidate_id OR (
             c.retrieved_at=(SELECT max(latest.retrieved_at) FROM meal_draft_candidates latest WHERE latest.draft_item_id=i.id)
             AND (i.nutrition_lookup_status IS DISTINCT FROM 'no_match' OR c.retrieved_at >= i.updated_at)))
          ORDER BY (c.calories_kcal_per_100 IS NOT NULL AND c.protein_g_per_100 IS NOT NULL
            AND c.carbohydrate_g_per_100 IS NOT NULL AND c.fat_g_per_100 IS NOT NULL) DESC, c.confidence DESC NULLS LAST`, [draftId, userId],
      );
      const candidates = candidatesResult.rows.map(displayCandidate);
      const items: DraftItem[] = itemsResult.rows.map((row) => ({
        id: row.id, position: row.position, interpretedName: row.interpreted_name, displayName: row.display_name,
        quantity: Number(row.quantity), unit: row.unit, selectedCandidateId: row.selected_candidate_id,
        nutrients: manualNutrients(row), candidates: candidates.filter((candidate) => candidatesResult.rows.find((c) => c.id === candidate.id)?.draft_item_id === row.id),
        ambiguity: row.ambiguity, nutritionLookupStatus: row.nutrition_lookup_status,
      }));
      return { id: draft.id, status: draft.status, inputText: draft.input_text, mealType: draft.meal_type, eatenAt: draft.eaten_at.toISOString(), version: draft.version, items };
    });
    if (retryMissingWeights && draft.status === "review") {
      const missingWeights = new Map<string, DraftCandidate[]>();
      for (const item of draft.items.filter((entry) => isCountUnit(entry.unit))) {
        for (const candidate of item.candidates) {
          if (candidate.source !== "open_food_facts" || !candidate.sourceRef || !candidate.nutrientsPer100 ||
              documentedPortionMeasure(candidate, item.unit) != null) continue;
          const matches = missingWeights.get(candidate.sourceRef) ?? [];
          matches.push(candidate);
          missingWeights.set(candidate.sourceRef, matches);
        }
      }
      const limiter = this.env.MEAL_DRAFT_LIMIT;
      if (!missingWeights.size || !limiter) return draft;
      // An optional source refresh must never prevent reading a saved draft.
      const allowance = await limiter.limit({ key: `nutriflow-portion-refresh:${userId}` }).catch(() => null);
      if (!allowance?.success) return draft;
      const off = new OpenFoodFactsClient(this.env.OFF_USER_AGENT);
      await Promise.all([...missingWeights.entries()].slice(0, 5).map(async ([code, candidates]) => {
        const weights = await off.lookupPortionWeights(code, candidates[0]!.productName);
        if (!weights) return;
        for (const candidate of candidates) {
          candidate.unitWeightGrams ??= weights.unitWeightGrams;
          candidate.servingWeightGrams ??= weights.servingWeightGrams;
          candidate.sliceWeightGrams ??= weights.sliceWeightGrams;
          candidate.servingVolumeMl ??= weights.servingVolumeMl;
          candidate.unitVolumeMl ??= weights.unitVolumeMl;
        }
      }));
    }
    return draft;
  }

  async searchDraftNutrition(userId: string, draftId: string, itemId: string, input: SearchDraftNutritionInput): Promise<{ item: DraftItem; version: number }> {
    const original = await withUserDatabase(this.env, userId, async (client) => {
      const result = await client.query<Pick<DraftRow, "version" | "status"> & Pick<ItemRow, "quantity" | "unit">>(
        `SELECT d.version,d.status,i.quantity,i.unit FROM meal_draft_items i JOIN meal_drafts d ON d.id=i.draft_id
          WHERE i.id=$1 AND d.id=$2 AND d.user_id=$3`, [itemId, draftId, userId]);
      const row = result.rows[0];
      if (!row) throw new AppError(404, "DRAFT_NOT_FOUND", "Item do rascunho não encontrado.");
      if (row.version !== input.version || row.status !== "review") throw new AppError(409, "VERSION_CONFLICT", "Atualiza a revisão e tenta novamente.");
      return row;
    });

    const { candidates, quantity, unit, status, note } = await this.nutrition.lookup({
      name: input.displayName, searchTerm: input.displayName, quantity: input.quantity ?? Number(original.quantity), unit: input.unit ?? original.unit, ambiguity: null,
    });
    if (status === "unavailable") throw new AppError(503, "NUTRITION_UNAVAILABLE", "O fornecedor nutricional está indisponível. Tenta novamente dentro de instantes.");
    return withUserDatabase(this.env, userId, async (client) => {
      const updated = await client.query<{ version: number }>(
        `UPDATE meal_drafts SET version=version+1,updated_at=now()
          WHERE id=$1 AND user_id=$2 AND version=$3 AND status='review' RETURNING version`, [draftId, userId, input.version]);
      if (!updated.rowCount) throw new AppError(409, "VERSION_CONFLICT", "Atualiza a revisão e tenta novamente.");
      const result = await client.query<ItemRow>(
        `UPDATE meal_draft_items SET display_name=$3,quantity=$4,unit=$5,ambiguity=$6,nutrition_lookup_status=$7,
          selected_candidate_id=NULL,manual_calories_kcal=NULL,manual_protein_g=NULL,manual_carbohydrate_g=NULL,manual_fat_g=NULL,updated_at=now()
          WHERE id=$1 AND draft_id=$2 AND EXISTS(SELECT 1 FROM meal_drafts d WHERE d.id=draft_id AND d.user_id=$8) RETURNING *`,
        [itemId, draftId, input.displayName, quantity, unit, note, status, userId]);
      const row = result.rows[0];
      if (!row) throw new AppError(404, "DRAFT_NOT_FOUND", "Item do rascunho não encontrado.");
      const refreshed: DraftCandidate[] = [];
      for (const candidate of candidates) refreshed.push(await storeCandidate(client, itemId, candidate, true));
      return { version: updated.rows[0]!.version, item: {
        id: row.id, position: row.position, interpretedName: row.interpreted_name, displayName: row.display_name,
        quantity: Number(row.quantity), unit: row.unit, ambiguity: row.ambiguity, nutritionLookupStatus: status,
        selectedCandidateId: null, nutrients: null, candidates: refreshed,
      } };
    });
  }

  async patchDraft(userId: string, draftId: string, input: PatchDraftInput): Promise<MealDraft> {
    await withUserDatabase(this.env, userId, async (client) => {
      const updated = await client.query(
        `UPDATE meal_drafts SET meal_type=$3,eaten_at=$4,version=version+1,updated_at=now()
          WHERE id=$1 AND user_id=$2 AND version=$5 AND status='review' RETURNING id`,
        [draftId, userId, input.mealType, input.eatenAt, input.version],
      );
      if (!updated.rowCount) throw new AppError(409, "VERSION_CONFLICT", "Este rascunho foi alterado noutro separador. Atualiza a página.");
      for (const item of input.items) {
        let nutrients: NutrientValues | null = item.nutrients;
        let amount = { quantity: item.quantity, unit: item.unit };
        if (item.selectedCandidateId) {
          const candidate = await client.query<CandidateRow>(
            `SELECT c.* FROM meal_draft_candidates c JOIN meal_draft_items i ON i.id=c.draft_item_id
              JOIN meal_drafts d ON d.id=i.draft_id WHERE c.id=$1 AND i.id=$2 AND d.id=$3 AND d.user_id=$4`,
            [item.selectedCandidateId, item.id, draftId, userId],
          );
          const row = candidate.rows[0];
          if (row) amount = nutritionAmount(item.quantity, item.unit, row.serving_basis, row.source_snapshot);
          nutrients = row ? scaleNutrients(candidateNutrients(row), row.serving_basis, amount.quantity, amount.unit) : null;
        } else if (!includesNutrition(item.nutrients)) {
          nutrients = null;
        }
        if (!nutrients) throw new AppError(422, "INCOMPLETE_NUTRITION", "Seleciona uma fonte compatível ou indica valores nutricionais válidos para todos os itens.");
        const result = await client.query(
          `UPDATE meal_draft_items SET display_name=$3,quantity=$4,unit=$5,selected_candidate_id=$6,
             manual_calories_kcal=$7,manual_protein_g=$8,manual_carbohydrate_g=$9,manual_fat_g=$10,updated_at=now()
           WHERE id=$1 AND draft_id=$2
             AND EXISTS (SELECT 1 FROM meal_drafts d WHERE d.id=draft_id AND d.user_id=$11)`,
          [item.id, draftId, item.displayName, amount.quantity, amount.unit, item.selectedCandidateId,
            nutrients.caloriesKcal, nutrients.proteinG, nutrients.carbohydrateG, nutrients.fatG, userId],
        );
        if (!result.rowCount) throw new AppError(400, "INVALID_DRAFT_ITEM", "Um item já não pertence a este rascunho.");
      }
    });
    return this.getDraft(userId, draftId, { retryMissingWeights: false });
  }

  async confirm(userId: string, draftId: string, input: ConfirmDraftInput): Promise<{ mealId: string }> {
    return withUserDatabase(this.env, userId, async (client) => {
      const existing = await client.query<{ resource_id: string | null }>(
        "SELECT resource_id FROM idempotency_keys WHERE user_id=$1 AND operation='confirm_draft' AND key=$2 FOR UPDATE", [userId, input.idempotencyKey],
      );
      if (existing.rows[0]?.resource_id) return { mealId: existing.rows[0].resource_id };
      if (!existing.rows[0]) await client.query(
        `INSERT INTO idempotency_keys (user_id,operation,key,request_hash) VALUES ($1,'confirm_draft',$2,$3)`,
        [userId, input.idempotencyKey, createHash("sha256").update(JSON.stringify(input)).digest()],
      );
      const draft = await client.query<DraftRow>(
        "SELECT id,status,input_text,meal_type,eaten_at,version FROM meal_drafts WHERE id=$1 AND user_id=$2 FOR UPDATE", [draftId, userId],
      );
      const row = draft.rows[0];
      if (!row) throw new AppError(404, "DRAFT_NOT_FOUND", "Rascunho não encontrado.");
      if (row.status === "confirmed") {
        const meal = await client.query<{ id: string }>("SELECT id FROM meals WHERE source_draft_id=$1 AND user_id=$2", [draftId, userId]);
        if (meal.rows[0]) return { mealId: meal.rows[0].id };
      }
      if (row.status !== "review" || row.version !== input.version) throw new AppError(409, "VERSION_CONFLICT", "O rascunho mudou antes da confirmação. Revê novamente.");
      const items = await client.query<ItemRow & CandidateRow>(
        `SELECT i.*, c.source, c.source_ref, c.source_url, c.product_name, c.brand, c.serving_basis,
                c.calories_kcal_per_100,c.protein_g_per_100,c.carbohydrate_g_per_100,c.fat_g_per_100,c.confidence,
                c.id AS candidate_id,c.draft_item_id,c.retrieved_at,c.source_snapshot
           FROM meal_draft_items i JOIN meal_drafts d ON d.id=i.draft_id
           LEFT JOIN meal_draft_candidates c ON c.id=i.selected_candidate_id
          WHERE i.draft_id=$1 AND d.user_id=$2 ORDER BY i.position`, [draftId, userId],
      );
      const finalItems = items.rows.map((item) => {
        const amount = nutritionAmount(Number(item.quantity), item.unit, item.serving_basis, item.source_snapshot);
        return { item, amount, nutrients: item.selected_candidate_id
          ? scaleNutrients(candidateNutrients(item), item.serving_basis, amount.quantity, amount.unit)
          : manualNutrients(item) };
      });
      if (!finalItems.length || finalItems.some(({ item, nutrients }) => !nutrients || (!item.selected_candidate_id && !includesNutrition(nutrients)))) {
        throw new AppError(422, "INCOMPLETE_NUTRITION", "Preenche os nutrientes de todos os itens antes de confirmar.");
      }
      const meal = await client.query<{ id: string }>(
        `INSERT INTO meals (user_id,source_draft_id,name,meal_type,eaten_at) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [userId, draftId, input.name, row.meal_type, row.eaten_at],
      );
      const mealId = meal.rows[0]!.id;
      for (const { item, amount, nutrients: confirmed } of finalItems) {
        const nutrients = confirmed!;
        const source = item.selected_candidate_id ? item.source : "manual";
        await client.query(
          `INSERT INTO meal_items
            (meal_id,position,name,quantity,unit,source,source_ref,source_url,source_retrieved_at,
             calories_kcal,protein_g,carbohydrate_g,fat_g,calories_kcal_per_100,protein_g_per_100,carbohydrate_g_per_100,fat_g_per_100,source_snapshot)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
          [mealId, item.position, item.display_name, amount.quantity, amount.unit, source,
            item.source_ref ?? null, item.source_url ?? null, item.retrieved_at, nutrients.caloriesKcal, nutrients.proteinG,
            nutrients.carbohydrateG, nutrients.fatG, item.calories_kcal_per_100 ?? null,
            item.protein_g_per_100 ?? null, item.carbohydrate_g_per_100 ?? null, item.fat_g_per_100 ?? null, JSON.stringify(item.source_snapshot ?? {})],
        );
      }
      await client.query("UPDATE meal_drafts SET status='confirmed',updated_at=now() WHERE id=$1 AND user_id=$2", [draftId, userId]);
      await client.query(
        `UPDATE idempotency_keys SET resource_id=$3::uuid,response_status=201,response_body=jsonb_build_object('mealId',($3::uuid)::text)
          WHERE user_id=$1 AND operation='confirm_draft' AND key=$2`, [userId, input.idempotencyKey, mealId],
      );
      return { mealId };
    });
  }

  async listMeals(userId: string): Promise<MealSummary[]> {
    return withUserDatabase(this.env, userId, async (client) => {
      const result = await client.query<{
        id: string; name: string; meal_type: MealSummary["mealType"]; eaten_at: Date; version: number;
        calories_kcal: string; protein_g: string; carbohydrate_g: string; fat_g: string;
      }>(`SELECT m.id,m.name,m.meal_type,m.eaten_at,m.version,mt.calories_kcal,mt.protein_g,mt.carbohydrate_g,mt.fat_g
            FROM meals m JOIN meal_totals mt ON mt.meal_id=m.id WHERE m.user_id=$1 ORDER BY m.eaten_at DESC LIMIT 100`, [userId]);
      return result.rows.map((row) => ({ id: row.id, name: row.name, mealType: row.meal_type, eatenAt: row.eaten_at.toISOString(), version: row.version,
        totals: { caloriesKcal: Number(row.calories_kcal), proteinG: Number(row.protein_g), carbohydrateG: Number(row.carbohydrate_g), fatG: Number(row.fat_g) } }));
    });
  }

  async getMeal(userId: string, mealId: string): Promise<MealDetail> {
    return withUserDatabase(this.env, userId, async (client) => {
      const meal = await client.query<{ id: string; name: string; meal_type: MealDetail["mealType"]; eaten_at: Date; version: number }>(
        "SELECT id,name,meal_type,eaten_at,version FROM meals WHERE id=$1 AND user_id=$2", [mealId, userId]);
      const row = meal.rows[0];
      if (!row) throw new AppError(404, "MEAL_NOT_FOUND", "Refeição não encontrada.");
      const items = await client.query<{
        id: string; name: string; quantity: string; unit: string; source: DraftCandidate["source"];
        source_ref: string | null; source_url: string | null; calories_kcal: string; protein_g: string; carbohydrate_g: string; fat_g: string;
      }>(`SELECT i.* FROM meal_items i JOIN meals m ON m.id=i.meal_id
           WHERE i.meal_id=$1 AND m.user_id=$2 ORDER BY i.position`, [mealId, userId]);
      const mapped = items.rows.map((item) => ({ id: item.id, name: item.name, quantity: Number(item.quantity), unit: item.unit, source: item.source,
        sourceRef: item.source_ref, sourceUrl: item.source_url, nutrients: { caloriesKcal: Number(item.calories_kcal), proteinG: Number(item.protein_g), carbohydrateG: Number(item.carbohydrate_g), fatG: Number(item.fat_g) } }));
      const totals = mapped.reduce((sum, item) => ({ caloriesKcal: sum.caloriesKcal + item.nutrients.caloriesKcal, proteinG: sum.proteinG + item.nutrients.proteinG,
        carbohydrateG: sum.carbohydrateG + item.nutrients.carbohydrateG, fatG: sum.fatG + item.nutrients.fatG }), { caloriesKcal: 0, proteinG: 0, carbohydrateG: 0, fatG: 0 });
      return { id: row.id, name: row.name, mealType: row.meal_type, eatenAt: row.eaten_at.toISOString(), version: row.version, totals, items: mapped };
    });
  }

  async updateMeal(userId: string, mealId: string, input: UpdateMealInput): Promise<MealDetail> {
    await withUserDatabase(this.env, userId, async (client) => {
      const updated = await client.query(
        `UPDATE meals SET name=$3,meal_type=$4,eaten_at=$5,version=version+1,updated_at=now()
          WHERE id=$1 AND user_id=$2 AND version=$6 RETURNING id`, [mealId, userId, input.name, input.mealType, input.eatenAt, input.version],
      );
      if (!updated.rowCount) throw new AppError(409, "VERSION_CONFLICT", "A refeição foi alterada noutro separador. Atualiza a página.");
      const previous = await client.query<{
        id: string; source: DraftCandidate["source"]; source_ref: string | null; source_url: string | null;
        source_retrieved_at: Date | null; source_snapshot: Record<string, unknown>;
        calories_kcal_per_100: string | null; protein_g_per_100: string | null; carbohydrate_g_per_100: string | null; fat_g_per_100: string | null;
      }>(`SELECT i.* FROM meal_items i JOIN meals m ON m.id=i.meal_id WHERE i.meal_id=$1 AND m.user_id=$2`, [mealId, userId]);
      const byId = new Map(previous.rows.map((row) => [row.id, row]));
      await client.query(
        "DELETE FROM meal_items i USING meals m WHERE i.meal_id=m.id AND i.meal_id=$1 AND m.user_id=$2",
        [mealId, userId],
      );
      for (let index = 0; index < input.items.length; index += 1) {
        const item = input.items[index]!;
        const original = item.id ? byId.get(item.id) : undefined;
        if (item.source !== "manual" && (!original || item.source !== original.source || item.sourceRef !== original.source_ref || item.sourceUrl !== original.source_url)) {
          throw new AppError(422, "INVALID_NUTRITION_SOURCE", "A origem deste item não corresponde à refeição guardada.");
        }
        const snapshot = item.source === "manual" ? undefined : original;
        await client.query(
          `INSERT INTO meal_items
             (id,meal_id,position,name,quantity,unit,source,source_ref,source_url,source_retrieved_at,calories_kcal,protein_g,carbohydrate_g,fat_g,
              calories_kcal_per_100,protein_g_per_100,carbohydrate_g_per_100,fat_g_per_100,source_snapshot)
           VALUES (COALESCE($1::uuid,gen_random_uuid()),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
          [original?.id ?? null, mealId, index, item.name, item.quantity, item.unit, item.source,
            snapshot?.source_ref ?? null, snapshot?.source_url ?? null, snapshot?.source_retrieved_at ?? null,
            item.nutrients.caloriesKcal, item.nutrients.proteinG, item.nutrients.carbohydrateG, item.nutrients.fatG,
            snapshot?.calories_kcal_per_100 ?? null, snapshot?.protein_g_per_100 ?? null, snapshot?.carbohydrate_g_per_100 ?? null,
            snapshot?.fat_g_per_100 ?? null, JSON.stringify(snapshot?.source_snapshot ?? {})],
        );
      }
    });
    return this.getMeal(userId, mealId);
  }
}

