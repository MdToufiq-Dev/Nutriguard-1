ALTER TABLE medical_profiles ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS medical_profiles_user_id_idx ON medical_profiles(user_id);
