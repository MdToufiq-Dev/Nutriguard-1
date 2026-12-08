import type { DaySelection, GroceryDish, GroceryRow, Slot } from "../types.js";
import { DEFAULT_SERVING_MULTIPLIER, NUTRIENT_ROUNDING } from "./config.js";

const slots: Slot[] = ["drink", "breakfast", "lunch", "fruit", "dinner"];

export function buildGroceryList(
  selections: DaySelection[],
  dishesById: Map<string, GroceryDish>,
): GroceryRow[] {
  const rows = new Map<string, GroceryRow>();

  for (const day of selections) {
    for (const slot of slots) {
      const selected = day.slots[slot];
      if (!selected) continue;
      const dish = dishesById.get(selected.dishId);
      if (!dish) throw new Error(`Unknown dish selected: ${selected.dishId}`);
      const multiplier = selected.servingMultiplier ?? DEFAULT_SERVING_MULTIPLIER;
      for (const ingredient of dish.ingredients) {
        const key = `${ingredient.name.trim().toLowerCase()}|${ingredient.unit}`;
        let row = rows.get(key);
        if (!row) {
          row = {
            ingredient: ingredient.name,
            category: ingredient.category,
            unit: ingredient.unit,
            byDay: {},
            total: 0,
          };
          rows.set(key, row);
        }
        const amount = ingredient.quantity * multiplier;
        row.byDay[day.day] = (row.byDay[day.day] ?? 0) + amount;
        row.total += amount;
      }
    }
  }

  return [...rows.values()]
    .map((row) => ({
      ...row,
      total: roundQuantity(row.total),
      byDay: Object.fromEntries(
        Object.entries(row.byDay).map(([day, amount]) => [
          Number(day),
          roundQuantity(amount),
        ] as const),
      ),
    }))
    .sort((a, b) => a.category.localeCompare(b.category) || a.ingredient.localeCompare(b.ingredient));
}

function roundQuantity(value: number): number {
  const scale = 10 ** NUTRIENT_ROUNDING.decimalPlaces;
  return Math.round(value * scale) / scale;
}
