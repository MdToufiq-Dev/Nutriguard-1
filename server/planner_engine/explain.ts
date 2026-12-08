/**
 * FILE: server/engine/explain.ts
 * PIPELINE STEPS: 7 (deterministic reasons and wording).
 * PURPOSE: Builds factual option explanations and verified recipe URLs from catalog data.
 * INPUTS: Dish, bounded serving multiplier, profile, and constraints. OUTPUTS: DishOption wording.
 * USES LLM: NO (template wording is the default)
 * DEPENDS ON: config.ts, foodRules.ts, rules.ts
 */

import type { Dish, DishOption, MedicalProfile, Nutrients } from "../types.js";
import { EXPLANATION_LIMITS, NUTRIENT_ROUNDING } from "./config.js";
import { TAG_REASONS } from "./foodRules.js";
import type { Constraints } from "./rules.js";
import { IFCT_SOURCE_LABEL } from "../data/ifct.js";

function roundToNutritionPrecision(value: number): number {
  const scale = 10 ** NUTRIENT_ROUNDING.decimalPlaces;
  return Math.round(value * scale) / scale;
}

export function scaleNutrients(nutrients: Nutrients, multiplier: number): Nutrients {
  return {
    kcal: Math.round(nutrients.kcal * multiplier),
    protein_g: roundToNutritionPrecision(nutrients.protein_g * multiplier),
    carbs_g: roundToNutritionPrecision(nutrients.carbs_g * multiplier),
    sugars_g: roundToNutritionPrecision(nutrients.sugars_g * multiplier),
    fat_g: roundToNutritionPrecision(nutrients.fat_g * multiplier),
    fiber_g: roundToNutritionPrecision(nutrients.fiber_g * multiplier),
    sodium_mg: Math.round(nutrients.sodium_mg * multiplier),
  };
}

export function explainDish(
  dish: Dish,
  multiplier: number,
  profile: MedicalProfile,
  constraints: Constraints,
): Pick<DishOption, "whySuitable" | "whatIsPresent" | "youtubeUrl" | "steps" | "portionLabel"> {
  const nutrition = scaleNutrients(dish.nutrients, multiplier);
  const ingredients = dish.ingredients
    .slice(0, EXPLANATION_LIMITS.keyIngredients)
    .map((item) => item.name)
    .join(", ");
  const nutrientFacts = [
    `${nutrition.protein_g} g protein`,
    `${nutrition.fiber_g} g fiber`,
    `${nutrition.sodium_mg} mg sodium`,
  ];
  const matchingBoosts = constraints.boostTags.filter((tag) => dish.tags.includes(tag));
  const whySuitable: string[] = [];
  if (matchingBoosts.length) {
    whySuitable.push(`Why this helps: ${matchingBoosts.map((tag) => TAG_REASONS[tag] ?? tag.replaceAll("_", " ")).join(", ")}.`);
  }
  if (profile.conditions.includes("hypertension") || profile.conditions.includes("diabetes_insulin")) {
    const conditionFacts = [
      profile.conditions.includes("hypertension") ? `${nutrition.sodium_mg} mg sodium` : "",
      profile.conditions.includes("diabetes_insulin") ? `${nutrition.sugars_g} g sugar and ${nutrition.carbs_g} g carbohydrate` : "",
    ].filter(Boolean);
    whySuitable.push(`Condition reference: ${conditionFacts.join("; ")}.`);
  }
  if (profile.dietType === "vegan") whySuitable.push("Fits your selected vegan diet.");
  else if (profile.dietType === "vegetarian") whySuitable.push("Fits your selected vegetarian diet.");
  if (effectiveGoalLabel(profile) === "weight_loss") whySuitable.push(`Goal reference: ${nutrition.fiber_g} g fiber supports fullness within your calorie target.`);
  else if (effectiveGoalLabel(profile) === "weight_gain") whySuitable.push(`Goal reference: ${nutrition.kcal} kcal and ${nutrition.protein_g} g protein support intake above expenditure.`);
  else if (effectiveGoalLabel(profile) === "fitness") whySuitable.push(`Goal reference: ${nutrition.protein_g} g protein supports an active-day target.`);
  if (dish.ifctFoods?.length) whySuitable.push(`${IFCT_SOURCE_LABEL}: ${dish.ifctFoods.slice(0, 2).join(" and ")}.`);
  if (!whySuitable.length) whySuitable.push(`Nutrition reference: ${nutrition.protein_g} g protein and ${nutrition.fiber_g} g fiber per selected portion.`);

  const youtubeUrl = dish.videoId
    ? `https://www.youtube.com/watch?v=${encodeURIComponent(dish.videoId)}`
    : `https://www.youtube.com/results?search_query=${encodeURIComponent(`${dish.name} ${profile.region} recipe`)}`;

  return {
    whatIsPresent: `${dish.name}: about ${nutrition.kcal} kcal, ${nutrientFacts.join(", ")}. Ingredients include ${ingredients}.`,
    whySuitable,
    youtubeUrl,
    steps: [...dish.steps],
    portionLabel: `${multiplier} serving${multiplier === 1 ? "" : "s"}`,
  };
}

export function makeDishOption(
  dish: Dish,
  servingMultiplier: number,
  score: number,
  profile: MedicalProfile,
  constraints: Constraints,
): DishOption {
  const explanation = explainDish(dish, servingMultiplier, profile, constraints);
  return {
    dishId: dish.id,
    dish,
    servingMultiplier,
    nutrients: scaleNutrients(dish.nutrients, servingMultiplier),
    score,
    prepMinutes: dish.prepMinutes,
    cookMinutes: dish.cookMinutes,
    ...explanation,
  };
}

function effectiveGoalLabel(profile: MedicalProfile): string {
  if (profile.conditions.includes("kidney_disease") || profile.conditions.includes("postpartum_breastfeeding")) return "maintenance";
  return profile.goal;
}
