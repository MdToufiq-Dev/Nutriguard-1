/**
 * FILE: server/engine/rules.ts
 * PIPELINE STEPS: 1 (safety), 3 (hard filters), 6 (survivor notes).
 * PURPOSE: Normalizes profiles, assesses safety, and applies non-relaxable food restrictions.
 * INPUTS: MedicalProfile, Dish, and shared foodRules data. OUTPUTS: SafetyResult and filter decisions.
 * USES LLM: NO
 * DEPENDS ON: config.ts, foodRules.ts
 */

import type { Condition, DietType, Dish, Goal, MedicalProfile, SafetyResult } from "../types.js";
import { BMI_FORMULA, BMI_THRESHOLDS, MAX_WEIGHT_CHANGE_KG_PER_WEEK, MINIMUM_ADULT_AGE_YEARS } from "./config.js";
import { ALLERGEN_FAMILIES, RESTRICTION_RULES, type RestrictionKey } from "./foodRules.js";

export interface Constraints {
  hardExcludeTags: string[];
  hardExcludeKeywords: string[];
  boostTags: string[];
  limitTags: string[];
  maxSugarPerDishG?: number;
  maxSodiumPerDishMg?: number;
  restrictionKeys: RestrictionKey[];
}

const goalTags: Partial<Record<Goal, string[]>> = {
  weight_loss: ["high_fiber", "low_gi"],
  weight_gain: ["calorie_dense", "high_protein", "complex_carb"],
  fitness: ["high_protein", "complex_carb"],
  reduce_pimples: ["low_gi", "zinc_rich", "omega3"],
};

const deficiencyTags: Record<string, string[]> = {
  iron: ["iron_rich", "vitamin_c_pairing"],
  calcium: ["calcium_rich"],
  vitamin_b12: ["vitamin_b12_rich"],
  vitamin_d: ["vitamin_d_rich"],
};

const allergenAliases: Record<string, string> = {
  milk: "dairy", lactose: "dairy", paneer: "dairy", curd: "dairy", yogurt: "dairy",
  wheat: "gluten", peanuts: "peanut", groundnut: "peanut", groundnuts: "peanut",
  "ground nut": "peanut", "ground nuts": "peanut", nuts: "tree_nut",
};

/**
 * Classify supported free-text goal wording.
 * RULE: Return only a known Goal and leave unsupported wording undefined.
 * WHY: Free text cannot introduce a new planning objective.
 * EXAMPLE: "lose fat" -> "weight_loss".
 */
export function classifyGoalText(text: string): Goal | undefined {
  const value = text.trim().toLowerCase();
  if (!value) return undefined;
  if (/\b(weight loss|lose weight|fat loss|lose fat)\b/.test(value)) return "weight_loss";
  if (/\b(weight gain|gain weight|build weight)\b/.test(value)) return "weight_gain";
  if (/\b(fitness|muscle|strength|workout)\b/.test(value)) return "fitness";
  if (/\b(skin|pimple|acne)\b/.test(value)) return "reduce_pimples";
  if (/\b(maintenance|maintain|balanced)\b/.test(value)) return "maintenance";
  return undefined;
}

/**
 * Resolve the effective goal under safety overrides.
 * RULE: Kidney disease and postpartum/breastfeeding always force maintenance.
 * WHY: Deficit planning is inappropriate when clinical energy or fluid needs dominate.
 * EXAMPLE: weight_loss + kidney_disease -> maintenance.
 */
export function effectiveGoal(profile: MedicalProfile): Goal {
  const requestedGoal = (profile.goalNotes && classifyGoalText(profile.goalNotes)) || profile.goal;
  return profile.conditions.includes("kidney_disease") || profile.conditions.includes("postpartum_breastfeeding") ? "maintenance" : requestedGoal;
}

/**
 * Normalize user-entered food terms.
 * RULE: Map aliases to canonical allergen families and remove surrounding whitespace.
 * WHY: The same restriction must match regardless of spelling or capitalization.
 * EXAMPLE: "Groundnuts" -> "peanut".
 */
export function normalizeFoodTerm(value: string): string {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, " ");
  return allergenAliases[normalized] ?? normalized.replace(/\bground\s*nuts?\b/g, "peanut").replace(/\bpeanuts?\b/g, "peanut");
}

