/**
 * FILE: server/engine/planner.ts
 * PIPELINE STEPS: 4 (region ladder), 5 (portion, score, and daily solve).
 * PURPOSE: Filters safe dishes, applies strict regional tiers, ranks bounded portions, and chooses deterministic days.
 * INPUTS: MedicalProfile, Targets, Dish[], and rule constraints. OUTPUTS: Plan.
 * USES LLM: NO
 * DEPENDS ON: config.ts, explain.ts, rules.ts, zones.ts
 */

import type {
  DayPlan,
  Dish,
  DishOption,
  MedicalProfile,
  Nutrients,
  Plan,
  Slot,
  SlotSelections,
  Targets,
} from "../types.js";
import {
  PLANNER_LIMITS,
  PLANNER_SCORE_WEIGHTS,
  PROTEIN_CONSTRAINED_GOALS,
  CALORIE_RULES_BY_GOAL,
  DIABETES_LIMITS,
  PORTION_BOUNDS,
  REGION_TIER_BONUS,
  STRICT_REGION_MODE,
  NUMERIC_GUARDS,
  NUTRIENT_ROUNDING,
} from "./config.js";
import { makeDishOption, scaleNutrients } from "./explain.js";
import { buildConstraints, effectiveGoal, isDishAllowed } from "./rules.js";
import { isIndianCatalogLocation, resolveLocation } from "./zones.js";
import { resolveLocation as resolveLocationChain } from "./location.js";

const slots: Slot[] = ["drink", "breakfast", "lunch", "fruit", "dinner"];

type RegionTier = "local" | "panIndian";

interface RankedOption {
  dish: Dish;
  multiplier: number;
  score: number;
  regionTier: RegionTier;
  outsideCalorieTolerance: boolean;
}

interface Combination {
  options: Partial<Record<Slot, DishOption>>;
  totals: Nutrients;
  score: number;
  violation: number;
  feasible: boolean;
}

const emptyTotals = (): Nutrients => ({
  kcal: 0,
  protein_g: 0,
  carbs_g: 0,
  sugars_g: 0,
  fat_g: 0,
  fiber_g: 0,
  sodium_mg: 0,
});

function regionTier(dish: Dish, profile: MedicalProfile): RegionTier | undefined {
  const resolved = resolveLocation(profile.region);
  const locationChain = resolveLocationChain(profile.region).chain;
  const dishRegions = dish.region.map((item) => item.toLowerCase());
  const isUniversalDish = dishRegions.some((region) => ["all", "universal", "pan-indian"].includes(region));
  if (dish.tags.includes("coastal_only") && !resolved.coastal) return undefined;
  if (dishRegions.some((region) => locationChain.includes(region))) return "local";
  if (resolved.zone !== "unmapped" && dishRegions.includes(resolved.zone)) return "local";
  // BUG-GUARD: an unmatched foreign location used to exit before safe universal
  // dishes could be considered, leaving breakfast, lunch, or dinner empty when a
  // USDA lookup had no local result. Keep verified local dishes first, then use
  // only explicitly universal dishes; never use another named region as fallback.
  if (isUniversalDish) return "panIndian";
  // BUG-GUARD: non-matching regional dishes must never re-enter through a permissive fallback.
  return STRICT_REGION_MODE ? undefined : undefined;
}

function servingMultiplier(dish: Dish, slot: Slot, targetKcal: number): number {
  const bounds = PORTION_BOUNDS[slot];
  const raw = targetKcal / Math.max(dish.nutrients.kcal, NUMERIC_GUARDS.minimumRatioDenominator);
  const bounded = Math.min(bounds.max, Math.max(bounds.min, slot === "drink" ? 1 : raw));
  return Math.round(bounded * 20) / 20;
}

