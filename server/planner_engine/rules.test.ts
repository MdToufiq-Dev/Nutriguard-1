import test from "node:test";
import assert from "node:assert/strict";
import type { Dish, MedicalProfile } from "../types.js";
import { assessSafety, buildConstraints, isDishAllowed, normalizeProfile } from "./rules.js";

const profile: MedicalProfile = {
  ageYears: 30,
  sex: "female",
  weightKg: 65,
  heightCm: 165,
  activityLevel: "moderate",
  goal: "maintenance",
  dietType: "vegan",
  region: "north",
  allergies: [],
  intolerances: [],
  dislikes: [],
  conditions: [],
  deficiencies: [],
  pregnant: false,
  eatingDisorderHistory: false,
  clinicianApprovedPregnancy: false,
};

const dish: Dish = {
  id: "regional-lentils",
  name: "Regional lentils",
  slot: "lunch",
  region: ["north"],
  dietType: "vegan",
  mainIngredient: "lentils",
  nutrients: {
    kcal: 400,
    protein_g: 18,
    carbs_g: 55,
    sugars_g: 3,
    fat_g: 8,
    fiber_g: 9,
    sodium_mg: 250,
  },
  tags: ["low_gi"],
  allergens: [],
  ingredients: [{ name: "Lentils", quantity: 100, unit: "g", category: "Pulses" }],
  steps: ["Cook the lentils."],
};

test("safety checks block minors and weight-loss plans below adult BMI range", () => {
  assert.equal(assessSafety({ ...profile, ageYears: 17 }).status, "blocked");
  assert.equal(
    assessSafety({ ...profile, weightKg: 44, goal: "weight_loss" }).status,
    "blocked",
  );
  assert.equal(assessSafety(profile).status, "ok");
});

test("allergies stay hard excludes while region selection remains in the planner", () => {
  const nutDish: Dish = { ...dish, allergens: ["peanut"] };
  const allergyProfile = { ...profile, allergies: ["peanuts"] };
  assert.equal(isDishAllowed(nutDish, allergyProfile, buildConstraints(allergyProfile), true), false);
  assert.equal(isDishAllowed(dish, { ...profile, region: "west" }, buildConstraints(profile), true), true);
  assert.equal(
    isDishAllowed({ ...dish, region: ["all"] }, { ...profile, region: "west" }, buildConstraints(profile)),
    true,
  );
});

test("kidney constraints omit potassium and phosphorus dishes", () => {
  const kidneyProfile: MedicalProfile = { ...profile, conditions: ["kidney_disease"] };
  const kidneyDish = { ...dish, tags: ["high_potassium"] };
  assert.equal(isDishAllowed(kidneyDish, kidneyProfile, buildConstraints(kidneyProfile)), false);
  assert.equal(assessSafety(kidneyProfile).status, "restricted");
});

test("safety blocks unapproved pregnancy and excessive requested weight change", () => {
  assert.equal(assessSafety({ ...profile, pregnant: true }).status, "blocked");
  assert.equal(
    assessSafety({ ...profile, pregnant: true, clinicianApprovedPregnancy: true }).status,
    "restricted",
  );
  assert.equal(assessSafety({ ...profile, goalRateKgPerWeek: 1.1 }).status, "blocked");
});

test("profile food terms are normalized and groundnut aliases match peanut allergens", () => {
  const normalized = normalizeProfile({
    ...profile,
    allergies: [" Groundnuts ", "PEANUTS"],
    intolerances: [" Lactose "],
    dislikes: [" Mushrooms "],
  });
  assert.deepEqual(normalized.allergies, ["peanut"]);
  assert.deepEqual(normalized.intolerances, ["dairy"]);
  assert.deepEqual(normalized.dislikes, ["mushrooms"]);

  const allergyProfile = { ...profile, allergies: ["groundnut"] };
  assert.equal(
    isDishAllowed(
      { ...dish, ingredients: [{ ...dish.ingredients[0]!, name: "Groundnut flour" }] },
      allergyProfile,
      buildConstraints(allergyProfile),
    ),
    false,
  );
});
