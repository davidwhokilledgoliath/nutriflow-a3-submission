import { Client } from "pg";
import { AppError } from "./errors";
import type { Env } from "../types";

export type DatabaseQueries = Pick<Client, "query">;

export async function withUserDatabase<T>(
  env: Env, userId: string, run: (client: DatabaseQueries) => Promise<T>,
): Promise<T> {
  const connectionString = env.HYPERDRIVE?.connectionString ?? env.DATABASE_URL;
  if (!connectionString) {
    throw new AppError(503, "DATABASE_NOT_CONFIGURED", "A base de dados ainda não está configurada.");
  }

  const client = new Client({ connectionString, connectionTimeoutMillis: 5_000 });
  try {
    await client.connect();
    await client.query("BEGIN");
    try {
      await client.query("SELECT set_config('nutriflow.user_id', $1::text, true)", [userId]);
      const result = await run(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    }
  } finally {
    await client.end().catch(() => undefined);
  }
}

