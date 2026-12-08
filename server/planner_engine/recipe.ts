/**
 * FILE: server/engine/recipe.ts
 * PIPELINE STEPS: 1 (regional recipe validation), 4 (computed safety facts).
 * PURPOSE: Converts an ingredient-only recipe proposal into a verified Dish using an injected database.
 * INPUTS: RecipeProposal, IngredientRecord[], Slot, and normalized location. OUTPUTS: Dish or rejection.
 * USES LLM: NO
 * DEPENDS ON: config.ts, types.ts, location.ts.
 */

import { createHash } from "node:crypto";
import type { DietType, Dish, Ingredient, Nutrients, Slot } from "../types.js";
import { GENERATED_RECIPE_LIMITS } from "./config.js";
import type { ResolvedLocationChain } from "./location.js";

export interface RecipeProposal {
  name: string;
  scope: "local" | "national";
  ingredients: Array<{ name: string; grams: number }>;
  steps: string[];
  prepMinutes: number;
  cookMinutes: number;
}

export interface IngredientRecord {
  name: string;
  aliases: string[];
  nutrientsPer100g: Nutrients & { potassium_mg: number; phosphorus_mg: number; vitaminK_mcg: number; iron_mg: number; calcium_mg: number; vitaminB12_mcg: number; vitaminD_mcg: number; vitaminC_mg: number };
  dietClass: DietType;
  allergenFamilies: string[];
  flags: { addedSugar?: boolean; glycemicClass?: "low" | "high"; caffeine?: boolean; pickled?: boolean; processed?: boolean; deepFried?: boolean; rawAnimalFood?: boolean };
}

/**
 * Build a dish only from database-backed ingredients.
 * RULE: every ingredient must match by whole alias and every amount/nutrient must pass bounded validation.
 * WHY: the LLM is not trusted to provide safety, nutrition, allergens, tags, IDs, or URLs.
 * EXAMPLE: an unknown ingredient returns a rejection instead of an unsafe dish.
 * INVARIANT: all returned nutrition and safety metadata are computed from the ingredient database.
 */
export function buildDishFromRecipe(
  recipe: RecipeProposal,
  ingredientDb: IngredientRecord[],
  slot: Slot,
  location: ResolvedLocationChain,
): { dish: Dish } | { rejected: true; reason: string } {
  if (!recipe.name.trim() || recipe.ingredients.length === 0 || recipe.steps.length === 0) return { rejected: true, reason: "Recipe is incomplete." };
  const resolved = recipe.ingredients.map((item) => ({ item, record: findIngredient(item.name, ingredientDb) }));
  const missing = resolved.find(({ item, record }) => !record || item.grams < GENERATED_RECIPE_LIMITS.minimumIngredientGrams || item.grams > GENERATED_RECIPE_LIMITS.maximumIngredientGrams);
  if (missing) return { rejected: true, reason: `Ingredient cannot be verified: ${missing.item.name}.` };
  const records = resolved as Array<{ item: { name: string; grams: number }; record: IngredientRecord }>;
  const nutrients = sumNutrients(records);
  const maxKcal = slot === "drink" ? GENERATED_RECIPE_LIMITS.drinkMaximumKcal : slot === "fruit" ? GENERATED_RECIPE_LIMITS.fruitMaximumKcal : GENERATED_RECIPE_LIMITS.otherMaximumKcal;
  const minKcal = slot === "drink" ? GENERATED_RECIPE_LIMITS.drinkMinimumKcal : slot === "fruit" ? GENERATED_RECIPE_LIMITS.fruitMinimumKcal : 0;
  if (nutrients.kcal < minKcal || nutrients.kcal > maxKcal) return { rejected: true, reason: "Recipe calories are outside the slot bounds." };
  const dietType = mostRestrictive(records.map(({ record }) => record.dietClass));
  const tags = computeTags(nutrients, records);
  const regions = recipe.scope === "local" ? [location.place, location.state].filter(Boolean) as string[] : [location.country];
  const id = createHash("sha1").update(`${location.key}|${slot}|${slug(recipe.name)}`).digest("hex");
  const ingredients: Ingredient[] = records.map(({ item, record }) => ({ name: record.name, quantity: item.grams, unit: "g", category: "Recipe ingredient" }));
  return { dish: { id, name: recipe.name.trim(), slot, region: regions.length ? regions : ["global"], dietType, mainIngredient: records[0].record.name, nutrients, tags, allergens: [...new Set(records.flatMap(({ record }) => record.allergenFamilies))], ingredients, steps: [...recipe.steps], prepMinutes: recipe.prepMinutes, cookMinutes: recipe.cookMinutes, source: "ai_proposed", reviewed: false } };
}