function scoreOption(
  dish: Dish,
  multiplier: number,
  regionTierValue: RegionTier,
  targetKcal: number,
  targetProtein: number | null,
  recentUseCount: number,
  constraints: ReturnType<typeof buildConstraints>,
  sodiumCap: number | null,
): number {
  const scaledKcal = dish.nutrients.kcal * multiplier;
  const scaledProtein = dish.nutrients.protein_g * multiplier;
  const calorieFit = Math.max(
    NUMERIC_GUARDS.minimumScore,
    NUMERIC_GUARDS.maximumFitScore -
      Math.abs(scaledKcal - targetKcal) /
        Math.max(targetKcal, NUMERIC_GUARDS.minimumRatioDenominator),
  );
  const proteinFit =
    targetProtein === null
      ? NUMERIC_GUARDS.minimumScore
      : Math.min(
          scaledProtein / Math.max(targetProtein, NUMERIC_GUARDS.minimumRatioDenominator),
          NUMERIC_GUARDS.maximumFitScore,
        );
  const matchingTags =
    constraints.boostTags.filter((tag) => dish.tags.includes(tag)).length *
    PLANNER_SCORE_WEIGHTS.matchingTag;
  const limitPenalty =
    constraints.limitTags.filter((tag) => dish.tags.includes(tag)).length *
    PLANNER_SCORE_WEIGHTS.limitTagPenalty;
  const sodiumFraction =
    sodiumCap === null ? 0 : (dish.nutrients.sodium_mg * multiplier) / sodiumCap;
  const regionBonus = REGION_TIER_BONUS[regionTierValue];

  return (
    calorieFit * PLANNER_SCORE_WEIGHTS.calorieFit +
    proteinFit * PLANNER_SCORE_WEIGHTS.proteinFit +
    matchingTags +
    regionBonus * PLANNER_SCORE_WEIGHTS.region -
    limitPenalty -
    sodiumFraction * PLANNER_SCORE_WEIGHTS.sodiumFractionPenalty -
    recentUseCount * PLANNER_SCORE_WEIGHTS.recentUsePenalty
  );
}

function makeRankedOptions(
  dishes: Dish[],
  slot: Slot,
  profile: MedicalProfile,
  target: Targets["slots"][Slot],
  recentUse: Map<string, number>,
  constraints: ReturnType<typeof buildConstraints>,
  sodiumCap: number | null,
  relaxPreferences: boolean,
  requireCalorieFit = true,
): RankedOption[] {
  return dishes
    // STEP 3: region is the first candidate constraint; only this pool reaches safety filters.
    .filter((dish) => dish.slot === slot && regionTier(dish, profile) !== undefined)
    // STEP 4: hard safety filters run only after the regional pool is fixed.
    .filter((dish) => isDishAllowed(dish, profile, constraints, relaxPreferences))
    .flatMap((dish) => {
      const tier = regionTier(dish, profile);
      if (tier === undefined) return [];
      const multiplier = servingMultiplier(dish, slot, target.kcal);
      const scaledKcal = dish.nutrients.kcal * multiplier;
      const outsideCalorieTolerance =
        Math.abs(scaledKcal - target.kcal) /
          Math.max(target.kcal, NUMERIC_GUARDS.minimumRatioDenominator) >
        PLANNER_LIMITS.slotCalorieTolerance;
      if (requireCalorieFit && outsideCalorieTolerance) {
        return [];
      }
      return [{
        dish,
        multiplier,
        regionTier: tier,
        outsideCalorieTolerance,
        score: scoreOption(
          dish,
          multiplier,
          tier,
          target.kcal,
          target.protein_g,
          recentUse.get(dish.id) ?? 0,
          constraints,
          sodiumCap,
        ),
      }];
    })
    .sort(
      (left, right) =>
        (right.regionTier === "local" ? 1 : 0.6) - (left.regionTier === "local" ? 1 : 0.6) ||
        right.score - left.score ||
        left.dish.id.localeCompare(right.dish.id),
    );
}

function countDistinctCategories(candidates: RankedOption[]): number {
  return new Set(
    candidates.map(
      (candidate) =>
        candidate.dish.mainIngredient?.trim().toLowerCase() || candidate.dish.id,
    ),
  ).size;
}

