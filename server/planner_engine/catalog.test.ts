import test from "node:test";
import assert from "node:assert/strict";
import { loadCatalog } from "./catalog.js";
import { TAG_VOCABULARY } from "../engine/foodRules.js";

test("dish catalog validates IDs, region labels, and estimated sugar values", async () => {
  const dishes = await loadCatalog();
  assert.equal(dishes.length, 44);
  assert.equal(new Set(dishes.map((dish) => dish.id)).size, dishes.length);
  assert.ok(dishes.every((dish) => Number.isFinite(dish.nutrients.sugars_g)));
  assert.ok(dishes.every((dish) => dish.ingredients.length > 0 && dish.steps.length > 0));
  assert.ok(dishes.every((dish) => dish.mainIngredient?.trim().length));
  assert.ok(dishes.every((dish) => dish.tags.every((tag) => TAG_VOCABULARY.includes(tag as never))));
  for (const slot of ["drink", "breakfast", "lunch", "fruit", "dinner"] as const) {
    const westIngredients = new Set(
      dishes
        .filter((dish) => dish.slot === slot && dish.region.includes("west"))
        .map((dish) => dish.mainIngredient)
        .filter((ingredient): ingredient is string => Boolean(ingredient)),
    );
    assert.ok(westIngredients.size >= 4, `${slot} needs at least four west-region ingredients`);
  }
});
