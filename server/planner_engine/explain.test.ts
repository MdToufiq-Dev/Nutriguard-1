import test from "node:test";
import assert from "node:assert/strict";
import type { Dish, MedicalProfile } from "../types.js";
import { buildConstraints } from "./rules.js";
import { makeDishOption } from "./explain.js";

const profile: MedicalProfile = {
  ageYears: 30,
  sex: "female",
  weightKg: 65,
  heightCm: 165,
  activityLevel: "moderate",
  goal: "fitness",
  dietType: "vegan",
  region: "north",
  allergies: [],
  intolerances: [],
  dislikes: [],
  conditions: [],
  deficiencies: ["iron"],
  pregnant: false,
  eatingDisorderHistory: false,
  clinicianApprovedPregnancy: false,
};

const dish: Dish = {
  id: "test-dish",
  name: "Lentil bowl",
  slot: "lunch",
  region: ["north"],
  dietType: "vegan",
  mainIngredient: "lentils",
  nutrients: {
    kcal: 400,
    protein_g: 20,
    carbs_g: 50,
    sugars_g: 4,
    fat_g: 8,
    fiber_g: 10,
    sodium_mg: 200,
  },
  tags: ["high_protein", "iron_rich"],
  allergens: [],
  ingredients: [
    { name: "Lentils", quantity: 100, unit: "g", category: "Pulses" },
    { name: "Spinach", quantity: 30, unit: "g", category: "Produce" },
  ],
  steps: ["Cook the lentils.", "Add spinach."],
};

test("explanation uses dish facts and matched tags without inventing a video ID", () => {
  const option = makeDishOption(dish, 1.5, 0.8, profile, buildConstraints(profile));
  assert.match(option.whatIsPresent, /600 kcal/);
  assert.match(option.whatIsPresent, /30 g protein/);
  assert.match(option.whatIsPresent, /Lentils, Spinach/);
  assert.ok(option.whySuitable.some((reason) => reason.includes("contributes iron")));
  assert.equal(
    option.youtubeUrl,
    "https://www.youtube.com/results?search_query=Lentil%20bowl%20north%20recipe",
  );
});

test("a curated video ID is linked exactly and nutrients scale deterministically", () => {
  const option = makeDishOption(
    { ...dish, videoId: "curated-id" },
    0.5,
    0.8,
    profile,
    buildConstraints(profile),
  );
  assert.equal(option.youtubeUrl, "https://www.youtube.com/watch?v=curated-id");
  assert.equal(option.nutrients.protein_g, 10);
  assert.equal(option.nutrients.kcal, 200);
});