function chooseOptions(
  candidates: RankedOption[],
  profile: MedicalProfile,
  constraints: ReturnType<typeof buildConstraints>,
  slot: Slot,
  notes: Set<string>,
): { options: DishOption[]; limited: boolean } {
  const selected: RankedOption[] = [];
  const categories = new Set<string>();
  for (const candidate of candidates) {
    const category = candidate.dish.mainIngredient?.trim().toLowerCase() || candidate.dish.id;
    if (categories.has(category)) continue;
    selected.push(candidate);
    categories.add(category);
    if (selected.length >= PLANNER_LIMITS.maximumOptions) break;
  }
  const limited =
    selected.length < PLANNER_LIMITS.preferredMinimumOptions ||
    selected.some((item) => item.outsideCalorieTolerance);
  if (limited) {
    notes.add(
      selected.length < PLANNER_LIMITS.preferredMinimumOptions
        ? `${slot}: fewer than three distinct safe options are available.`
        : `${slot}: some options are outside the preferred calorie range.`,
    );
  }
  return {
    options: selected.map(({ dish, multiplier, score, regionTier, outsideCalorieTolerance }) => ({
      ...makeDishOption(dish, multiplier, score, profile, constraints),
      tier: regionTier === "local" ? "local" : "panIndian",
      outsideCalorieTolerance,
      prepMinutes: dish.prepMinutes,
      cookMinutes: dish.cookMinutes,
    })),
    limited,
  };
}

function roundTotals(totals: Nutrients): Nutrients {
  const decimalScale = 10 ** NUTRIENT_ROUNDING.decimalPlaces;
  return {
    kcal: Math.round(totals.kcal),
    protein_g: Math.round(totals.protein_g * decimalScale) / decimalScale,
    carbs_g: Math.round(totals.carbs_g * decimalScale) / decimalScale,
    sugars_g: Math.round(totals.sugars_g * decimalScale) / decimalScale,
    fat_g: Math.round(totals.fat_g * decimalScale) / decimalScale,
    fiber_g: Math.round(totals.fiber_g * decimalScale) / decimalScale,
    sodium_mg: Math.round(totals.sodium_mg),
  };
}

function sumOptionNutrients(options: DishOption[]): Nutrients {
  const totals = emptyTotals();
  for (const option of options) {
    totals.kcal += option.nutrients.kcal;
    totals.protein_g += option.nutrients.protein_g;
    totals.carbs_g += option.nutrients.carbs_g;
    totals.sugars_g += option.nutrients.sugars_g;
    totals.fat_g += option.nutrients.fat_g;
    totals.fiber_g += option.nutrients.fiber_g;
    totals.sodium_mg += option.nutrients.sodium_mg;
  }
  return totals;
}

export function calculateSelectedTotals(day: DayPlan | undefined): Nutrients {
  if (!day) return emptyTotals();
  const selectedOptions = slots.flatMap((slot) => {
    const dishId = day.selections[slot];
    return day.options[slot].filter((option) => option.dishId === dishId);
  });
  return roundTotals(sumOptionNutrients(selectedOptions));
}

function calculateCombination(
  options: Partial<Record<Slot, DishOption>>,
  profile: MedicalProfile,
  targets: Targets,
): Combination {
  const chosenOptions = Object.values(options).filter(
    (option): option is DishOption => option !== undefined,
  );
  const totals = sumOptionNutrients(chosenOptions);
  const score = chosenOptions.reduce((sum, option) => sum + option.score, 0);

  const calorieRule = CALORIE_RULES_BY_GOAL[effectiveGoal(profile) === "weight_gain" ? "weight_gain" : effectiveGoal(profile) === "weight_loss" ? "weight_loss" : "default"];
  const calorieFraction = totals.kcal / Math.max(targets.calories, NUMERIC_GUARDS.minimumRatioDenominator);
  const calorieViolation = effectiveGoal(profile) === "weight_gain"
    ? Math.max(0, calorieRule.minFraction - calorieFraction)
    : Math.max(0, calorieRule.minFraction - calorieFraction, calorieFraction - calorieRule.maxFraction);
  const requiresProtein =
    PROTEIN_CONSTRAINED_GOALS.includes(
      effectiveGoal(profile) as (typeof PROTEIN_CONSTRAINED_GOALS)[number],
    ) && targets.protein_g !== null;
  const proteinDeficit = requiresProtein
    ? Math.max(NUMERIC_GUARDS.minimumScore, targets.protein_g! - totals.protein_g) /
      Math.max(targets.protein_g!, NUMERIC_GUARDS.minimumRatioDenominator)
    : 0;
  const sodiumCap = targets.sodiumMg;
  const sodiumExcess =
    sodiumCap === null
      ? NUMERIC_GUARDS.minimumScore
      : Math.max(NUMERIC_GUARDS.minimumScore, totals.sodium_mg - sodiumCap) /
        Math.max(sodiumCap, NUMERIC_GUARDS.minimumRatioDenominator);
  const diabetes = profile.conditions.includes("diabetes_insulin");
  const diabetesCarbCap = diabetes ? targets.calories * DIABETES_LIMITS.maxCarbCalorieFractionDaily / 4 : Number.POSITIVE_INFINITY;
  const carbExcess = Math.max(0, totals.carbs_g - diabetesCarbCap) /
    Math.max(diabetesCarbCap, NUMERIC_GUARDS.minimumRatioDenominator);
  const mealCarbExcess = diabetes
    ? Object.entries(options).reduce((sum, [slot, option]) => {
        if (!option) return sum;
        const slotTargetCarbs = targets.carbs_g * (targets.slots[slot as Slot].kcal / Math.max(targets.calories, NUMERIC_GUARDS.minimumRatioDenominator));
        return sum + Math.max(0, option.nutrients.carbs_g - slotTargetCarbs * DIABETES_LIMITS.perMealCarbOvershoot) / Math.max(slotTargetCarbs, NUMERIC_GUARDS.minimumRatioDenominator);
      }, 0)
    : 0;
  const violation =
    calorieViolation * PLANNER_SCORE_WEIGHTS.calorieViolation +
    proteinDeficit * PLANNER_SCORE_WEIGHTS.proteinViolation +
    sodiumExcess * PLANNER_SCORE_WEIGHTS.sodiumViolation +
    carbExcess * PLANNER_SCORE_WEIGHTS.calorieViolation +
    mealCarbExcess * PLANNER_SCORE_WEIGHTS.calorieViolation;
  return {
    options,
    totals: roundTotals(totals),
    score,
    violation,
    feasible: violation === 0,
  };
}