function findIngredient(name: string, database: IngredientRecord[]): IngredientRecord | undefined {
  const normalized = name.trim().toLowerCase();
  return database.find((record) => [record.name, ...record.aliases].some((alias) => wholeWord(normalized, alias.toLowerCase())));
}

function wholeWord(value: string, term: string): boolean {
  return Boolean(term) && new RegExp(`(?:^|\\s)${escape(term)}(?:$|\\s)`, "i").test(value);
}

function escape(value: string): string { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

function sumNutrients(items: Array<{ item: { grams: number }; record: IngredientRecord }>): Nutrients {
  const fields: Array<keyof Nutrients> = ["kcal", "protein_g", "carbs_g", "fat_g", "fiber_g", "sugars_g", "sodium_mg"];
  const total = Object.fromEntries(fields.map((field) => [field, 0])) as unknown as Nutrients;
  for (const { item, record } of items) for (const field of fields) total[field] += record.nutrientsPer100g[field] * item.grams / 100;
  return Object.fromEntries(fields.map((field) => [field, Number(total[field].toFixed(1))])) as unknown as Nutrients;
}

function mostRestrictive(values: DietType[]): DietType {
  const order: DietType[] = ["vegan", "vegetarian", "eggetarian", "non_vegetarian"];
  return values.reduce((current, value) => order.indexOf(value) > order.indexOf(current) ? value : current, "vegan");
}

function computeTags(nutrients: Nutrients, items: Array<{ record: IngredientRecord }>): string[] {
  const tags = new Set<string>();
  if (nutrients.sodium_mg >= GENERATED_RECIPE_LIMITS.highSodiumMg) tags.add("high_sodium");
  if (nutrients.sodium_mg <= GENERATED_RECIPE_LIMITS.lowSodiumMg) tags.add("low_sodium");
  if (nutrients.sugars_g >= GENERATED_RECIPE_LIMITS.highSugarG) tags.add("high_sugar");
  if (nutrients.fiber_g >= GENERATED_RECIPE_LIMITS.highFiberG) tags.add("high_fiber");
  if (nutrients.protein_g >= GENERATED_RECIPE_LIMITS.highProteinG) tags.add("high_protein");
  if (nutrients.kcal >= GENERATED_RECIPE_LIMITS.calorieDenseKcal) tags.add("calorie_dense");
  if (items.some(({ record }) => record.flags.addedSugar)) tags.add("added_sugar");
  if (items.some(({ record }) => record.flags.glycemicClass === "high")) tags.add("high_gi");
  if (items.length > 0 && items.every(({ record }) => record.flags.glycemicClass === "low")) tags.add("low_gi");
  if (items.some(({ record }) => record.flags.caffeine)) tags.add("caffeine_high");
  if (items.some(({ record }) => record.flags.pickled)) tags.add("pickled");
  if (items.some(({ record }) => record.flags.processed)) tags.add("processed");
  if (items.some(({ record }) => record.flags.deepFried)) tags.add("deep_fried");
  if (items.some(({ record }) => record.flags.rawAnimalFood)) tags.add("raw_animal_food");
  return [...tags];
}

function slug(value: string): string { return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
