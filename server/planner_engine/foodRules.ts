/**
 * FILE: server/engine/foodRules.ts
 * PIPELINE STEPS: 3 (hard filters), 6 (deficiency note), 7 (reason wording).
 * PURPOSE: Owns every restriction, allergen family, legal tag, deficiency note, and explanation template.
 * INPUTS: Plain profile conditions, deficiencies, dish tags, and ingredient text. OUTPUTS: Shared rule data.
 * USES LLM: NO
 * DEPENDS ON: None
 */

import type { Deficiency } from "../types.js";

export type RestrictionKey =
  | "hypertension"
  | "diabetes_insulin"
  | "kidney_disease"
  | "blood_thinners"
  | "postpartum_breastfeeding"
  | "allergy";

export interface RestrictionRule {
  key: RestrictionKey;
  label: string;
  excludedFoods: string[];
  excludedKeywords: string[];
  excludedTags: string[];
  caps?: {
    maxSugarPerDishG?: number;
    maxSodiumPerDishMg?: number;
    maxCarbCalorieFractionDaily?: number;
  };
  why: string;
  banner?: string;
}

// REVIEW: dietitian — these values are safety-oriented wellness filters and require professional sign-off.
export const RESTRICTION_RULES: Record<RestrictionKey, RestrictionRule> = {
  hypertension: {
    key: "hypertension",
    label: "Hypertension",
    excludedFoods: ["Pickles", "Papad", "Namkeen and chips", "Instant noodles", "Packaged soups and sauces", "Dried or salted fish", "Cured meats", "Stock cubes"],
    excludedKeywords: ["pickle", "achar", "papad", "namkeen", "chips", "instant noodle", "soup mix", "stock cube", "sukka bombil", "bombil dry", "salted fish", "bacon", "ham", "sausage"],
    excludedTags: ["high_sodium", "pickled", "processed"],
    caps: { maxSodiumPerDishMg: 700 },
    why: "Very high-salt foods can raise blood pressure. The plan keeps sodium within a general daily reference.",
    banner: "A general sodium reference is not a substitute for your clinician's advice.",
  },
  diabetes_insulin: {
    key: "diabetes_insulin",
    label: "Insulin-treated diabetes",
    excludedFoods: ["Fruit juice", "Sugary drinks", "Mithai", "Jaggery", "Honey", "Maida or white bread", "Sabudana dishes", "Vada pav", "Ripe mango", "Grapes", "Chikoo", "Custard apple", "Dates"],
    excludedKeywords: ["juice", "soda", "cola", "sherbet with sugar", "mithai", "sweet", "jaggery", "gud", "honey", "sugar", "maida", "white bread", "pav", "sabudana", "vada pav", "mango", "grapes", "chikoo", "custard apple", "dates"],
    excludedTags: ["high_sugar", "added_sugar", "high_gi"],
    caps: { maxSugarPerDishG: 10, maxCarbCalorieFractionDaily: 0.5 },
    why: "These foods can raise blood sugar quickly. Large or unpredictable carbohydrate loads make insulin planning harder.",
    banner: "Keep meal timing and carbohydrate amounts consistent with your diabetes plan and clinician's advice.",
  },
  kidney_disease: {
    key: "kidney_disease",
    label: "Kidney disease",
    excludedFoods: ["Banana", "Orange", "Coconut water", "Potato", "Tomato-heavy dishes", "Spinach", "Dried fruit", "Nuts and seeds", "Packaged salty foods", "Colas"],
    excludedKeywords: ["banana", "orange", "coconut water", "potato", "tomato", "spinach", "palak", "methi", "dried fruit", "raisin", "dates", "almond", "cashew", "walnut", "peanut", "seeds", "cola", "packaged"],
    excludedTags: ["high_potassium", "high_phosphorus", "high_sodium"],
    why: "Some foods are high in potassium, phosphorus, or sodium, which weakened kidneys may not clear well. Exact limits depend on clinical results.",
    banner: "Protein, potassium, phosphorus, sodium, and fluid limits must come from your clinician.",
  },
  blood_thinners: {
    key: "blood_thinners",
    label: "Blood thinners",
    excludedFoods: ["Large amounts of leafy greens", "Cabbage and broccoli", "Green tea in quantity", "Cranberry juice", "Grapefruit juice", "Alcohol"],
    excludedKeywords: ["cranberry", "grapefruit", "alcohol", "wine", "beer", "green tea"],
    excludedTags: ["high_vitamin_k"],
    why: "Vitamin K and sudden dietary changes can affect some blood thinners. Keep intake consistent and ask your prescriber.",
    banner: "Keep dietary changes consistent and follow your prescriber's advice.",
  },
  postpartum_breastfeeding: {
    key: "postpartum_breastfeeding",
    label: "Postpartum or breastfeeding",
    excludedFoods: ["Shark", "Swordfish", "King mackerel", "Raw animal foods", "Unpasteurised milk", "Alcohol", "Detox drinks", "Crash diets"],
    excludedKeywords: ["shark", "swordfish", "king mackerel", "raw egg", "raw meat", "unpasteurised", "alcohol", "detox"],
    excludedTags: ["caffeine_high", "raw_animal_food"],
    why: "These foods can carry infection or contaminant risks, while postpartum nutrition needs are individual and energy should not be restricted.",
    banner: "Confirm nutrition and fluid guidance with your clinician.",
  },
  allergy: {
    key: "allergy",
    label: "Allergy or intolerance",
    excludedFoods: ["Any dish containing an entered allergen"],
    excludedKeywords: [],
    excludedTags: [],
    why: "Entered allergens are always excluded, including likely ingredient matches.",
  },
};

