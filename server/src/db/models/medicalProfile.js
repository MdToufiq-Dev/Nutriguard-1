import pool from '../pool.js';

export const MedicalProfileModel = {
  async getByUserId(userId) {
    const result = await pool.query(
      'SELECT id, profile_json, created_at FROM medical_profiles WHERE user_id = $1',
      [userId]
    );
    if (result.rows.length === 0) return null;
    const row = result.rows[0];
    return {
      id: row.id,
      profile: row.profile_json,
      createdAt: row.created_at.toISOString(),
    };
  },

  async upsert(userId, profile) {
    const result = await pool.query(
      `INSERT INTO medical_profiles (user_id, profile_json, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET profile_json = EXCLUDED.profile_json, updated_at = NOW()
       RETURNING id, created_at`,
      [userId, JSON.stringify(profile)]
    );
    const row = result.rows[0];
    return {
      id: row.id,
      profile,
      createdAt: row.created_at.toISOString(),
    };
  }
};