function combinationTieKey(options: Partial<Record<Slot, DishOption>>): string {
  return slots.map((slot) => options[slot]?.dishId ?? "").join("|");
}

function isBetterCombination(candidate: Combination, best: Combination | undefined): boolean {
  if (!best) return true;
  if (candidate.feasible !== best.feasible) return candidate.feasible;
  if (candidate.violation !== best.violation) return candidate.violation < best.violation;
  if (candidate.score !== best.score) return candidate.score > best.score;
  return combinationTieKey(candidate.options).localeCompare(combinationTieKey(best.options)) < 0;
}

function chooseDefaultSelection(
  options: Record<Slot, DishOption[]>,
  profile: MedicalProfile,
  targets: Targets,
): Combination {
  const availableSlots = slots.filter((slot) => options[slot].length > 0);
  let best: Combination | undefined;

  function search(index: number, picked: Partial<Record<Slot, DishOption>>): void {
    if (index === availableSlots.length) {
      const candidate = calculateCombination(picked, profile, targets);
      if (isBetterCombination(candidate, best)) best = candidate;
      return;
    }

    const slot = availableSlots[index]!;
    for (const option of options[slot]) {
      picked[slot] = option;
      search(index + 1, picked);
    }
    delete picked[slot];
  }

  search(0, {});
  return best ?? calculateCombination({}, profile, targets);
}

