import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import type { PoolClient } from "pg";
import type { DayPlan, Dish, MedicalProfile, Plan, SavedPlan, SavedProfile } from "../types.js";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  host: process.env.PGHOST,
  port: process.env.PGPORT ? Number(process.env.PGPORT) : undefined,
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
  database: process.env.PGDATABASE ?? "nutriguard",
  max: 10,
});

export async function initializeDatabase(): Promise<void> {
  const schemaPath = fileURLToPath(new URL("./schema.sql", import.meta.url));
  const schema = await readFile(schemaPath, "utf8");
  await pool.query(schema);
}

export async function seedDishes(dishes: Dish[]): Promise<void> {
  const client: PoolClient = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const dish of dishes) {
      await client.query(
        `INSERT INTO dishes
          (id, name, slot, region, kcal, protein_g, carbs_g, sugars_g, fat_g, fiber_g, sodium_mg, diet_type, data)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)
         ON CONFLICT (id) DO UPDATE SET
          name=EXCLUDED.name, slot=EXCLUDED.slot, region=EXCLUDED.region, kcal=EXCLUDED.kcal,
          protein_g=EXCLUDED.protein_g, carbs_g=EXCLUDED.carbs_g, sugars_g=EXCLUDED.sugars_g, fat_g=EXCLUDED.fat_g,
          fiber_g=EXCLUDED.fiber_g, sodium_mg=EXCLUDED.sodium_mg, diet_type=EXCLUDED.diet_type,
          data=EXCLUDED.data`,
        [
          dish.id,
          dish.name,
          dish.slot,
          dish.region,
          dish.nutrients.kcal,
          dish.nutrients.protein_g,
          dish.nutrients.carbs_g,
          dish.nutrients.sugars_g,
          dish.nutrients.fat_g,
          dish.nutrients.fiber_g,
          dish.nutrients.sodium_mg,
          dish.dietType,
          JSON.stringify(dish),
        ],
      );
      await client.query("DELETE FROM dish_tags WHERE dish_id=$1", [dish.id]);
      await client.query("DELETE FROM dish_ingredients WHERE dish_id=$1", [dish.id]);
      await client.query("DELETE FROM recipe_steps WHERE dish_id=$1", [dish.id]);
      await client.query("DELETE FROM dish_videos WHERE dish_id=$1", [dish.id]);
      for (const tag of [...dish.tags, ...dish.allergens.map((allergen) => `allergen:${allergen}`)]) {
        await client.query("INSERT INTO dish_tags (dish_id, tag) VALUES ($1,$2)", [dish.id, tag]);
      }
      for (const ingredient of dish.ingredients) {
        await client.query(
          "INSERT INTO dish_ingredients (dish_id, ingredient, quantity, unit, category) VALUES ($1,$2,$3,$4,$5)",
          [dish.id, ingredient.name, ingredient.quantity, ingredient.unit, ingredient.category],
        );
      }
      for (const [index, text] of dish.steps.entries()) {
        await client.query("INSERT INTO recipe_steps (dish_id, step_no, text) VALUES ($1,$2,$3)", [
          dish.id,
          index + 1,
          text,
        ]);
      }
      if (dish.videoId) {
        await client.query(
          "INSERT INTO dish_videos (dish_id, youtube_id, title) VALUES ($1,$2,$3)",
          [dish.id, dish.videoId, `${dish.name} recipe`],
        );
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getDishes(): Promise<Dish[]> {
  const result = await pool.query<{ data: Dish }>("SELECT data FROM dishes ORDER BY name");
  return result.rows.map((row) => row.data);
}

export async function getDish(id: string): Promise<Dish | undefined> {
  const result = await pool.query<{ data: Dish }>("SELECT data FROM dishes WHERE id=$1", [id]);
  return result.rows[0]?.data;
}

export async function createProfile(profile: MedicalProfile): Promise<SavedProfile> {
  const id = randomUUID();
  const result = await pool.query<{ created_at: Date }>(
    "INSERT INTO medical_profiles (id, profile_json) VALUES ($1, $2::jsonb) RETURNING created_at",
    [id, JSON.stringify(profile)],
  );
  const row = result.rows[0];
  if (!row) throw new Error("The database did not return the saved profile.");
  return { id, profile, createdAt: row.created_at.toISOString() };
}

export async function getProfile(id: string): Promise<SavedProfile | undefined> {
  const result = await pool.query<{ profile_json: MedicalProfile; created_at: Date }>(
    "SELECT profile_json, created_at FROM medical_profiles WHERE id=$1",
    [id],
  );
  const row = result.rows[0];
  return row
    ? { id, profile: row.profile_json, createdAt: row.created_at.toISOString() }
    : undefined;
}

export async function updateProfile(id: string, profile: MedicalProfile): Promise<boolean> {
  const result = await pool.query(
    "UPDATE medical_profiles SET profile_json=$2::jsonb, updated_at=NOW() WHERE id=$1",
    [id, JSON.stringify(profile)],
  );
  return result.rowCount === 1;
}

export async function deleteProfile(id: string): Promise<boolean> {
  const result = await pool.query("DELETE FROM medical_profiles WHERE id=$1", [id]);
  return result.rowCount === 1;
}

export async function savePlan(
  label: string,
  profile: MedicalProfile,
  plan: Plan,
  selections: DayPlan[],
): Promise<SavedPlan> {
  const id = randomUUID();
  const result = await pool.query<{ id: string; created_at: Date }>(
    `INSERT INTO plans (id, label, profile_json, plan_json, selection_json)
     VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb)
     RETURNING id, created_at`,
    [id, label, JSON.stringify(profile), JSON.stringify(plan), JSON.stringify(selections)],
  );
  const row = result.rows[0];
  if (!row) throw new Error("The database did not return the saved plan.");
  return {
    id: row.id,
    label,
    createdAt: row.created_at.toISOString(),
    profile,
    plan: { ...plan, id: row.id },
    selections,
  };
}

export async function listPlans(): Promise<SavedPlan[]> {
  const result = await pool.query<{
    id: string;
    label: string;
    created_at: Date;
    profile_json: MedicalProfile;
    plan_json: Plan;
    selection_json: DayPlan[];
  }>(
    `SELECT id, label, created_at, profile_json, plan_json, selection_json
     FROM plans ORDER BY created_at DESC`,
  );
  return result.rows.map((row) => ({
    id: row.id,
    label: row.label,
    createdAt: row.created_at.toISOString(),
    profile: row.profile_json,
    plan: { ...row.plan_json, id: row.id },
    selections: row.selection_json,
  }));
}

export async function removePlan(id: string): Promise<boolean> {
  const result = await pool.query("DELETE FROM plans WHERE id=$1", [id]);
  return result.rowCount === 1;
}

export async function closeDatabase(): Promise<void> {
  await pool.end();
}
