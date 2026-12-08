import { getProduct } from './server/src/services/productsProvider.js';
import pool from './server/src/db/pool.js';

async function testLookup() {
  try {
    // Please provide a barcode that you know exists and is returning "Unidentified"
    // Using a placeholder; REPLACE THIS with a real barcode you are testing
    const barcode = '5449000000996';
    console.log('Testing barcode:', barcode);
    const p = await getProduct(barcode);
    console.log('Product found:', JSON.stringify(p, null, 2));
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}

testLookup();
