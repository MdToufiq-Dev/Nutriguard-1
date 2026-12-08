import test from "node:test";
import assert from "node:assert/strict";
import type { MedicalProfile } from "../types.js";
import { assessSafety } from "./rules.js";
import { calculateBodyMetrics, calculateTargets } from "./targets.js";

const profile: MedicalProfile = {
  ageYears: 30,
  sex: "female",
  weightKg: 65,
  heightCm: 165,
  activityLevel: "moderate",
  goal: "maintenance",
  dietType: "vegetarian",
  region: "all",
  allergies: [],
  intolerances: [],
  dislikes: [],
  conditions: [],
  deficiencies: [],
  pregnant: false,
  eatingDisorderHistory: false,
  clinicianApprovedPregnancy: false,
};

test("body metrics report BMI category, BMR, TDEE, and goal-adjusted energy reference", () => {
  const metrics = calculateBodyMetrics(profile);
  assert.equal(metrics.bmi, 23.9);
  assert.match(metrics.bmiCategory, /^Overweight .*screening guide, not a diagnosis$/);
  assert.equal(metrics.bmrKcal, 1370);
  assert.equal(metrics.tdeeKcal, 2124);
  assert.equal(metrics.recommendedKcal, 2124);

  const weightLoss = calculateBodyMetrics({ ...profile, goal: "weight_loss" });
  assert.equal(weightLoss.recommendedKcal, 1724);
  assert.equal(weightLoss.calorieFloorApplied, false);
});

test("kidney mode does not produce protein or fluid targets", () => {
  const targets = calculateTargets({ ...profile, conditions: ["kidney_disease"] });
  assert.equal(targets.protein_g, null);
  assert.equal(targets.waterMl, null);
  assert.equal(targets.slots.breakfast.protein_g, null);
});

test("adult BMI category is not shown for minors", () => {
  assert.equal(calculateBodyMetrics({ ...profile, ageYears: 17 }).bmi, null);
});

test("targets apply reviewed goal macros, sodium cap and calorie floors", () => {
  const lossTargets = calculateTargets({ ...profile, goal: "weight_loss" });
  assert.equal(lossTargets.protein_g, 78);
  assert.equal(lossTargets.sodiumMg, 2300);

  const hypertensionTargets = calculateTargets({
    ...profile,
    conditions: ["hypertension"],
  });
  assert.equal(hypertensionTargets.sodiumMg, 2000);
  assert.equal(hypertensionTargets.slots.breakfast.sodium_mg, 534);

  const normalBmiProfile = { ...profile, weightKg: 60, goal: "weight_loss" as const };
  const normalBmiMetrics = calculateBodyMetrics(normalBmiProfile);
  assert.equal(normalBmiMetrics.recommendedKcal, normalBmiMetrics.tdeeKcal - 400);
  assert.equal(assessSafety(normalBmiProfile).warnings.length > 0, true);

  const floorMetrics = calculateBodyMetrics({
    ...profile,
    ageYears: 120,
    sex: "female",
    weightKg: 25,
    heightCm: 100,
    activityLevel: "sedentary",
    goal: "weight_loss",
  });
  assert.equal(floorMetrics.recommendedKcal, 1200);
  assert.equal(floorMetrics.calorieFloorApplied, true);

  const maleFloorMetrics = calculateBodyMetrics({
    ...profile,
    ageYears: 120,
    sex: "male",
    weightKg: 25,
    heightCm: 100,
    activityLevel: "sedentary",
    goal: "weight_loss",
  });
  assert.equal(maleFloorMetrics.recommendedKcal, 1500);
});
