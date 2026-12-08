/**
 * IFCT 2017 ingredient-family lookup.
 * IFCT is a food-composition reference, not a popularity survey. Regional
 * familiarity still comes from the curated region-to-dish catalog.
 * Source: ICMR-NIN, Indian Food Composition Tables, 2017.
 */
import type { Dish } from "./types.ts";

const IFCT_FAMILIES: Array<{ label: string; terms: string[] }> = [
  { label: "rice and rice products", terms: ["rice", "idli"] },
  { label: "wheat and wheat products", terms: ["roti", "bread", "wheat"] },
  { label: "oats", terms: ["oat"] },
  { label: "millets", terms: ["millet", "ragi", "jowar", "bajra"] },
  { label: "green gram (moong)", terms: ["moong", "mung"] },
  { label: "pulses and legumes", terms: ["dal", "lentil", "chickpea", "besan", "rajma", "bean", "pea"] },
  { label: "milk and milk products", terms: ["milk", "curd", "yogurt", "paneer"] },
  { label: "egg", terms: ["egg", "omelette"] },
  { label: "chicken", terms: ["chicken"] },
  { label: "fish", terms: ["fish"] },
  { label: "soybean products", terms: ["tofu", "soy"] },
  { label: "fruits", terms: ["apple", "banana", "orange", "guava", "mango", "lime", "lemon"] },
  { label: "vegetables and leafy vegetables", terms: ["vegetable", "spinach", "palak", "carrot", "cucumber", "tomato", "pumpkin"] },
  { label: "oilseeds and seeds", terms: ["chia", "seed", "sesame", "peanut", "coconut"] },
];

export function matchIFCTFoods(dish: Dish): string[] {
  const text = [dish.name, dish.mainIngredient, ...dish.ingredients.map((item) => item.name)]
    .filter(Boolean).join(" ").toLowerCase();
  return IFCT_FAMILIES.filter((family) => family.terms.some((term) => text.includes(term))).map((family) => family.label);
}

export const IFCT_SOURCE_LABEL = "ICMR-NIN IFCT 2017 ingredient reference";
