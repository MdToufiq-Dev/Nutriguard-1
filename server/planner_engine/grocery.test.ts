import test from "node:test";
import assert from "node:assert/strict";
import type { Dish } from "../types.js";
import { buildGroceryList } from "./grocery.js";

const dish: Dish = {
  id: "rice-dish",
  name: "Rice bowl",
  slot: "lunch",
  region: ["all"],
  dietType: "vegan",
  nutrients: {
    kcal: 400,
    protein_g: 8,
    carbs_g: 70,
    sugars_g: 2,
    fat_g: 5,
    fiber_g: 4,
    sodium_mg: 100,
  },
  tags: [],
  allergens: [],
  ingredients: [
    { name: " Rice ", quantity: 50, unit: "g", category: "Grains" },
    { name: "Rice", quantity: 25, unit: "g", category: "Grains" },
    { name: "Water", quantity: 200, unit: "ml", category: "Pantry" },
  ],
  steps: ["Cook."],
};

test("grocery quantities aggregate by day, ingredient, and unit with serving multipliers", () => {
  const rows = buildGroceryList(
    [
      { day: 1, slots: { lunch: { dishId: dish.id, servingMultiplier: 1.5 } } },
      { day: 2, slots: { lunch: { dishId: dish.id } } },
    ],
    new Map([[dish.id, dish]]),
  );
  const rice = rows.find((row) => row.ingredient === " Rice ");
  const water = rows.find((row) => row.ingredient === "Water");
  assert.equal(rice?.byDay[1], 112.5);
  assert.equal(rice?.byDay[2], 75);
  assert.equal(rice?.total, 187.5);
  assert.equal(water?.unit, "ml");
  assert.equal(water?.total, 500);
});

test("grocery aggregation surfaces unknown dish IDs", () => {
  assert.throws(
    () => buildGroceryList([{ day: 1, slots: { lunch: { dishId: "missing" } } }], new Map()),
    /Unknown dish selected/,
  );
});
