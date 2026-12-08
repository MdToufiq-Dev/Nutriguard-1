import pkg from 'pg';
import fs from 'fs';
import path from 'path';

const { Client } = pkg;

async function applyMigrations() {
  const client = new Client({
    connectionString: 'postgres://postgres:Mini@123@localhost:5432/nutriguard_integrated',
  });
  await client.connect();

  const migrationsDir = 'D:/other/Toufiq/Claude projects/nutriguard-integrated/server/src/db/migrations';
  const files = fs.readdirSync(migrationsDir).sort();

  // Already run migrations
  const res = await client.query('SELECT name FROM pgmigrations');
  const runMigrations = res.rows.map(r => r.name);

  for (const file of files) {
    const fileName = file.replace('.sql', '');
    if (!runMigrations.includes(fileName)) {
        console.log(`Applying ${file}...`);
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        await client.query(sql);
        await client.query('INSERT INTO pgmigrations (name, run_on) VALUES ($1, NOW())', [fileName]);
        console.log(`Applied ${file}.`);
    }
  }

  await client.end();
}

applyMigrations().catch(console.error);
