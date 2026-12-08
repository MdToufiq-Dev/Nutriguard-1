import pool from './server/src/db/pool.js';

async function verifyMedicalProfiles() {
  try {
    const result = await pool.query('SELECT * FROM medical_profiles;');
    console.log('--- Medical Profiles Data ---');
    console.table(result.rows);
  } catch (err) {
    console.error('Error querying database:', err);
  } finally {
    await pool.end();
  }
}

verifyMedicalProfiles();
