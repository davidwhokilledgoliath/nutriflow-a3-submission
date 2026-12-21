import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readFile } from "node:fs/promises";
import { withUserDatabase, type DatabaseQueries } from "../src/shared/database";

export const teacherA = "00000000-0000-4000-8000-000000000001";
export const teacherB = "00000000-0000-4000-8000-000000000002";

export async function educationDatabase(dataDir?: string) {
  // Supabase's auth schema/roles are platform prerequisites, stubbed structurally.
  // Actual migration files below are executed unchanged, in isolation.
  const db = new PGlite({ ...(dataDir ? { dataDir } : {}), extensions: { pgcrypto, btree_gist } });
  if ((await db.query<{ present: string | null }>("SELECT to_regclass('public.educational_recipes')::text AS present")).rows[0]!.present) return db;
  await db.exec("CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY); CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;");
  for (const name of ["0001_supabase_initial", "0002_worker_access", "0003_nutrition_sources", "0004_portfir_source", "0005_refresh_draft_candidates", "0006_educational_recipes", "0007_educational_partner_grants"]) {
    await db.exec(await readFile(new URL(`../../../data/migrations/${name}.sql`, import.meta.url), "utf8"));
  }
  await db.query("INSERT INTO auth.users VALUES($1),($2)", [teacherA, teacherB]);
  return db;
}

export function isolatedUserDatabase(db: PGlite): typeof withUserDatabase {
  // PGlite has one connection. Serialize transaction boundaries, not providers.
  let queue: Promise<unknown> = Promise.resolve();
  return async (_env, userId, run) => {
    const result = queue.then(async () => {
      await db.exec("BEGIN; SET LOCAL ROLE nutriflow_app");
      try {
        await db.query("SELECT set_config('nutriflow.user_id',$1,true)", [userId]);
        const client = { query: (sql: string, values?: unknown[]) => db.query(sql, values) } as unknown as DatabaseQueries;
        const value = await run(client);
        await db.exec("COMMIT"); return value;
      } catch (e) { await db.exec("ROLLBACK"); throw e; }
    });
    queue = result.catch(() => undefined);
    return result;
  };
}
