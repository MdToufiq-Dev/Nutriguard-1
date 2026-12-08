import pool from './server/src/db/pool.js';

async function testProfileUpdate() {
  const userId = '6e886400-b7c9-424f-aadc-a7d3d6a5e80f'; // test@gmail.com
  const mockProfile = {
    height_cm: 175,
    weight_kg: 70,
    biological_sex: 'male',
    activity_level: 'moderate',
    primary_goal: 'weight_loss',
    diet_type: 'vegan',
    intolerances: ['lactose'],
    medical_conditions: ['none'],
    nutritional_deficiencies: ['vitamin_d']
  };

  try {
    const values = [
      userId,
      mockProfile.height_cm,
      mockProfile.weight_kg,
      null, // occupation
      null, // lifestyle
      null, // diseases
      false, // has_diabetes
      null, // bp_status
      null, // workout_routine
      null, // yoga_practice
      null, // allergens
      null, // cuisine_preference
      mockProfile.biological_sex,
      mockProfile.activity_level,
      mockProfile.primary_goal,
      mockProfile.diet_type,
      mockProfile.intolerances,
      mockProfile.medical_conditions,
      mockProfile.nutritional_deficiencies
    ];

    const query = `
      INSERT INTO medical_profiles
      (user_id, height_cm, weight_kg, occupation, lifestyle, diseases,
       has_diabetes, bp_status, workout_routine, yoga_practice, allergens, cuisine_preference,
       biological_sex, activity_level, primary_goal, diet_type, intolerances, medical_conditions, nutritional_deficiencies, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, CURRENT_TIMESTAMP)
      ON CONFLICT (user_id) DO UPDATE SET
       height_cm = EXCLUDED.height_cm,
       weight_kg = EXCLUDED.weight_kg,
       biological_sex = EXCLUDED.biological_sex,
       activity_level = EXCLUDED.activity_level,
       primary_goal = EXCLUDED.primary_goal,
       diet_type = EXCLUDED.diet_type,
       intolerances = EXCLUDED.intolerances,
       medical_conditions = EXCLUDED.medical_conditions,
       nutritional_deficiencies = EXCLUDED.nutritional_deficiencies,
       updated_at = CURRENT_TIMESTAMP
      RETURNING *`;

    const result = await pool.query(query, values);
    console.log('Update successful:', result.rows[0]);
  } catch (err) {
    console.error('Error updating profile:', err);
  } finally {
    await pool.end();
  }
}

testProfileUpdate();
