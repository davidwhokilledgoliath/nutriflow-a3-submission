import { educationRecipeSchema, type EducationRecipe, type EducationActivity } from "@nutriflow/contracts/education";
import { AppError } from "../../shared/errors";
import { withUserDatabase } from "../../shared/database";
import type { Env } from "../../types";
import { educationGrantSchema, type EducationGrant } from "./partner";

export interface EducationRepository {
  current(userId: string): Promise<EducationRecipe | null>;
  get(userId: string, id: string): Promise<EducationRecipe>;
  create(userId: string, activity: EducationActivity, grant?: EducationGrant): Promise<EducationRecipe>;
  grant(userId: string, activityId: string): Promise<EducationGrant | undefined>;
  snapshot(analysisId: string, grantRef: string): Promise<{ state: EducationRecipe; grant: EducationGrant }>;
  save(userId: string, state: EducationRecipe, expectedVersion: number): Promise<EducationRecipe>;
}
type Run = typeof withUserDatabase;
export class PostgresEducationRepository implements EducationRepository {
  constructor(private readonly env: Env, private readonly run: Run = withUserDatabase) {}
  async current(userId: string) {
    return this.run(this.env, userId, async client => {
      const result = await client.query<{ state: unknown }>("SELECT state FROM educational_recipes WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 1", [userId]);
      return result.rows[0] ? educationRecipeSchema.parse(result.rows[0].state) : null;
    });
  }
  async get(userId: string, id: string) {
    return this.run(this.env, userId, async client => {
      const result = await client.query<{ state: unknown }>("SELECT state FROM educational_recipes WHERE id=$1 AND user_id=$2", [id, userId]);
      if (!result.rows[0]) throw new AppError(404, "EDUCATION_NOT_FOUND", "Atividade indisponível nesta conta.");
      return educationRecipeSchema.parse(result.rows[0].state);
    });
  }
  async create(userId: string, activity: EducationActivity, grant?: EducationGrant) {
    const state: EducationRecipe = {
      id: crypto.randomUUID(), version: 1, activity, inputText: activity.recipe?.ingredients.map(i => `${i.quantity} ${i.unit} ${i.name}`).join("\n") ?? "", servings: activity.servings ?? 2, extracted: null, items: [],
      processingSince: null, error: null, failedStage: null, confirmed: null, submissionKey: null, delivery: "not_confirmed", feedback: null,
    };
    return this.run(this.env, userId, async client => {
      await client.query("INSERT INTO educational_recipes(id,user_id,activity_ref,version,state) VALUES($1,$2,$3,1,$4) ON CONFLICT(activity_ref) DO NOTHING", [state.id, userId, activity.id, JSON.stringify(state)]);
      const result = await client.query<{ state: unknown }>("SELECT state FROM educational_recipes WHERE activity_ref=$1 AND user_id=$2", [activity.id, userId]);
      if (!result.rows[0]) throw new AppError(403, "EDUCATION_OWNER_CONFLICT", "Esta atividade não está disponível nesta conta.");
      const saved = educationRecipeSchema.parse(result.rows[0].state);
      if (saved.activity.teacherRef !== activity.teacherRef) throw new AppError(403, "EDUCATION_OWNER_CONFLICT", "A atividade pertence a outro professor.");
      if (grant) {
        await client.query("INSERT INTO educational_partner_grants(activity_ref,user_id,adult_ref,grant_ref,expires_at) VALUES($1,$2,$3,$4,$5) ON CONFLICT(activity_ref) DO UPDATE SET grant_ref=EXCLUDED.grant_ref,expires_at=EXCLUDED.expires_at WHERE educational_partner_grants.user_id=EXCLUDED.user_id AND educational_partner_grants.adult_ref=EXCLUDED.adult_ref", [activity.id, userId, grant.adultRef, grant.grantRef, grant.expiresAt]);
      }
      return saved;
    });
  }
  async grant(userId: string, activityId: string) {
    return this.run(this.env, userId, async client => {
      const result = await client.query<{ grantRef: string; adultRef: string; expiresAt: Date | string }>('SELECT grant_ref AS "grantRef",adult_ref AS "adultRef",expires_at AS "expiresAt" FROM educational_partner_grants WHERE activity_ref=$1 AND user_id=$2', [activityId, userId]);
      const row = result.rows[0];
      return row ? educationGrantSchema.parse({ ...row, expiresAt: new Date(row.expiresAt).toISOString() }) : undefined;
    });
  }
  async snapshot(analysisId: string, grantRef: string) {
    // Narrow SECURITY DEFINER lookup validates the grant; no general cross-owner query.
    return this.run(this.env, "00000000-0000-4000-8000-000000000000", async client => {
      const result = await client.query<{ state: unknown; grant_ref: string; adult_ref: string; expires_at: Date | string }>("SELECT * FROM educational_partner_snapshot($1,$2)", [analysisId, grantRef]);
      const row = result.rows[0];
      if (!row) throw new AppError(404, "EDUCATION_NOT_FOUND", "Análise indisponível.");
      return { state: educationRecipeSchema.parse(row.state), grant: educationGrantSchema.parse({ grantRef: row.grant_ref, adultRef: row.adult_ref, expiresAt: new Date(row.expires_at).toISOString() }) };
    });
  }
  async save(userId: string, state: EducationRecipe, expectedVersion: number) {
    const next = educationRecipeSchema.parse({ ...state, version: expectedVersion + 1 });
    return this.run(this.env, userId, async client => {
      const result = await client.query<{ state: unknown }>(
        "UPDATE educational_recipes SET state=$1,version=$2,updated_at=now() WHERE id=$3 AND user_id=$4 AND version=$5 RETURNING state",
        [JSON.stringify(next), next.version, next.id, userId, expectedVersion],
      );
      if (!result.rows[0]) throw new AppError(409, "EDUCATION_CONFLICT", "A atividade mudou. Recupera o estado guardado e tenta novamente.");
      return educationRecipeSchema.parse(result.rows[0].state);
    });
  }
}
