import pkg from 'pg';
const { Client } = pkg;

async function checkTables() {
  const client = new Client({
    connectionString: 'postgres://postgres:Mini@123@localhost:5432/nutriguard_integrated',
  });
  await client.connect();
  const res = await client.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
  `);
  console.log('Tables:', res.rows.map(r => r.table_name));
  await client.end();
}

checkTables().catch(console.error);