function makeDayOptions(
  slot: Slot,
  profile: MedicalProfile,
  targets: Targets,
  dishes: Dish[],
  recentUse: Map<string, number>,
  constraints: ReturnType<typeof buildConstraints>,
  notes: Set<string>,
): { options: DishOption[]; limited: boolean } {
  if (slot === "drink" && profile.conditions.includes("kidney_disease")) {
    notes.add("Drink options are omitted in kidney mode because fluid limits must come from your clinician.");
    return { options: [], limited: true };
  }

  const candidates: RankedOption[] = [];
  const regionTiers: RegionTier[] = ["local", "panIndian"];
  const seen = new Set<string>();
  for (const tier of regionTiers) {
    const tierOptions = makeRankedOptions(
      dishes.filter((dish) => regionTier(dish, profile) === tier),
      slot,
      profile,
      targets.slots[slot],
      recentUse,
      constraints,
      targets.sodiumMg,
      false,
    );
    for (const option of tierOptions) {
      if (seen.has(option.dish.id)) continue;
      seen.add(option.dish.id);
      candidates.push(option);
    }
    if (countDistinctCategories(candidates) >= PLANNER_LIMITS.minimumOptions) break;
  }

  // STEP 5: If fewer than the preferred number fit the calorie window, add the
  // closest remaining safe dishes. Portions stay bounded and the option is marked
  // outsideCalorieTolerance; this prevents a slot with two safe dishes from hiding
  // other valid choices merely because their catalog serving is a little different.
  if (countDistinctCategories(candidates) < PLANNER_LIMITS.minimumOptions) {
    for (const tier of regionTiers) {
      const closestOptions = makeRankedOptions(
          dishes.filter((dish) => regionTier(dish, profile) === tier),
          slot,
          profile,
          targets.slots[slot],
          recentUse,
          constraints,
          targets.sodiumMg,
          false,
          false,
        );
      for (const option of closestOptions) {
        if (seen.has(option.dish.id)) continue;
        seen.add(option.dish.id);
        candidates.push(option);
      }
    }
    if (candidates.some((candidate) => candidate.outsideCalorieTolerance)) {
      notes.add(`${slot}: available dishes are outside the preferred calorie range; portions were not inflated beyond the catalog range.`);
    }
  }

  if (
    countDistinctCategories(candidates) < PLANNER_LIMITS.minimumOptions &&
    profile.dislikes.length > 0
  ) {
    const relaxed = regionTiers.flatMap((tier) =>
      makeRankedOptions(
        dishes.filter((dish) => regionTier(dish, profile) === tier),
        slot,
        profile,
        targets.slots[slot],
        recentUse,
        constraints,
        targets.sodiumMg,
        true,
        true,
      ),
    );
    for (const option of relaxed) {
      if (seen.has(option.dish.id)) continue;
      seen.add(option.dish.id);
      candidates.push(option);
    }
    if (candidates.length > 0) {
      notes.add(`${slot}: disliked-food preferences were relaxed; safety filters remain in place.`);
    }
  }

  const selected = chooseOptions(candidates, profile, constraints, slot, notes);
  return selected;
}

function makeSelections(options: Record<Slot, DishOption[]>): SlotSelections {
  return Object.fromEntries(
    slots.map((slot) => [slot, options[slot][0]?.dishId ?? ""]),
  ) as SlotSelections;
}

export function generatePlan(
  profile: MedicalProfile,
  numDays: number,
  targets: Targets,
  dishes: Dish[],
): Plan {
  const notes = new Set<string>();
  if (resolveLocation(profile.region).zone === "unmapped") {
    notes.add(isIndianCatalogLocation(profile.region)
      ? "Showing general/universal dishes for open region; no safety filters were relaxed."
      : "Limited regional coverage for this place; no verified regional dishes are available yet.");
  }
  const recentDays: string[][] = [];
  const days: DayPlan[] = [];
  const constraints = buildConstraints(profile);

  for (let day = 1; day <= numDays; day += 1) {
    const recentUse = new Map<string, number>();
    for (const dishId of recentDays.flat()) {
      recentUse.set(dishId, (recentUse.get(dishId) ?? 0) + 1);
    }

    const options = {} as Record<Slot, DishOption[]>;
    const limitedOptions: Partial<Record<Slot, boolean>> = {};
    for (const slot of slots) {
      const selected = makeDayOptions(
        slot,
        profile,
        targets,
        dishes,
        recentUse,
        constraints,
        notes,
      );
      options[slot] = selected.options;
      if (selected.limited) limitedOptions[slot] = true;
    }

    const combination = chooseDefaultSelection(options, profile, targets);
    const selections = makeSelections(options);
    for (const slot of slots) {
      const chosen = combination.options[slot];
      if (chosen) selections[slot] = chosen.dishId;
    }

    if (combination.violation > 0) {
      notes.add(
        `Day ${day}: no option combination meets every daily target; selected estimates are ${combination.totals.kcal} kcal, ${combination.totals.protein_g} g protein, and ${combination.totals.sodium_mg} mg sodium.`,
      );
    }

    const usedToday = Object.values(combination.options)
      .filter((option): option is DishOption => option !== undefined)
      .map((option) => option.dishId);
    recentDays.push(usedToday);
    if (recentDays.length > PLANNER_LIMITS.recentDays) recentDays.shift();
    const dayPlan: DayPlan = {
      day,
      options,
      selections,
      limitedOptions,
    };
    dayPlan.totals = calculateSelectedTotals(dayPlan);
    days.push(dayPlan);
  }

  return { targets, days, notes: [...notes] };
}
