import type { CurrentGoal, Dashboard, GoalInput } from "@nutriflow/contracts";
import type { Env } from "../../types";
import { withUserDatabase, type DatabaseQueries } from "../../shared/database";

export interface GoalsRepository {
  getCurrent(userId: string): Promise<CurrentGoal | null>;
  save(userId: string, input: GoalInput): Promise<CurrentGoal>;
  dashboard(userId: string, date?: string): Promise<Dashboard>;
}

type GoalRow = {
  id: string;
  display_name: string | null;
  focus: "wellness" | "fitness";
  timezone: string;
  calories_kcal: string | number;
  protein_g: string | number;
  carbohydrate_g: string | number;
  fat_g: string | number;
  effective_from: string | Date;
};

function mapGoal(row: GoalRow): CurrentGoal {
  return {
    id: row.id,
    ...(row.display_name ? { displayName: row.display_name } : {}),
    focus: row.focus,
    timezone: row.timezone,
    caloriesKcal: Number(row.calories_kcal),
    proteinG: Number(row.protein_g),
    carbohydrateG: Number(row.carbohydrate_g),
    fatG: Number(row.fat_g),
    effectiveFrom: new Date(row.effective_from).toISOString().slice(0, 10),
  };
}

export class PostgresGoalsRepository implements GoalsRepository {
  constructor(private readonly env: Env) {}

  async getCurrent(userId: string): Promise<CurrentGoal | null> {
    return withUserDatabase(this.env, userId, (client) => this.readCurrent(client, userId));
  }

  private async readCurrent(client: DatabaseQueries, userId: string): Promise<CurrentGoal | null> {
    const result = await client.query<GoalRow>(
      `SELECT g.id, p.display_name, p.focus, p.timezone, g.calories_kcal,
                g.protein_g, g.carbohydrate_g, g.fat_g, g.effective_from
           FROM nutrition_goals g
           JOIN user_profiles p ON p.user_id = g.user_id
          WHERE g.user_id = $1 AND g.effective_to IS NULL`,
      [userId],
    );
    return result.rows[0] ? mapGoal(result.rows[0]) : null;
  }

  async save(userId: string, input: GoalInput): Promise<CurrentGoal> {
    return withUserDatabase(this.env, userId, async (client) => {
      await client.query(
        `INSERT INTO user_profiles (user_id, display_name, focus, timezone, onboarding_completed_at, updated_at)
         VALUES ($1, $2, $3, $4, now(), now())
         ON CONFLICT (user_id) DO UPDATE SET
           display_name = EXCLUDED.display_name,
           focus = EXCLUDED.focus,
           timezone = EXCLUDED.timezone,
           onboarding_completed_at = COALESCE(user_profiles.onboarding_completed_at, now()),
           updated_at = now()`,
        [userId, input.displayName ?? null, input.focus, input.timezone],
      );

      const active = await client.query<{ id: string; effective_from: string }>(
        `SELECT id, effective_from::text FROM nutrition_goals
          WHERE user_id = $1 AND effective_to IS NULL FOR UPDATE`,
        [userId],
      );
      const todayResult = await client.query<{ today: string }>(
        `SELECT (now() AT TIME ZONE $1)::date::text AS today`,
        [input.timezone],
      );
      const today = todayResult.rows[0]?.today;
      if (!today) throw new Error("Unable to determine local date");

      let goalId: string;
      if (active.rows[0]?.effective_from === today) {
        goalId = active.rows[0].id;
        await client.query(
          `UPDATE nutrition_goals SET calories_kcal=$2, protein_g=$3, carbohydrate_g=$4, fat_g=$5
            WHERE id=$1 AND user_id=$6`,
          [goalId, input.caloriesKcal, input.proteinG, input.carbohydrateG, input.fatG, userId],
        );
      } else {
        await client.query(
          `UPDATE nutrition_goals SET effective_to = ($2::date - 1)
            WHERE user_id=$1 AND effective_to IS NULL`,
          [userId, today],
        );
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO nutrition_goals
             (user_id, calories_kcal, protein_g, carbohydrate_g, fat_g, effective_from)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [userId, input.caloriesKcal, input.proteinG, input.carbohydrateG, input.fatG, today],
        );
        goalId = inserted.rows[0]!.id;
      }

      return { id: goalId, ...input, effectiveFrom: today };
    });
  }

  async dashboard(userId: string, requestedDate?: string): Promise<Dashboard> {
    return withUserDatabase(this.env, userId, async (client) => {
      const profile = await client.query<{ timezone: string }>(
        "SELECT timezone FROM user_profiles WHERE user_id=$1",
        [userId],
      );
      const timezone = profile.rows[0]?.timezone ?? "Europe/Lisbon";
      const dateResult = await client.query<{ day: string }>(
        `SELECT COALESCE($2::date, (now() AT TIME ZONE $1)::date)::text AS day`,
        [timezone, requestedDate ?? null],
      );
      const day = dateResult.rows[0]!.day;
      const goal = await this.readCurrent(client, userId);
      const meals = await client.query<{
        id: string; name: string; meal_type: Dashboard["meals"][number]["mealType"]; eaten_at: Date;
        calories_kcal: string; protein_g: string; carbohydrate_g: string; fat_g: string;
      }>(
        `SELECT mt.meal_id AS id, m.name, m.meal_type, m.eaten_at,
                mt.calories_kcal, mt.protein_g, mt.carbohydrate_g, mt.fat_g
           FROM meal_totals mt JOIN meals m ON m.id=mt.meal_id
          WHERE mt.user_id=$1
            AND m.eaten_at >= ($2::date::timestamp AT TIME ZONE $3)
            AND m.eaten_at < (($2::date + 1)::timestamp AT TIME ZONE $3)
          ORDER BY m.eaten_at DESC`,
        [userId, day, timezone],
      );
      const mappedMeals = meals.rows.map((row) => ({
        id: row.id,
        name: row.name,
        mealType: row.meal_type,
        eatenAt: row.eaten_at.toISOString(),
        totals: {
          caloriesKcal: Number(row.calories_kcal), proteinG: Number(row.protein_g),
          carbohydrateG: Number(row.carbohydrate_g), fatG: Number(row.fat_g),
        },
      }));
      const totals = mappedMeals.reduce(
        (sum, meal) => ({
          caloriesKcal: sum.caloriesKcal + meal.totals.caloriesKcal,
          proteinG: sum.proteinG + meal.totals.proteinG,
          carbohydrateG: sum.carbohydrateG + meal.totals.carbohydrateG,
          fatG: sum.fatG + meal.totals.fatG,
        }),
        { caloriesKcal: 0, proteinG: 0, carbohydrateG: 0, fatG: 0 },
      );
      return { date: day, goal, totals, meals: mappedMeals };
    });
  }
}

