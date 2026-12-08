/**
 * FILE: server/engine/config.ts
 * PIPELINE STEPS: 2 (targets), 5 (portion + score + solver), 6 (notes).
 * PURPOSE: Centralizes every numeric threshold, fraction, weight, and planner limit.
 * INPUTS: None. OUTPUTS: Named immutable configuration values.
 * USES LLM: NO
 * DEPENDS ON: None
 */

// REVIEW: dietitian
export const PROFILE_INPUT_LIMITS = {
  ageYears: { min: 0, max: 120 },
  heightCm: { min: 100, max: 250 },
  weightKg: { min: 25, max: 300 },
} as const;

// REVIEW: dietitian
export const BMI_THRESHOLDS = {
  underweight: 18.5,
  normalUpperExclusive: 23,
  overweightUpperExclusive: 25,
} as const;

// REVIEW: dietitian
export const BMI_FORMULA = {
  centimetersPerMeter: 100,
  heightExponent: 2,
  displayDecimalPlaces: 1,
} as const;

// REVIEW: dietitian
export const MINIMUM_ADULT_AGE_YEARS = 18;

// REVIEW: dietitian
export const MAX_WEIGHT_CHANGE_KG_PER_WEEK = 1;

// REVIEW: dietitian
export const BMR_FORMULA = {
  weightCoefficient: 10,
  heightCoefficient: 6.25,
  ageCoefficient: 5,
  maleOffset: 5,
  femaleOffset: -161,
} as const;

// REVIEW: dietitian
export const ACTIVITY_FACTORS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  high: 1.725,
} as const;

// REVIEW: dietitian
export const CALORIE_TARGETS = {
  weightLossAdjustment: -400,
  weightGainAdjustment: 300,
  femaleMinimum: 1200,
  maleMinimum: 1500,
} as const;

export const BMI_SCREENING_LABEL = "screening guide, not a diagnosis";

// REVIEW: dietitian
// REVIEW: dietitian
export const PROTEIN_G_PER_KG = {
  weight_loss: { none: 1.2, cardio: 1.4, strength: 1.8, mixed: 1.8 },
  maintenance: { none: 1.0, cardio: 1.2, strength: 1.6, mixed: 1.6 },
  weight_gain: { none: 1.4, cardio: 1.5, strength: 1.8, mixed: 1.8 },
  fitness: { none: 1.2, cardio: 1.4, strength: 1.8, mixed: 1.8 },
  reduce_pimples: { none: 1.0, cardio: 1.2, strength: 1.6, mixed: 1.6 },
} as const;

// REVIEW: dietitian
export const PROTEIN_SLOT_SPLIT = {
  drink: 0,
  fruit: 0.08,
  breakfast: 0.27,
  lunch: 0.35,
  dinner: 0.30,
} as const;

// REVIEW: dietitian
export const PROTEIN_BUDGET_LIMITS = {
  minimumAgeYears: 65,
  olderAdultMinimumPerKg: 1.2,
  minimumKcalFraction: 0.10,
  maximumKcalFraction: 0.35,
  maximumPerKg: 2.0,
  dailyMinimumFraction: 0.90,
  dailySoftMaximumFraction: 1.40,
} as const;

// REVIEW: dietitian
export const GENERATED_RECIPE_LIMITS = {
  minimumIngredientGrams: 1,
  maximumIngredientGrams: 600,
  drinkMinimumKcal: 1,
  drinkMaximumKcal: 150,
  fruitMinimumKcal: 40,
  fruitMaximumKcal: 350,
  otherMaximumKcal: 1200,
  highSodiumMg: 500,
  lowSodiumMg: 140,
  highSugarG: 10,
  highFiberG: 5,
  highProteinG: 15,
  calorieDenseKcal: 400,
} as const;

// REVIEW: dietitian
export const MACRO_ENERGY_FACTORS = {
  proteinKcalPerGram: 4,
  carbohydrateKcalPerGram: 4,
  fatKcalPerGram: 9,
  fatCalorieFraction: 0.275,
} as const;

export const NUMERIC_GUARDS = {
  minimumRatioDenominator: 1,
  minimumScore: 0,
  maximumFitScore: 1,
} as const;

export const DEFAULT_SERVING_MULTIPLIER = 1;

// REVIEW: dietitian
export const SODIUM_LIMITS_MG = {
  standard: 2300,
  hypertension: 2000,
} as const;

// REVIEW: dietitian
export const WATER_ML_PER_KG = {
  standardActivity: 30,
  highActivity: 35,
} as const;

// REVIEW: dietitian
// REVIEW: dietitian
// STEP 2: Drink and fruit are fixed reference shares; the remaining energy is split across meals.
export const SLOT_BUDGET = {
  drinkFraction: 0.02,
  fruitFraction: 0.09,
  mainMealSplit: { breakfast: 0.30, lunch: 0.40, dinner: 0.30 },
} as const;

// REVIEW: dietitian
// STEP 5: Portions stay within realistic bounds; drinks are always one serving.
export const PORTION_BOUNDS = {
  drink: { min: 1.0, max: 1.0 },
  fruit: { min: 0.8, max: 1.2 },
  breakfast: { min: 0.75, max: 1.25 },
  lunch: { min: 0.75, max: 1.25 },
  dinner: { min: 0.75, max: 1.25 },
} as const;

// REVIEW: dietitian
export const DIABETES_LIMITS = {
  maxSugarPerDishG: 10,
  maxCarbCalorieFractionDaily: 0.5,
  perMealCarbOvershoot: 1.15,
} as const;

// REVIEW: dietitian
export const HYPERTENSION_LIMITS = {
  maxSodiumPerDishFractionOfCap: 0.35,
} as const;

// REVIEW: dietitian
export const CALORIE_RULES_BY_GOAL = {
  weight_gain: { minFraction: 1.0, maxFraction: 1.1 },
  weight_loss: { minFraction: 0.95, maxFraction: 1.05 },
  default: { minFraction: 0.95, maxFraction: 1.05 },
} as const;

// REVIEW: dietitian — Tier C is forbidden until the catalog has an explicitly approved mapping.
export const STRICT_REGION_MODE = true;

export const EXPLAIN_LIMITS_EXTRA = {
  maxDeficiencyExamplesPerNote: 5,
} as const;

// REVIEW: dietitian
export const NUTRIENT_ROUNDING = {
  decimalPlaces: 1,
} as const;

// REVIEW: dietitian
export const PLANNER_LIMITS = {
  minimumOptions: 4,
  preferredMinimumOptions: 3,
  maximumOptions: 4,
  slotCalorieTolerance: 0.05,
  dailyCalorieTolerance: 0.05,
  recentDays: 2,
} as const;

// REVIEW: dietitian
export const REGION_TIER_BONUS = {
  local: 1,
  panIndian: 0.6,
} as const;

// REVIEW: dietitian
export const PLANNER_SCORE_WEIGHTS = {
  calorieFit: 0.6,
  proteinFit: 0.2,
  matchingTag: 0.08,
  limitTagPenalty: 0.2,
  sodiumFractionPenalty: 0.2,
  region: 0.08,
  recentUsePenalty: 0.18,
  calorieViolation: 1,
  proteinViolation: 1,
  sodiumViolation: 1,
} as const;

// REVIEW: dietitian
export const PROTEIN_CONSTRAINED_GOALS = ["weight_loss", "weight_gain"] as const;

export const EXPLANATION_LIMITS = {
  keyIngredients: 3,
} as const;

export const WELLNESS_DISCLAIMER =
  "NutriGuard provides general wellness information only. It does not diagnose, treat, or replace advice from a qualified healthcare professional.";
