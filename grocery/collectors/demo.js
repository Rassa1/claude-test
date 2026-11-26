'use strict';
// Made-up stores and prices so the site works with no API keys. Turn off in config.json once real sources are on.
const { CATALOG } = require('../lib/catalog');
const { makeRecord } = require('../lib/prices');

const STORES = [
  { id: 'demo-1', name: 'FreshCo Market (demo)', address: '120 Main St', lat: 40.7128, lon: -74.006, bias: 1.0 },
  { id: 'demo-2', name: 'ValueGrocer (demo)', address: '45 Oak Ave', lat: 40.72, lon: -73.99, bias: 0.88 },
  { id: 'demo-3', name: 'Green Basket (demo)', address: '9 Elm Rd', lat: 40.70, lon: -74.02, bias: 1.15 },
  { id: 'demo-4', name: 'Budget Foods (demo)', address: '300 Pine Blvd', lat: 40.74, lon: -73.98, bias: 0.82, skip: ['cheddar', 'garlic'] },
  { id: 'demo-5', name: 'Corner Grocery (demo)', address: '7 Hill St', lat: 40.71, lon: -74.0, bias: 1.25, skip: ['chicken_breast', 'ground_beef', 'rice'] },
];

const BASE = { tomatoes: [1.99, 'lb'], onions: [1.29, 'lb'], potatoes: [4.99, '5 lb'], bananas: [0.62, 'lb'], apples: [1.89, 'lb'], carrots: [1.49, '2 lb'], lettuce: [1.99, 'each'], garlic: [0.69, 'each'], milk: [3.89, 'gal'], eggs: [3.49, 'dozen'], bread: [2.79, 'loaf'], rice: [6.49, '5 lb'], chicken_breast: [4.29, 'lb'], ground_beef: [5.49, 'lb'], butter: [4.79, '16 oz'], cheddar: [3.99, '8 oz'] };

// Deterministic wobble so each store is cheaper on some items and pricier on others.
function wobble(a, b) {
  let h = 0;
  for (const c of a + b) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 0.85 + (h % 31) / 100;
}

async function collect() {
  const out = [];
  for (const store of STORES) {
    for (const item of CATALOG) {
      if (store.skip && store.skip.includes(item.id)) continue;
      const [base, sizeText] = BASE[item.id];
      const m = sizeText.match(/^(\d*\.?\d+)?\s*(.+)$/);
      const price = Math.round(base * store.bias * wobble(store.id, item.id) * 100) / 100;
      out.push(makeRecord({ source: 'demo', store, item: item.id, product: item.name, price, qty: Number(m[1] || 1), unit: m[2] }));
    }
  }
  return out.filter(Boolean);
}

module.exports = { name: 'demo', collect, STORES };
