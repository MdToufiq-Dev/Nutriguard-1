import { getProduct } from './server/src/services/productsProvider.js';
import pool from './server/src/db/pool.js';

async function testLookup() {
  try {
    // A known real barcode (Coca-Cola 330ml)
    const barcode = '5449000000996';
    const p = await getProduct(barcode);
    console.log('Product found:', !!p);
    if (p) console.log('Product details:', p.name, p.brand);
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}

testLookup();
