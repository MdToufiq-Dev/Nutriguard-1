import type { BodyMetrics, MedicalProfile, Slot, Targets } from "../types.js";
import { effectiveGoal } from "./rules.js";
/**
 * FILE: server/engine/targets.ts
 * PIPELINE STEPS: 2 (energy and macro targets).
 * PURPOSE: Calculates deterministic body metrics, calorie targets, macros, sodium, water, and slot budgets.
 * INPUTS: MedicalProfile. OUTPUTS: BodyMetrics and Targets.
 * USES LLM: NO
 * DEPENDS ON: config.ts, rules.ts
 */

import {
  ACTIVITY_FACTORS,
  BMI_FORMULA,
  BMI_THRESHOLDS,
  BMR_FORMULA,
  BMI_SCREENING_LABEL,
  CALORIE_TARGETS,
  MACRO_ENERGY_FACTORS,
  MINIMUM_ADULT_AGE_YEARS,
  PROTEIN_BUDGET_LIMITS,
  PROTEIN_G_PER_KG,
  PROTEIN_SLOT_SPLIT,
  SLOT_BUDGET,
  SODIUM_LIMITS_MG,
  WATER_ML_PER_KG,
} from "./config.js";

export function calculateBodyMetrics(profile: MedicalProfile): BodyMetrics {
  const goal = effectiveGoal(profile);
  const bmr =
    BMR_FORMULA.weightCoefficient * profile.weightKg +
    BMR_FORMULA.heightCoefficient * profile.heightCm -
    BMR_FORMULA.ageCoefficient * profile.ageYears +
    (profile.sex === "male" ? BMR_FORMULA.maleOffset : BMR_FORMULA.femaleOffset);
  const tdee = bmr * ACTIVITY_FACTORS[profile.activityLevel];
  const bmi =
    profile.weightKg /
    (profile.heightCm / BMI_FORMULA.centimetersPerMeter) ** BMI_FORMULA.heightExponent;
  const adjustment =
    goal === "weight_loss"
      ? CALORIE_TARGETS.weightLossAdjustment
      : goal === "weight_gain"
        ? CALORIE_TARGETS.weightGainAdjustment
        : 0;
  const calorieFloor =
    profile.sex === "female" ? CALORIE_TARGETS.femaleMinimum : CALORIE_TARGETS.maleMinimum;
  const unconstrainedCalories = tdee + adjustment;
  const bmiCategoryBase =
    profile.ageYears < MINIMUM_ADULT_AGE_YEARS
      ? "Adult BMI categories are not used under 18"
      : bmi < BMI_THRESHOLDS.underweight
        ? "Underweight"
        : bmi < BMI_THRESHOLDS.normalUpperExclusive
          ? "Healthy weight range"
          : bmi < BMI_THRESHOLDS.overweightUpperExclusive
            ? "Overweight"
            : "Obesity range";
  const bmiCategory = `${bmiCategoryBase} — ${BMI_SCREENING_LABEL}`;
  return {
    bmi:
      profile.ageYears < MINIMUM_ADULT_AGE_YEARS
        ? null
        : Number(bmi.toFixed(BMI_FORMULA.displayDecimalPlaces)),
    bmiCategory,
    bmrKcal: Math.round(bmr),
    tdeeKcal: Math.round(tdee),
    recommendedKcal: Math.round(Math.max(calorieFloor, unconstrainedCalories)),
    calorieFloorApplied: unconstrainedCalories < calorieFloor,
  };
}

