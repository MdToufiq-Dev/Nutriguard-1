/**
 * FILE: server/types.ts
 * PIPELINE STEPS: Shared contract for all seven pipeline steps.
 * PURPOSE: Defines the plain data objects exchanged by the deterministic engine, API, and client.
 * INPUTS: Profile, catalog, targets, and generated plan data. OUTPUTS: TypeScript contracts.
 * USES LLM: NO
 * DEPENDS ON: None
 */

export type Sex = "female" | "male";
export type Goal =
  | "weight_loss"
  | "weight_gain"
  | "fitness"
  | "maintenance"
  | "reduce_pimples";
export type DietType = "vegetarian" | "vegan" | "eggetarian" | "non_vegetarian";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "high";
export type Condition =
  | "kidney_disease"
  | "diabetes_insulin"
  | "blood_thinners"
  | "postpartum_breastfeeding"
  | "hypertension";
export type Deficiency = "iron" | "calcium" | "vitamin_b12" | "vitamin_d";
export type Slot = "drink" | "breakfast" | "lunch" | "fruit" | "dinner";
export type SafetyStatus = "blocked" | "restricted" | "ok";
// A location can be an Indian region for planner compatibility or any
// country/state/district/locality entered in the regional guide.
export type Region = string;

export interface BodyMetrics {
  bmi: number | null;
  bmiCategory: string;
  bmrKcal: number;
  tdeeKcal: number;
  recommendedKcal: number;
  calorieFloorApplied: boolean;
}

export interface RegionalGuide {
  region: Region;
  title: string;
  overview: string;
  crops: string[];
  availableFoods: string[];
  proteinFoods: string[];
  vitaminSources: string[];
  popularHealthyFoods: string[];
  famousDishes: string[];
  cropImages?: RegionalImage[];
  proteinFoodImages?: RegionalImage[];
  healthyFoodImages?: RegionalImage[];
  dishImages?: RegionalImage[];
  source: "curated" | "ai";
  note: string;
}

export interface RegionalImage {
  title: string;
  url: string;
  source?: string;
}

export interface SavedProfile {
  id: string;
  profile: MedicalProfile;
  createdAt: string;
}

export interface MedicalProfile {
  ageYears: number;
  sex: Sex;
  weightKg: number;
  heightCm: number;
  activityLevel: ActivityLevel;
  goal: Goal;
  workoutType?: "none" | "cardio" | "strength" | "mixed";
  dietType: DietType;
  region: Region;
  allergies: string[];
  intolerances: string[];
  dislikes: string[];
  conditions: Condition[];
  deficiencies: Deficiency[];
  goalNotes?: string;
  pregnant: boolean;
  eatingDisorderHistory: boolean;
  clinicianApprovedPregnancy: boolean;
  goalRateKgPerWeek?: number;
  clinicianLimits?: string;
}

export interface Nutrients {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  sugars_g: number;
  sodium_mg: number;
}

export interface Ingredient {
  name: string;
  quantity: number;
  unit: "g" | "ml" | "count";
  category: string;
}

export interface Dish {
  id: string;
  name: string;
  slot: Slot;
  region: string[];
  dietType: DietType;
  mainIngredient?: string;
  nutrients: Nutrients;
  tags: string[];
  allergens: string[];
  ingredients: Ingredient[];
  steps: string[];
  prepMinutes?: number;
  cookMinutes?: number;
  videoId?: string;
  source?: "catalog" | "usda" | "ai_proposed";
  reviewed?: boolean;
  /** Ingredient-family matches to ICMR-NIN IFCT 2017. Recipe totals remain estimates. */
  ifctFoods?: string[];
}

export interface Targets {
  calories: number;
  protein_g: number | null;
  carbs_g: number;
  fat_g: number;
  waterMl: number | null;
  sodiumMg: number | null;
  slots: Record<
    Slot,
    { kcal: number; protein_g: number | null; sodium_mg: number | null }
  >;
  proteinBudget?: {
    dailyG: number | null;
    perKg: number | null;
    pctKcal: number | null;
    perSlotG: Record<Slot, number> | null;
  } | null;
}

export interface DishOption {
  dishId: string;
  dish: Dish;
  servingMultiplier: number;
  nutrients: Nutrients;
  whySuitable: string[];
  whatIsPresent: string;
  youtubeUrl?: string;
  score: number;
  tier?: "local" | "panIndian";
  outsideCalorieTolerance?: boolean;
  prepMinutes?: number;
  cookMinutes?: number;
  source?: "catalog" | "usda" | "ai_proposed";
  steps?: string[];
  portionLabel?: string;
}

export type SlotSelections = Record<Slot, string>;

export interface DayPlan {
  day: number;
  options: Record<Slot, DishOption[]>;
  selections: SlotSelections;
  totals?: Nutrients;
  limitedOptions?: Partial<Record<Slot, boolean>>;
}

export interface Plan {
  id?: string;
  targets: Targets;
  days: DayPlan[];
  notes: string[];
  zone?: string;
  restrictions?: RestrictionRow[];
  deficiencyNotes?: string[];
  banners?: string[];
  dailyLimits?: { sodiumMg: number | null; carbsG: number | null; sugarG: number | null };
}

export interface RestrictionRow {
  key: string;
  label: string;
  excludedFoods: string[];
  why: string;
  banner?: string;
}

export interface SafetyResult {
  status: SafetyStatus;
  warnings: string[];
  reasons: string[];
  restrictionKeys?: string[];
  banners?: string[];
}

export interface RecommendationResult {
  status: SafetyStatus;
  safety: SafetyResult;
  bodyMetrics: BodyMetrics;
  disclaimer: string;
  message?: string;
  plan?: Plan;
}

export interface GroceryRow {
  ingredient: string;
  category: string;
  unit: Ingredient["unit"];
  byDay: Record<number, number>;
  total: number;
}

export type GroceryDish = Pick<Dish, "id" | "ingredients">;

export interface SavedPlan {
  id: string;
  label: string;
  createdAt: string;
  profile: MedicalProfile;
  plan: Plan;
  selections: DayPlan[];
}

export interface DaySelection {
  day: number;
  slots: Partial<Record<Slot, { dishId: string; servingMultiplier?: number }>>;
}
