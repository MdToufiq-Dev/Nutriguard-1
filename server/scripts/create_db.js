import pkg from 'pg';
const { Client } = pkg;

async function createDb() {
  const client = new Client({
    connectionString: 'postgres://postgres:Mini@123@localhost:5432/postgres',
  });
  await client.connect();
  await client.query('CREATE DATABASE nutriguard_integrated');
  await client.end();
  console.log('Database created successfully');
}

createDb().catch(console.error);
