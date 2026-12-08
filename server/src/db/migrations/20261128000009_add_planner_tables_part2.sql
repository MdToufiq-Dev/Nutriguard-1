-- Add missing tables and columns for planner

CREATE TABLE IF NOT EXISTS plans (
  id UUID PRIMARY KEY,
  label TEXT NOT NULL,
  profile_json JSONB NOT NULL,
  plan_json JSONB NOT NULL,
  selection_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS plans_created_at_idx ON plans (created_at DESC);

CREATE TABLE IF NOT EXISTS medical_profiles (
  id UUID PRIMARY KEY,
  profile_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
