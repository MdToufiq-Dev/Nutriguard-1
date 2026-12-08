import pool from './server/src/db/pool.js';
import fs from 'fs';
import path from 'path';

async function runMigration() {
  try {
    const sql = fs.readFileSync('./server/src/db/migrations/007_professional_medical_profile.sql', 'utf8');
    await pool.query(sql);
    console.log('Migration 007 applied successfully');
  } catch (err) {
    console.error('Error applying migration:', err);
  } finally {
    await pool.end();
  }
}

runMigration();