export function calculateTargets(profile: MedicalProfile): Targets {
  const bodyMetrics = calculateBodyMetrics(profile);
  const goal = effectiveGoal(profile);
  const calories = bodyMetrics.recommendedKcal;
  const kidneyMode = profile.conditions.includes("kidney_disease");
  const workoutType = profile.workoutType ?? "none";
  const configuredProteinFactor = PROTEIN_G_PER_KG[goal][workoutType];
  const proteinFactor = profile.ageYears >= PROTEIN_BUDGET_LIMITS.minimumAgeYears
    ? Math.max(configuredProteinFactor, PROTEIN_BUDGET_LIMITS.olderAdultMinimumPerKg)
    : configuredProteinFactor;
  const uncappedProtein = Math.min(
    profile.weightKg * proteinFactor,
    profile.weightKg * PROTEIN_BUDGET_LIMITS.maximumPerKg,
  );
  const minimumProtein = calories * PROTEIN_BUDGET_LIMITS.minimumKcalFraction /
    MACRO_ENERGY_FACTORS.proteinKcalPerGram;
  const maximumProtein = calories * PROTEIN_BUDGET_LIMITS.maximumKcalFraction /
    MACRO_ENERGY_FACTORS.proteinKcalPerGram;
  const protein = kidneyMode ? null : Math.round(Math.min(maximumProtein, Math.max(minimumProtein, uncappedProtein)));
  const proteinBudget = protein === null ? null : {
    dailyG: protein,
    perKg: Number((protein / profile.weightKg).toFixed(2)),
    pctKcal: Number(((protein * MACRO_ENERGY_FACTORS.proteinKcalPerGram / calories) * 100).toFixed(1)),
    perSlotG: Object.fromEntries(
      (Object.keys(PROTEIN_SLOT_SPLIT) as Slot[]).map((slot) => [slot, Number((protein * PROTEIN_SLOT_SPLIT[slot]).toFixed(1))]),
    ) as Record<Slot, number>,
  };
  const fat = Math.round(
    (calories * MACRO_ENERGY_FACTORS.fatCalorieFraction) /
      MACRO_ENERGY_FACTORS.fatKcalPerGram,
  );
  const carbs = Math.round(
    (calories -
      fat * MACRO_ENERGY_FACTORS.fatKcalPerGram -
      (protein ?? 0) * MACRO_ENERGY_FACTORS.proteinKcalPerGram) /
      MACRO_ENERGY_FACTORS.carbohydrateKcalPerGram,
  );
  const waterMl =
    kidneyMode
      ? null
      : Math.round(
          profile.weightKg *
            (profile.activityLevel === "high"
              ? WATER_ML_PER_KG.highActivity
              : WATER_ML_PER_KG.standardActivity),
        );
  const sodiumMg =
    kidneyMode
      ? null
      : profile.conditions.includes("hypertension")
        ? SODIUM_LIMITS_MG.hypertension
        : SODIUM_LIMITS_MG.standard;

  const slotFractions: Record<Slot, number> = {
    drink: SLOT_BUDGET.drinkFraction,
    fruit: SLOT_BUDGET.fruitFraction,
    breakfast: (1 - SLOT_BUDGET.drinkFraction - SLOT_BUDGET.fruitFraction) * SLOT_BUDGET.mainMealSplit.breakfast,
    lunch: (1 - SLOT_BUDGET.drinkFraction - SLOT_BUDGET.fruitFraction) * SLOT_BUDGET.mainMealSplit.lunch,
    dinner: (1 - SLOT_BUDGET.drinkFraction - SLOT_BUDGET.fruitFraction) * SLOT_BUDGET.mainMealSplit.dinner,
  };
  const slots = Object.fromEntries(
    (Object.keys(slotFractions) as Slot[]).map((slot) => [
      slot,
      {
        kcal: Math.round(calories * slotFractions[slot]),
        protein_g:
          proteinBudget === null ? null : proteinBudget.perSlotG[slot],
        sodium_mg:
          sodiumMg === null ? null : Math.round(sodiumMg * slotFractions[slot]),
      },
    ] as const),
  ) as Targets["slots"];

  return {
    calories,
    protein_g: protein,
    carbs_g: Math.max(0, carbs),
    fat_g: fat,
    waterMl,
    sodiumMg,
    slots,
    proteinBudget,
  };
}
