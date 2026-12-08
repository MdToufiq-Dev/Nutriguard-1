import pkg from 'pg';
const { Client } = pkg;

async function checkMigrations() {
  const client = new Client({
    connectionString: 'postgres://postgres:Mini@123@localhost:5432/nutriguard_integrated',
  });
  await client.connect();
  const res = await client.query('SELECT * FROM pgmigrations ORDER BY id DESC');
  console.log('Migrations:', res.rows);
  await client.end();
}

checkMigrations().catch(console.error);
