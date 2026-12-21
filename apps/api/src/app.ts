import {
  confirmDraftInputSchema, createDraftInputSchema, goalInputSchema, patchDraftInputSchema,
  searchDraftNutritionInputSchema, updateMealInputSchema,
} from "@nutriflow/contracts";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { z, ZodError } from "zod";
import { requireAuth } from "./shared/auth";
import { AppError } from "./shared/errors";
import { PostgresGoalsRepository, type GoalsRepository } from "./modules/goals/repository";
import { MealService } from "./modules/meals/service";
import type { AppEnv, Env } from "./types";
import { educationAnalyseInputSchema, educationReviewInputSchema, educationConfirmInputSchema, educationOpenInputSchema } from "@nutriflow/contracts/education";
import { EducationService } from "./modules/education/service";

type RepositoryFactory = (env: Env) => GoalsRepository;

export function createApp(repositoryFactory: RepositoryFactory = (env) => new PostgresGoalsRepository(env), educationFactory = (env: Env) => new EducationService(env)) {
  const app = new Hono<AppEnv>();

  app.use("*", secureHeaders());
  app.use("/api/*", async (c, next) => {
    const middleware = cors({
      origin: c.env.APP_ORIGIN,
      allowHeaders: ["Authorization", "Content-Type"],
      allowMethods: ["GET", "PUT", "POST", "PATCH", "OPTIONS"],
      maxAge: 600,
    });
    return middleware(c, next);
  });
  app.use("/api/*", async (c, next) => {
    const requestId = c.req.header("cf-ray") ?? crypto.randomUUID();
    c.set("requestId", requestId);
    c.header("X-Request-Id", requestId);
    await next();
  });
  app.use("/api/*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    return next();
  });
  app.use("/api/v1/*", bodyLimit({
    maxSize: 64 * 1024,
    onError: () => { throw new AppError(413, "PAYLOAD_TOO_LARGE", "O pedido excede o tamanho máximo."); },
  }));

  app.get("/api/v1/health/live", (c) => c.json({ status: "ok" }));

  app.get("/api/integration/v1/analyses/:id", async c => {
    if (c.env.EDUCATION_ISKRA_MODE !== "real" || !c.env.ISKRA_INBOUND_KEY || c.env.ISKRA_INBOUND_KEY.length < 32) throw new AppError(404, "NOT_FOUND", "Recurso indisponível.");
    const supplied = c.req.header("Authorization") ?? "";
    const digest = async (value: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
    const [actual, expected] = await Promise.all([digest(supplied), digest(`Bearer ${c.env.ISKRA_INBOUND_KEY}`)]);
    let difference = 0;
    for (let i = 0; i < actual.length; i++) difference |= actual[i]! ^ expected[i]!;
    if (difference) throw new AppError(401, "UNAUTHORIZED", "Acesso não autorizado.");
    const grant = z.string().min(24).max(128).parse(c.req.header("X-Activity-Grant"));
    return c.json(await educationFactory(c.env).partnerSnapshot(z.uuid().parse(c.req.param("id")), grant));
  });

  app.use("/api/v1/*", requireAuth);

  app.use("/api/v1/education/*", bodyLimit({ maxSize: 16 * 1024, onError: () => { throw new AppError(413, "PAYLOAD_TOO_LARGE", "O pedido excede o tamanho máximo."); } }));
  app.use("/api/v1/education/*", async (c, next) => {
    if (!["simulated", "real"].includes(c.env.EDUCATION_ISKRA_MODE ?? "")) throw new AppError(404, "NOT_FOUND", "Recurso indisponível.");
    await next();
  });
  app.get("/api/v1/education/recipe", async c => c.json({ recipe: await educationFactory(c.env).current(c.get("userId")) }));
  app.post("/api/v1/education/recipe", async c => {
    const input = c.env.EDUCATION_ISKRA_MODE === "real" ? educationOpenInputSchema.parse(await c.req.json()) : undefined;
    if (input) {
      if (!c.env.MEAL_DRAFT_LIMIT) throw new AppError(503, "PARTNER_UNAVAILABLE", "Ligação temporariamente indisponível.");
      if (!(await c.env.MEAL_DRAFT_LIMIT.limit({ key: `nutriflow-draft:${c.get("userId")}` })).success) throw new AppError(429, "DRAFT_RATE_LIMIT", "Aguarda antes de voltar a tentar.");
    }
    return c.json({ recipe: await educationFactory(c.env).open(c.get("userId"), input) }, 201);
  });
  app.post("/api/v1/education/recipes/:id/analyse", async c => {
    const input = educationAnalyseInputSchema.parse(await c.req.json());
    const id = z.uuid().parse(c.req.param("id"));
    if (!c.env.MEAL_DRAFT_LIMIT) throw new AppError(503, "AI_UNAVAILABLE", "A interpretação está temporariamente indisponível.");
    const limit = await c.env.MEAL_DRAFT_LIMIT.limit({ key: `nutriflow-draft:${c.get("userId")}` });
    if (!limit.success) { c.header("Retry-After", "60"); throw new AppError(429, "DRAFT_RATE_LIMIT", "Aguarda um minuto antes de voltar a analisar."); }
    return c.json({ recipe: await educationFactory(c.env).analyse(c.get("userId"), id, input) });
  });
  app.patch("/api/v1/education/recipes/:id", async c => {
    const input = educationReviewInputSchema.parse(await c.req.json());
    return c.json({ recipe: await educationFactory(c.env).review(c.get("userId"), z.uuid().parse(c.req.param("id")), input) });
  });
  app.post("/api/v1/education/recipes/:id/confirm", async c => {
    const input = educationConfirmInputSchema.parse(await c.req.json());
    return c.json({ recipe: await educationFactory(c.env).confirm(c.get("userId"), z.uuid().parse(c.req.param("id")), input.version) });
  });
  app.post("/api/v1/education/recipes/:id/feedback", async c => c.json({ recipe: await educationFactory(c.env).feedback(c.get("userId"), z.uuid().parse(c.req.param("id"))) }));

  app.get("/api/v1/auth/me", (c) => c.json({ userId: c.get("userId") }));

  app.get("/api/v1/goals/current", async (c) => {
    const goal = await repositoryFactory(c.env).getCurrent(c.get("userId"));
    return c.json({ goal });
  });

  app.put("/api/v1/goals/current", async (c) => {
    const parsed = goalInputSchema.safeParse(await c.req.json());
    if (!parsed.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Revê os campos assinalados.", parsed.error.flatten().fieldErrors);
    }
    const goal = await repositoryFactory(c.env).save(c.get("userId"), parsed.data);
    return c.json({ goal });
  });

  app.get("/api/v1/dashboard", async (c) => {
    const date = c.req.query("date");
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new AppError(400, "INVALID_DATE", "A data deve usar o formato AAAA-MM-DD.");
    }
    const dashboard = await repositoryFactory(c.env).dashboard(c.get("userId"), date);
    return c.json(dashboard);
  });

  app.post("/api/v1/meal-drafts", async (c) => {
    const input = createDraftInputSchema.safeParse(await c.req.json());
    if (!input.success) throw new AppError(400, "VALIDATION_ERROR", "Descreve uma refeição válida.", input.error.flatten().fieldErrors);
    if (c.env.OPENAI_API_KEY && !c.env.MEAL_DRAFT_LIMIT) {
      throw new AppError(503, "AI_UNAVAILABLE", "A interpretação está temporariamente indisponível.");
    }
    const result = await c.env.MEAL_DRAFT_LIMIT?.limit({ key: `nutriflow-draft:${c.get("userId")}` });
    if (result && !result.success) {
      c.header("Retry-After", "60");
      throw new AppError(429, "DRAFT_RATE_LIMIT", "Aguarda um minuto antes de interpretar outra refeição.");
    }
    const draft = await new MealService(c.env).createDraft(c.get("userId"), input.data);
    return c.json({ draft }, 201);
  });

  app.get("/api/v1/meal-drafts/:id", async (c) => {
    const draft = await new MealService(c.env).getDraft(c.get("userId"), c.req.param("id"));
    return c.json({ draft });
  });

  app.patch("/api/v1/meal-drafts/:id", async (c) => {
    const input = patchDraftInputSchema.safeParse(await c.req.json());
    if (!input.success) throw new AppError(400, "VALIDATION_ERROR", "Revê os itens da refeição.", input.error.flatten().fieldErrors);
    const draft = await new MealService(c.env).patchDraft(c.get("userId"), c.req.param("id"), input.data);
    return c.json({ draft });
  });

  app.post("/api/v1/meal-drafts/:id/items/:itemId/nutrition-search", async (c) => {
    const input = searchDraftNutritionInputSchema.parse(await c.req.json());
    const draftId = z.uuid().parse(c.req.param("id"));
    const itemId = z.uuid().parse(c.req.param("itemId"));
    const userId = c.get("userId");
    const limiter = c.env.MEAL_DRAFT_LIMIT;
    if (!limiter) throw new AppError(503, "NUTRITION_UNAVAILABLE", "A pesquisa nutricional está temporariamente indisponível.");
    const limit = await limiter.limit({ key: `nutriflow-nutrition-review:${userId}` });
    if (!limit.success) {
      c.header("Retry-After", "60");
      throw new AppError(429, "NUTRITION_RATE_LIMIT", "Aguarda um minuto antes de voltar a pesquisar.");
    }
    return c.json(await new MealService(c.env).searchDraftNutrition(userId, draftId, itemId, input));
  });

  app.post("/api/v1/meal-drafts/:id/confirm", async (c) => {
    const input = confirmDraftInputSchema.safeParse(await c.req.json());
    if (!input.success) throw new AppError(400, "VALIDATION_ERROR", "Não foi possível confirmar a refeição.", input.error.flatten().fieldErrors);
    const result = await new MealService(c.env).confirm(c.get("userId"), c.req.param("id"), input.data);
    return c.json(result, 201);
  });

  app.get("/api/v1/meals", async (c) => {
    const meals = await new MealService(c.env).listMeals(c.get("userId"));
    return c.json({ meals });
  });

  app.get("/api/v1/meals/:id", async (c) => {
    const meal = await new MealService(c.env).getMeal(c.get("userId"), c.req.param("id"));
    return c.json({ meal });
  });

  app.put("/api/v1/meals/:id", async (c) => {
    const input = updateMealInputSchema.safeParse(await c.req.json());
    if (!input.success) throw new AppError(400, "VALIDATION_ERROR", "Revê os campos da refeição.", input.error.flatten().fieldErrors);
    const meal = await new MealService(c.env).updateMeal(c.get("userId"), c.req.param("id"), input.data);
    return c.json({ meal });
  });

  app.notFound((c) => {
    if (c.req.path.startsWith("/api/")) {
      return c.json({
        code: "NOT_FOUND",
        message: "Recurso não encontrado.",
        requestId: c.get("requestId") ?? crypto.randomUUID(),
      }, 404);
    }
    return c.env.ASSETS?.fetch(c.req.raw) ?? c.text("NutriFlow", 200);
  });

  app.onError((error, c) => {
    const requestId = c.get("requestId") ?? crypto.randomUUID();
    if (error instanceof AppError) {
      return c.json({
        code: error.code,
        message: error.message,
        ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
        requestId,
      }, error.status as 400 | 401 | 403 | 404 | 409 | 413 | 422 | 429 | 500 | 502 | 503);
    }
    if (error instanceof ZodError) {
      return c.json({ code: "VALIDATION_ERROR", message: "Pedido inválido.", requestId }, 400);
    }
    console.error(JSON.stringify({ level: "error", requestId, code: "UNHANDLED_ERROR" }));
    return c.json({ code: "INTERNAL_ERROR", message: "Ocorreu um erro inesperado.", requestId }, 500);
  });

  return app;
}

