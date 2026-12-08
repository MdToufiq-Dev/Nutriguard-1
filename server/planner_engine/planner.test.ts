import test from "node:test";
import assert from "node:assert/strict";
import type { Dish, MedicalProfile } from "../types.js";
import { loadCatalog } from "../data/catalog.js";
import { calculateTargets } from "./targets.js";
import { calculateSelectedTotals, generatePlan } from "./planner.js";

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

function dish(
  id: string,
  slot: Dish["slot"],
  region: string[],
  mainIngredient: string,
  kcal: number,
  protein_g = 20,
): Dish {
  return {
    id,
    name: id,
    slot,
    region,
    dietType: "vegan",
    mainIngredient,
    nutrients: {
      kcal,
      protein_g,
      carbs_g: 40,
      sugars_g: 2,
      fat_g: 10,
      fiber_g: 5,
      sodium_mg: 100,
    },
    tags: [],
    allergens: [],
    ingredients: [{ name: mainIngredient, quantity: 100, unit: "g", category: "Test" }],
    steps: ["Prepare."],
  };
}

function catalog(): Dish[] {
  return [
    dish("drink-one", "drink", ["all"], "citrus", 20, 1),
    dish("breakfast-north", "breakfast", ["north"], "lentils", 330),
    dish("breakfast-pan", "breakfast", ["all"], "oats", 330, 15),
    dish("breakfast-west", "breakfast", ["west"], "millet", 330),
    dish("lunch", "lunch", ["all"], "rice", 470),
    dish("fruit", "fruit", ["all"], "apple", 95, 1),
    dish("dinner", "dinner", ["all"], "beans", 410),
    dish("unsafe", "breakfast", ["north"], "peanut", 330),
  ];
}

test("planner uses local and pan-Indian options only", () => {
  const plan = generatePlan(profile, 1, calculateTargets(profile), catalog());
  const breakfast = plan.days[0]!.options.breakfast.map((option) => option.dishId);
  assert.equal(breakfast[0], "breakfast-north");
  assert.ok(breakfast.includes("breakfast-pan"));
  assert.equal(breakfast.includes("breakfast-west"), false);
});

test("unmatched foreign regions still receive safe universal morning drinks", async () => {
  const foreignProfile = { ...profile, region: "South Korea, Seoul, Seoul", goal: "weight_loss" as const };
  const plan = generatePlan(foreignProfile, 1, calculateTargets(foreignProfile), await loadCatalog());
  const drinks = plan.days[0]!.options.drink;
  assert.ok(drinks.length > 0);
  assert.ok(drinks.every((option) => option.dish.slot === "drink"));
  assert.ok(drinks.every((option) => option.tier === "panIndian"));
  assert.ok(drinks.some((option) => option.dish.tags.includes("low_gi") || option.dish.tags.includes("high_fiber")));
  assert.ok(plan.days[0]!.options.breakfast.length > 0);
  assert.ok(plan.days[0]!.options.lunch.length > 0);
  assert.ok(plan.days[0]!.options.dinner.length > 0);
  assert.ok(plan.days[0]!.options.dinner.every((option) => option.tier === "panIndian"));
});

test("planner never relaxes allergy exclusions and produces deterministic selected totals", () => {
  const allergyProfile = { ...profile, allergies: ["peanut"] };
  const dishes = catalog();
  const first = generatePlan(allergyProfile, 2, calculateTargets(allergyProfile), dishes);
  const second = generatePlan(allergyProfile, 2, calculateTargets(allergyProfile), dishes);
  assert.deepEqual(first, second);

  for (const day of first.days) {
    assert.ok(day.options.breakfast.every((option) => option.dishId !== "unsafe"));
    const selected = Object.values(day.selections).filter(Boolean);
    const selectedTotals = Object.values(day.options)
      .flat()
      .filter((option) => selected.includes(option.dishId))
      .reduce((sum, option) => sum + option.nutrients.kcal, 0);
    assert.equal(day.totals?.kcal, Math.round(selectedTotals));
  }
});

test("shared totals helper updates after a user selects another dish", () => {
  const plan = generatePlan(profile, 1, calculateTargets(profile), catalog());
  const day = plan.days[0]!;
  const original = calculateSelectedTotals(day);
  const selectedBreakfast = day.options.breakfast.find(
    (option) => option.dishId === day.selections.breakfast,
  );
  assert.ok(selectedBreakfast);
  const alternative = day.options.breakfast.find(
    (option) =>
      option.dishId !== day.selections.breakfast &&
      option.nutrients.protein_g !== selectedBreakfast.nutrients.protein_g,
  );
  assert.ok(alternative);

  const changedDay = {
    ...day,
    selections: { ...day.selections, breakfast: alternative.dishId },
  };
  const changedTotals = calculateSelectedTotals(changedDay);
  assert.equal(changedTotals.kcal, Math.round(
    Object.values(changedDay.options)
      .flat()
      .filter((option) => Object.values(changedDay.selections).includes(option.dishId))
      .reduce((sum, option) => sum + option.nutrients.kcal, 0),
  ));
  assert.notDeepEqual(changedTotals, original);
});

test("curated catalog yields selected options in every slot and warns for an infeasible target", async () => {
  const dishes = await loadCatalog();
  const targets = calculateTargets(profile);
  const plan = generatePlan(profile, 1, targets, dishes);
  const day = plan.days[0]!;
  for (const slot of ["drink", "breakfast", "lunch", "fruit", "dinner"] as const) {
    assert.ok(day.options[slot].length > 0, `${slot} should have a safe fallback option`);
  }
  assert.ok(day.totals);

  const impossiblePlan = generatePlan(profile, 1, { ...targets, calories: 10000 }, dishes);
  assert.ok(impossiblePlan.notes.some((note) => note.includes("no option combination meets")));
});
