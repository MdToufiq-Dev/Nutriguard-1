/**
 * FILE: server/data/catalog.ts
 * PIPELINE STEPS: 3 (catalog input), 4 (region ladder), 5 (safe planning).
 * PURPOSE: Loads and validates the deterministic dish catalog before the pure engine consumes it.
 * INPUTS: server/data/dishes.json. OUTPUTS: Validated Dish[].
 * USES LLM: NO
 * DEPENDS ON: server/types.ts, engine/foodRules.ts
 */

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import type { Dish } from "../types.js";
import { TAG_VOCABULARY } from "../engine/foodRules.js";
import { matchIFCTFoods } from "../planner_engine/ifct.js";
import { REGIONAL_INDIAN_DISHES } from "./regionalIndianDishes.js";

const slots = ["drink", "breakfast", "lunch", "fruit", "dinner"] as const;
const diets = ["vegetarian", "vegan", "eggetarian", "non_vegetarian"] as const;
const dishSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  slot: z.enum(slots),
  region: z.array(z.string().min(1)),
  dietType: z.enum(diets),
  mainIngredient: z.string().optional(),
  nutrients: z.object({
    kcal: z.number().finite().nonnegative(),
    protein_g: z.number().finite().nonnegative(),
    carbs_g: z.number().finite().nonnegative(),
    sugars_g: z.number().finite().nonnegative(),
    fat_g: z.number().finite().nonnegative(),
    fiber_g: z.number().finite().nonnegative(),
    sodium_mg: z.number().finite().nonnegative(),
  }),
  tags: z.array(z.string()),
  allergens: z.array(z.string()),
  ingredients: z.array(
    z.object({
      name: z.string().min(1),
      quantity: z.number().finite().positive(),
      unit: z.enum(["g", "ml", "count"]),
      category: z.string().min(1),
    }),
  ),
  steps: z.array(z.string().min(1)).min(1),
  prepMinutes: z.number().int().nonnegative().optional(),
  cookMinutes: z.number().int().nonnegative().optional(),
  videoId: z.string().optional(),
}) satisfies z.ZodType<Dish>;

export async function loadCatalog(): Promise<Dish[]> {
  const catalogPath = fileURLToPath(new URL("./dishes.json", import.meta.url));
  const text = await readFile(catalogPath, "utf8");
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch (error) {
    throw new Error("The dish catalog is not valid JSON.", { cause: error });
  }
  const parsed = z.array(dishSchema).min(1).safeParse(content);
  if (!parsed.success) {
    throw new Error(`The dish catalog failed validation: ${parsed.error.message}`);
  }
  const ids = new Set<string>();
  for (const dish of parsed.data) {
    if (ids.has(dish.id)) throw new Error(`The dish catalog contains a duplicate ID: ${dish.id}`);
    if (!dish.mainIngredient?.trim()) throw new Error(`The dish catalog is missing mainIngredient: ${dish.id}`);
    const unknownTag = dish.tags.find((tag) => !(TAG_VOCABULARY as readonly string[]).includes(tag));
    if (unknownTag) throw new Error(`The dish catalog contains an unknown tag "${unknownTag}" on ${dish.id}`);
    const invalidRegion = dish.region.find((region) => !["north", "south", "east", "west", "all", "universal", "pan-indian", "karnataka"].includes(region));
    if (invalidRegion) throw new Error(`The dish catalog contains an unknown region "${invalidRegion}" on ${dish.id}`);
    ids.add(dish.id);
  }
  const allDishes = [...parsed.data, ...REGIONAL_INDIAN_DISHES];
  return allDishes.map((dish) => ({ ...dish, ifctFoods: matchIFCTFoods(dish) }));
}
