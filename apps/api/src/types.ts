export interface Env {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  DATABASE_URL?: string;
  HYPERDRIVE?: Hyperdrive;
  APP_ORIGIN: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  EDUCATION_ISKRA_MODE?: "simulated" | "real";
  ISKRA_API_ORIGIN?: string;
  ISKRA_API_BASE_PATH?: string;
  ISKRA_OUTBOUND_KEY?: string;
  ISKRA_INBOUND_KEY?: string;
  MEAL_DRAFT_LIMIT?: RateLimit;
  OFF_USER_AGENT?: string;
  ASSETS?: Fetcher;
}

export interface AppVariables {
  requestId: string;
  userId: string;
  accessToken: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: AppVariables;
};

