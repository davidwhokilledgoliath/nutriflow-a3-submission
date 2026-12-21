import { educationActivitySchema, type EducationActivity, type EducationAnalysis } from "@nutriflow/contracts/education";
import { z } from "zod";
import { AppError } from "../../shared/errors";
import type { Env } from "../../types";

export const educationGrantSchema = z.object({ grantRef: z.string().min(24).max(128), adultRef: z.string().min(1).max(100), expiresAt: z.iso.datetime() }).strict();
export type EducationGrant = z.infer<typeof educationGrantSchema>;

export interface EducationPartner {
  context(): Promise<EducationActivity>;
  redeem?(code: string, key: string): Promise<{ activity: EducationActivity; grant: EducationGrant }>;
  submit(activity: EducationActivity, analysis: EducationAnalysis, idempotencyKey: string, grant?: EducationGrant): Promise<void>;
  review(activity: EducationActivity, analysisId: string, grant?: EducationGrant): Promise<{ status: "pending_review" | "reviewed"; comment: string | null }>;
}

// Executable v0.4 contract; joint release confirmation is still required.
const wireActivitySchema = z.object({
  id: z.string().min(1).max(100), workshopRef: z.string().min(1).max(100), title: z.string().min(1).max(200),
  task: z.string().min(1).max(2000), servings: z.number().positive().max(100), version: z.number().int().positive(),
  recipe: educationActivitySchema.shape.recipe.unwrap(),
}).strict();
const reviewSchema = z.object({ activityId: z.string(), analysisId: z.string(), status: z.enum(["pending_review", "reviewed"]), comment: z.string().max(2000).nullable(), version: z.number().int().positive(), updatedAt: z.iso.datetime() }).strict()
  .refine(r => r.status === "pending_review" ? r.comment === null : Boolean(r.comment?.trim()));

export class HttpIskra implements EducationPartner {
  constructor(private readonly env: Env, private readonly transport: typeof fetch = (input, init) => fetch(input, init)) {}
  async context(): Promise<EducationActivity> { throw new AppError(400, "EDUCATION_CODE_REQUIRED", "Introduz um código de participação válido."); }
  private async request(path: string, method: string, body?: unknown, grant?: EducationGrant, key?: string) {
    const origin = this.env.ISKRA_API_ORIGIN;
    const basePath = this.env.ISKRA_API_BASE_PATH ?? "";
    if (basePath && (basePath !== basePath.trim() || !/^(\/[A-Za-z0-9_-]+)+$/.test(basePath))) throw new AppError(503, "PARTNER_CONFIGURATION", "A ligação educativa não está configurada.");
    if (!origin || new URL(origin).protocol !== "https:" || new URL(origin).origin !== origin || !this.env.ISKRA_OUTBOUND_KEY || this.env.ISKRA_OUTBOUND_KEY.length < 32) throw new AppError(503, "PARTNER_CONFIGURATION", "A ligação educativa não está configurada.");
    if (grant && Date.parse(grant.expiresAt) <= Date.now()) throw new AppError(403, "EDUCATION_GRANT_EXPIRED", "Renova o acesso com um novo código. A receita está guardada.");
    const response = await this.transport(`${origin}${basePath}/api/integration/v1${path}`, {
      method, redirect: "error", signal: AbortSignal.timeout(method === "POST" && path.endsWith("/analysis") ? 8000 : 5000),
      headers: { Authorization: `Bearer ${this.env.ISKRA_OUTBOUND_KEY}`, "Content-Type": "application/json", ...(grant ? { "X-Activity-Grant": grant.grantRef } : {}), ...(key ? { "Idempotency-Key": key } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw new AppError(403, "EDUCATION_ACCESS_EXPIRED", "O acesso ao Iskra expirou ou foi recusado. Pede um novo código e renova o acesso; o trabalho está guardado.");
      if (response.status === 409) throw new AppError(409, "EDUCATION_ACTIVITY_CHANGED", "A atividade ou associação no Iskra mudou. Confirma a versão com o professor; a análise guardada não foi substituída.");
      throw new AppError(response.status === 429 ? 429 : 502, "PARTNER_UNAVAILABLE", "O parceiro está temporariamente indisponível. Tenta novamente; os dados guardados foram preservados.");
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Partner response missing");
    const decoder = new TextDecoder();
    let text = "", size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 128000) { await reader.cancel(); throw new Error("Partner response too large"); }
        text += decoder.decode(value, { stream: true });
      }
    } finally { reader.releaseLock(); }
    return JSON.parse(text + decoder.decode()) as unknown;
  }
  async redeem(code: string, key: string) {
    const parsed = z.object({ ...educationGrantSchema.shape, activity: wireActivitySchema }).strict().parse(await this.request("/activity-grants/redeem", "POST", { code }, undefined, key));
    const grant = educationGrantSchema.parse({ grantRef: parsed.grantRef, adultRef: parsed.adultRef, expiresAt: parsed.expiresAt });
    if (Date.parse(grant.expiresAt) <= Date.now()) throw new Error("Expired partner grant");
    return { grant, activity: educationActivitySchema.parse({ ...parsed.activity, sourceVersion: parsed.activity.version, teacherRef: parsed.adultRef, partnerMode: "real" }) };
  }
  async submit(activity: EducationActivity, analysis: EducationAnalysis, key: string, grant?: EducationGrant) {
    if (!grant) throw new Error("Grant required");
    const review = reviewSchema.parse(await this.request(`/activities/${encodeURIComponent(activity.id)}/analysis`, "POST", { analysisId: analysis.id, analysisVersion: 1, activityVersion: activity.sourceVersion }, grant, key));
    if (review.activityId !== activity.id || review.analysisId !== analysis.id) throw new Error("Partner association mismatch");
  }
  async review(activity: EducationActivity, analysisId: string, grant?: EducationGrant) {
    if (!grant) throw new Error("Grant required");
    const review = reviewSchema.parse(await this.request(`/activities/${encodeURIComponent(activity.id)}/review`, "GET", undefined, grant));
    if (review.activityId !== activity.id || review.analysisId !== analysisId) throw new Error("Partner review mismatch");
    return { status: review.status, comment: review.comment };
  }
}
// Deliberate A3 seam. No actual Iskra requests or verification of teacher identity.
export class SimulatedIskra implements EducationPartner {
  async context() {
    return educationActivitySchema.parse({ id: "simulated-cooking-activity-1", title: "Cooking & Food Literacy", task: "Analisar uma receita coletiva e explicar a divisão em porções. Não inserir dados de alunos.", teacherRef: "simulated-teacher-1", partnerMode: "simulated" });
  }
  async submit(_activity: EducationActivity, _analysis: EducationAnalysis, _idempotencyKey: string) { /* simulated acknowledgement only */ }
  async review(_activity: EducationActivity, _analysisId: string) {
    return { status: "reviewed" as const, comment: "Comentário simulado do Iskra: explica como mediste os ingredientes e dividiste a receita." };
  }
}
