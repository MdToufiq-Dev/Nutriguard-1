-- Migration 006: Add allergens and cuisine preference to medical_profiles

ALTER TABLE medical_profiles
  ADD COLUMN IF NOT EXISTS allergens TEXT[],
  ADD COLUMN IF NOT EXISTS cuisine_preference TEXT[];
