-- Migration 008: Add planner tables

CREATE TABLE IF NOT EXISTS dishes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slot TEXT NOT NULL,
  region TEXT[] NOT NULL,
  kcal INTEGER NOT NULL,
  protein_g NUMERIC NOT NULL,
  carbs_g NUMERIC NOT NULL,
  sugars_g NUMERIC NOT NULL DEFAULT 0,
  fat_g NUMERIC NOT NULL,
  fiber_g NUMERIC NOT NULL,
  sodium_mg INTEGER NOT NULL,
  diet_type TEXT NOT NULL,
  data JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS dish_tags (
  dish_id TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  tag TEXT NOT NULL,
  PRIMARY KEY (dish_id, tag)
);

CREATE TABLE IF NOT EXISTS dish_ingredients (
  dish_id TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  ingredient TEXT NOT NULL,
  quantity NUMERIC NOT NULL,
  unit TEXT NOT NULL,
  category TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recipe_steps (
  dish_id TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  step_no INTEGER NOT NULL,
  text TEXT NOT NULL,
  PRIMARY KEY (dish_id, step_no)
);

CREATE TABLE IF NOT EXISTS dish_videos (
  dish_id TEXT PRIMARY KEY REFERENCES dishes(id) ON DELETE CASCADE,
  youtube_id TEXT NOT NULL,
  title TEXT NOT NULL
);
