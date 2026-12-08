import pool from './server/src/db/pool.js';

async function describeTable() {
  try {
    const result = await pool.query(`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'medical_profiles';
    `);
    console.log('--- Medical Profiles Columns ---');
    console.table(result.rows);
  } catch (err) {
    console.error('Error querying database:', err);
  } finally {
    await pool.end();
  }
}

describeTable();
