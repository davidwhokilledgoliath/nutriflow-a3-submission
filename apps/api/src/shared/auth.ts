import { createClient } from "@supabase/supabase-js";
import type { MiddlewareHandler } from "hono";
import { AppError } from "./errors";
import type { AppEnv } from "../types";

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const header = c.req.header("Authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;

  if (!token) {
    throw new AppError(401, "AUTH_REQUIRED", "Inicia sessão para continuar.");
  }

  const supabase = createClient(c.env.SUPABASE_URL, c.env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getClaims(token);
  const subject = data?.claims?.sub;

  if (error || typeof subject !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(subject)
    || data?.claims.role !== "authenticated") {
    throw new AppError(401, "INVALID_SESSION", "A sessão expirou. Inicia sessão novamente.");
  }

  c.set("userId", subject);
  c.set("accessToken", token);
  await next();
};

