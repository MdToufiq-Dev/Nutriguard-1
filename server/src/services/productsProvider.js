import config from '../config/env.js';
import logger from '../utils/logger.js';
import { ProductModel } from '../db/models/product.js';

// Seed product database for local / offline / test mode
export const SEED_PRODUCTS = [
  {
    barcode: '012345678901',
    name: 'Grilled Chicken Breast',
    brand: 'Tyson',
    category: 'protein',
    kcal: 165,
    protein: 31,
    carbs: 0,
    fat: 3.6,
    allergens: [],
    tags: ['high-protein', 'low-carb'],
  },
  {
    barcode: '012345678903',
    name: 'Wild Salmon Fillet',
    brand: 'SeaQuest',
    category: 'protein',
    kcal: 208,
    protein: 20,
    carbs: 0,
    fat: 13,
    allergens: ['fish'],
    tags: ['high-protein', 'omega-3'],
  },
  {
    barcode: '012345678904',
    name: 'Greek Yogurt Plain',
    brand: 'Fage',
    category: 'dairy',
    kcal: 59,
    protein: 10,
    carbs: 3.3,
    fat: 0.4,
    allergens: ['dairy'],
    tags: ['high-protein', 'probiotic'],
  },
  {
    barcode: '012345678905',
    name: 'Quinoa (dry)',
    brand: "Nature's Way",
    category: 'grain',
    kcal: 368,
    protein: 14,
    carbs: 64,
    fat: 6,
    allergens: [],
    tags: ['complete-protein', 'vegan'],
  },
  {
    barcode: '012345678913',
    name: 'Almonds (raw)',
    brand: 'Mauna Loa',
    category: 'nut',
    kcal: 579,
    protein: 21,
    carbs: 22,
    fat: 50,
    allergens: ['nuts'],
    tags: ['high-protein', 'vegan'],
  },
  {
    barcode: '012345678921',
    name: 'Tofu (firm)',
    brand: 'Nasoya',
    category: 'protein',
    kcal: 76,
    protein: 8.1,
    carbs: 1.9,
    fat: 4.8,
    allergens: ['soy'],
    tags: ['vegetarian', 'vegan'],
  },
];

/**
 * Fetch product from Open Food Facts API
 */
async function fetchFromOpenFoodFacts(barcode) {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    logger.info({ barcode, url }, 'Fetching from Open Food Facts');
    const response = await fetch(url, {
      headers: {
        'User-Agent': config.offUserAgent,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    if (data.status !== 1 || !data.product) {
      return null;
    }

    const p = data.product;
    logger.info({ barcode, product: p, brands_tags: p.brands_tags }, 'Open Food Facts product raw data');
    const nutriments = p.nutriments || {};
    logger.info({ barcode, nutriments }, 'Open Food Facts nutriments');

    const brandName = p.brands || (Array.isArray(p.brands_tags) ? p.brands_tags.join(', ') : '') || '';

    // Improved nutrient extraction with better fallback
    const getNutrient = (keys) => {
        for (const key of keys) {
            if (nutriments[key] !== undefined && nutriments[key] !== null) {
                console.log(`Found nutrient key ${key}: ${nutriments[key]}`);
                return nutriments[key];
            }
        }
        console.log(`No nutrient found for keys: ${keys.join(', ')}`);
        return 0;
    };

    const allergensRaw = (p.allergens_tags || []).map(a => a.replace(/^[a-z]{2}:/, ''));

    const tags = [
      ...(p.labels_tags || []).map(l => l.replace(/^[a-z]{2}:/, '')),
      ...(p.categories_tags || []).map(c => c.replace(/^[a-z]{2}:/, ''))
    ].filter((v, i, a) => a.indexOf(v) === i); // Unique tags

    return {
      barcode,
      name: p.product_name || p.product_name_en || 'Unknown Product',
      brand: brandName,
      imageUrl: p.image_url || '',
      ingredients: p.ingredients_text || '',
      kcal: Math.round(getNutrient(['energy-kcal_100g', 'energy-kcal', 'energy-kcal_serving'])),
      protein: Math.round(getNutrient(['proteins_100g', 'proteins', 'proteins_serving'])),
      carbs: Math.round(getNutrient(['carbohydrates_100g', 'carbohydrates', 'carbohydrates_serving'])),
      fat: Math.round(getNutrient(['fat_100g', 'fat', 'fat_serving'])),
      allergens: allergensRaw,
      tags: tags,
    };
  } catch (err) {
    logger.warn({ barcode, error: err.message }, 'Failed to fetch product from Open Food Facts');
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Get product details by barcode, checking DB first, then provider / seed, and caching result
 */
export async function getProduct(barcode) {
  logger.info({ provider: config.productsProvider, barcode }, 'getProduct lookup');
  // 1. Check local DB cache
  const cached = await ProductModel.getByBarcode(barcode);
  if (cached) {
    return cached;
  }

  // 2. Check seed products if provider is 'seed' or fallback
  const seedMatch = SEED_PRODUCTS.find(p => p.barcode === barcode);
  if (seedMatch) {
    await ProductModel.upsert(seedMatch);
    return await ProductModel.getByBarcode(barcode);
  }

  // 3. If provider is 'off', fetch from Open Food Facts API
  if (config.productsProvider === 'off') {
    const offProduct = await fetchFromOpenFoodFacts(barcode);
    if (offProduct) {
      await ProductModel.upsert(offProduct);
      return await ProductModel.getByBarcode(barcode);
    }
  }

  return null;
}
