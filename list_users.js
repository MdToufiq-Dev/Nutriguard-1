import pool from './server/src/db/pool.js';

async function listUsers() {
  try {
    const result = await pool.query('SELECT id, email FROM users;');
    console.log('--- Registered Users ---');
    console.table(result.rows);
  } catch (err) {
    console.error('Error querying database:', err);
  } finally {
    await pool.end();
  }
}

listUsers();
