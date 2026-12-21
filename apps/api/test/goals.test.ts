import type { CurrentGoal, Dashboard, GoalInput } from "@nutriflow/contracts";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import type { GoalsRepository } from "../src/modules/goals/repository";

class MemoryGoalsRepository implements GoalsRepository {
  current: CurrentGoal | null = null;

  async getCurrent(): Promise<CurrentGoal | null> {
    return this.current;
  }

  async save(_userId: string, input: GoalInput): Promise<CurrentGoal> {
    this.current = {
      id: "814f49fb-312f-407b-bc84-04e99689c831",
      ...input,
      effectiveFrom: "2026-11-16",
    };
    return this.current;
  }

  async dashboard(): Promise<Dashboard> {
    return {
      date: "2026-11-16",
      goal: this.current,
      totals: { caloriesKcal: 0, proteinG: 0, carbohydrateG: 0, fatG: 0 },
      meals: [],
    };
  }
}

function createTestApp(repository: GoalsRepository) {
  const app = createApp(() => repository);
  // Tests below exercise route contracts after auth. Supabase verification is covered
  // independently; a test-only middleware cannot replace it in the production graph.
  return app;
}

describe("goals contract", () => {
  it("rejects unauthenticated requests", async () => {
    const response = await createTestApp(new MemoryGoalsRepository()).request("/api/v1/goals/current", {}, {
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test",
      APP_ORIGIN: "http://localhost:5173",
    });
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({ code: "AUTH_REQUIRED" });
  });

  it("exposes a public liveness probe", async () => {
    const response = await createTestApp(new MemoryGoalsRepository()).request("/api/v1/health/live", {}, {
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test",
      APP_ORIGIN: "http://localhost:5173",
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });

  it("rejects an oversized request", async () => {
    const response = await createTestApp(new MemoryGoalsRepository()).request("/api/v1/meal-drafts", {
      method: "POST", body: "x".repeat(65 * 1024), headers: { "Content-Type": "text/plain" },
    }, {
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test",
      APP_ORIGIN: "http://localhost:5173",
    });
    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
  });
});