export const DEFICIENCY_NOTES: Record<Deficiency, { preferredTags: string[]; tip: string; unavailableText: string }> = {
  iron: { preferredTags: ["iron_rich", "vitamin_c_pairing"], tip: "Add vitamin C foods such as lemon, guava, or amla. Avoid tea or coffee with meals.", unavailableText: "None of your allowed dishes in this region are a strong source; ask your clinician about alternatives or supplements." },
  calcium: { preferredTags: ["calcium_rich"], tip: "Spread calcium-containing foods across the day.", unavailableText: "None of your allowed dishes in this region are a strong source; ask your clinician about alternatives or supplements." },
  vitamin_b12: { preferredTags: ["vitamin_b12_rich"], tip: "Vegans do not reliably receive B12 from unfortified plants; ask your doctor about fortified foods or supplements.", unavailableText: "None of your allowed dishes in this region are a strong source; ask your clinician about alternatives or supplements." },
  vitamin_d: { preferredTags: ["vitamin_d_rich"], tip: "Food rarely fixes vitamin D deficiency alone; ask your clinician about sunlight and supplements.", unavailableText: "None of your allowed dishes in this region are a strong source; ask your clinician about alternatives or supplements." },
};

export const ALLERGEN_FAMILIES: Record<string, string[]> = {
  dairy: ["milk", "paneer", "curd", "dahi", "yogurt", "ghee", "butter", "cheese", "buttermilk", "taak", "khoa"],
  gluten: ["wheat", "atta", "maida", "rava", "suji", "semolina", "barley", "bread", "roti"],
  peanut: ["peanut", "groundnut"],
  tree_nut: ["almond", "cashew", "walnut", "pista", "pistachio", "hazelnut"],
  soy: ["soy", "soya", "tofu"],
  egg: ["egg"],
  fish: ["fish", "salmon", "pomfret", "surmai"],
  shellfish: ["prawn", "shrimp", "crab"],
  sesame: ["sesame", "til"],
};

export const TAG_VOCABULARY = [
  "drink", "fruit", "low_sodium", "high_sodium", "low_gi", "high_gi", "high_sugar", "added_sugar", "high_fiber", "high_protein", "calorie_dense", "complex_carb", "iron_rich", "calcium_rich", "vitamin_c_pairing", "vitamin_b12_rich", "vitamin_d_rich", "high_potassium", "high_phosphorus", "high_vitamin_k", "caffeine_high", "pickled", "processed", "deep_fried", "raw_animal_food", "dairy_heavy", "zinc_rich", "omega3", "coastal_only",
] as const;

export const TAG_REASONS: Record<string, string> = {
  low_sodium: "fits the sodium reference",
  high_protein: "supports the protein target",
  high_fiber: "adds fiber for fullness",
  low_gi: "provides a steadier carbohydrate choice",
  complex_carb: "provides a more substantial carbohydrate source",
  iron_rich: "contributes iron",
  calcium_rich: "contributes calcium",
  vitamin_b12_rich: "contributes vitamin B12",
  vitamin_d_rich: "contributes vitamin D",
  omega3: "contributes omega-3 fats",
};