/**
 * Normalize a profile without changing its intent.
 * RULE: Deduplicate and canonicalize food terms and trim goal notes.
 * WHY: Filter decisions must be deterministic and consistent.
 * EXAMPLE: ["PEANUTS", "groundnut"] -> ["peanut"].
 */
export function normalizeProfile(profile: MedicalProfile): MedicalProfile {
  const normalizeList = (values: string[]) => [...new Set(values.map(normalizeFoodTerm).filter(Boolean))];
  return { ...profile, allergies: normalizeList(profile.allergies), intolerances: normalizeList(profile.intolerances), dislikes: normalizeList(profile.dislikes), goalNotes: profile.goalNotes?.trim().toLowerCase() };
}

/**
 * Match a whole word with simple plural tolerance.
 * RULE: Never use substring matching; empty terms never match.
 * WHY: "pea" must not match "peanut", and "nut" must not match "coconut".
 * EXAMPLE: containsWord("peanut", "pea") -> false; containsWord("peas", "pea") -> true.
 */
export function containsWord(haystack: string, term: string): boolean {
  const normalizedTerm = term.trim().toLowerCase();
  if (!normalizedTerm) return false;
  const escaped = normalizedTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\s|[^a-z])${escaped}(?:s|es)?(?=$|\\s|[^a-z])`, "i").test(haystack.toLowerCase());
}

function isDietCompatible(dish: Dish, diet: DietType): boolean {
  if (diet === "non_vegetarian") return true;
  if (diet === "vegetarian") return dish.dietType === "vegetarian" || dish.dietType === "vegan";
  if (diet === "eggetarian") return dish.dietType !== "non_vegetarian";
  return dish.dietType === "vegan";
}

function restrictionKeysFor(profile: MedicalProfile): RestrictionKey[] {
  return profile.conditions.filter((condition) => condition in RESTRICTION_RULES) as RestrictionKey[];
}

/**
 * Assess hard safety state and condition banners.
 * RULE: Block minors, eating-disorder history, unapproved pregnancy, unsafe BMI goals, and excessive rates.
 * WHY: These cases need qualified individualized care before automated planning.
 * EXAMPLE: underweight + weight_loss -> blocked.
 * INVARIANT: No later planner step may override a blocked result.
 */
export function assessSafety(profile: MedicalProfile): SafetyResult & { bmi: number } {
  const reasons: string[] = [];
  const warnings: string[] = [];
  const bmi = profile.weightKg / (profile.heightCm / BMI_FORMULA.centimetersPerMeter) ** BMI_FORMULA.heightExponent;
  if (profile.ageYears < MINIMUM_ADULT_AGE_YEARS) reasons.push("This planner is intended for adults 18 and older.");
  if (profile.eatingDisorderHistory) reasons.push("A personalized meal plan is not appropriate with a history of an eating disorder.");
  if (profile.pregnant && !profile.clinicianApprovedPregnancy) reasons.push("Pregnancy requires individualized guidance from a qualified clinician.");
  const requestedGoal = (profile.goalNotes && classifyGoalText(profile.goalNotes)) || profile.goal;
  if (requestedGoal === "weight_loss" && bmi < BMI_THRESHOLDS.underweight) reasons.push("Weight-loss planning is not available when BMI is below the underweight range.");
  if ((profile.goalRateKgPerWeek ?? 0) > MAX_WEIGHT_CHANGE_KG_PER_WEEK) reasons.push("The requested rate of weight change is outside this planner's supported range.");
  if (profile.goalNotes?.trim() && !classifyGoalText(profile.goalNotes)) warnings.push("Your additional goal text is not supported yet; the selected goal menu option is used.");
  if (profile.pregnant && profile.clinicianApprovedPregnancy) warnings.push("Pregnancy is selected. Follow your clinician's individualized guidance.");
  const restrictionKeys = restrictionKeysFor(profile);
  const banners = restrictionKeys.map((key) => RESTRICTION_RULES[key].banner).filter((banner): banner is string => Boolean(banner));
  for (const key of restrictionKeys) warnings.push(RESTRICTION_RULES[key].why);
  if (profile.conditions.includes("kidney_disease") && !profile.clinicianLimits?.trim()) warnings.push("Add your clinician-provided kidney limits before relying on food choices.");
  if (effectiveGoal(profile) === "weight_gain" && bmi >= BMI_THRESHOLDS.normalUpperExclusive) warnings.push("Weight gain with this BMI may not be appropriate; discuss your goal with a clinician.");
  if (effectiveGoal(profile) === "weight_loss" && bmi >= BMI_THRESHOLDS.underweight && bmi < BMI_THRESHOLDS.normalUpperExclusive) warnings.push("Weight loss at this BMI may not be appropriate; discuss your goal with a clinician.");
  const status = reasons.length ? "blocked" : profile.pregnant || restrictionKeys.length ? "restricted" : "ok";
  return { status, warnings, reasons, bmi: Number(bmi.toFixed(BMI_FORMULA.displayDecimalPlaces)), restrictionKeys, banners };
}

/**
 * Build hard and soft constraints from the shared restriction table.
 * RULE: Condition exclusions are unioned; only dislikes remain soft.
 * WHY: Safety filters must never be relaxed during scoring or fallback.
 * EXAMPLE: diabetes + hypertension combines both keyword/tag sets and the tightest caps.
 */
export function buildConstraints(profile: MedicalProfile): Constraints {
  const restrictionKeys = restrictionKeysFor(profile);
  const rules = restrictionKeys.map((key) => RESTRICTION_RULES[key]);
  const sugarCaps = rules.map((rule) => rule.caps?.maxSugarPerDishG).filter((value): value is number => value !== undefined);
  const sodiumCaps = rules.map((rule) => rule.caps?.maxSodiumPerDishMg).filter((value): value is number => value !== undefined);
  return {
    hardExcludeTags: [...new Set(rules.flatMap((rule) => rule.excludedTags))],
    hardExcludeKeywords: [...new Set(rules.flatMap((rule) => rule.excludedKeywords))],
    boostTags: [...new Set([...(goalTags[effectiveGoal(profile)] ?? []), ...restrictionKeys.flatMap((key) => key === "hypertension" ? ["low_sodium"] : []), ...profile.deficiencies.flatMap((deficiency) => deficiencyTags[deficiency] ?? [])])],
    limitTags: [],
    maxSugarPerDishG: sugarCaps.length ? Math.min(...sugarCaps) : undefined,
    maxSodiumPerDishMg: sodiumCaps.length ? Math.min(...sodiumCaps) : undefined,
    restrictionKeys,
  };
}

/**
 * Apply the non-relaxable dish gate.
 * RULE: allergen/intolerance, diet, condition tags/keywords/caps, then optional dislikes; no region logic.
 * WHY: Region is a planner ladder concern, while safety exclusions are universal.
 * EXAMPLE: a peanut ingredient is rejected even when dislike relaxation is enabled.
 * INVARIANT: Safety exclusions can never be restored by fallback logic.
 */
export function isDishAllowed(dish: Dish, profile: MedicalProfile, constraints: Constraints, relaxSoftRules = false): boolean {
  const dishText = [dish.name, ...dish.ingredients.map((item) => item.name)].join(" ");
  const normalizedAllergens = [...profile.allergies, ...profile.intolerances].flatMap((term) => ALLERGEN_FAMILIES[normalizeFoodTerm(term)] ?? [normalizeFoodTerm(term)]);
  // STEP 4: Allergens and intolerances are the first hard gate and are never relaxed.
  if (dish.allergens.some((allergen) => normalizedAllergens.some((term) => containsWord(allergen, term)))) return false;
  if (normalizedAllergens.some((term) => containsWord(dishText, term))) return false;
  // STEP 4: Diet compatibility is the second hard gate and is never relaxed.
  if (!isDietCompatible(dish, profile.dietType)) return false;
  if (constraints.hardExcludeTags.some((tag) => dish.tags.includes(tag))) return false;
  if (constraints.hardExcludeKeywords.some((term) => containsWord(dishText, term))) return false;
  if (constraints.maxSugarPerDishG !== undefined && dish.nutrients.sugars_g > constraints.maxSugarPerDishG) return false;
  if (constraints.maxSodiumPerDishMg !== undefined && dish.nutrients.sodium_mg > constraints.maxSodiumPerDishMg) return false;
  if (!relaxSoftRules && profile.dislikes.some((term) => containsWord(dishText, term))) return false;
  return true;
}
