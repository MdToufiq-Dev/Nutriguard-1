
import pool from './server/src/db/pool.js';

async function clearCache(barcode) {
  try {
    console.log('Deleting cache for:', barcode);
    await pool.query('DELETE FROM product_allergens WHERE barcode = $1', [barcode]);
    await pool.query('DELETE FROM products WHERE barcode = $1', [barcode]);
    console.log('Cache cleared.');
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}

clearCache('5449000000996');
