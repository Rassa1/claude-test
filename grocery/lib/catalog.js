'use strict';
// Common foods. Every price is converted to the item's `unit` so stores compare fairly.
// eachLb: typical weight of one piece, used when produce is priced per piece.
// exclude: words that mark a search hit as a different product (canned tomatoes, onion powder...).
// offTag: Open Prices category for loose produce.
const CATALOG = [
  { id: 'tomatoes', name: 'Tomatoes', unit: 'lb', eachLb: 0.33, offTag: 'en:tomatoes', exclude: ['canned', 'sauce', 'paste', 'diced', 'crushed', 'juice', 'soup', 'ketchup', 'dried', 'sun', 'salsa', 'seed'] },
  { id: 'onions', name: 'Onions', unit: 'lb', eachLb: 0.5, offTag: 'en:onions', exclude: ['powder', 'rings', 'soup', 'dip', 'fried', 'flakes', 'minced', 'green', 'pickled', 'chips'] },
  { id: 'potatoes', name: 'Potatoes', unit: 'lb', eachLb: 0.5, offTag: 'en:potatoes', exclude: ['chips', 'fries', 'mashed', 'flakes', 'tots', 'salad', 'hash', 'sweet', 'frozen'] },
  { id: 'bananas', name: 'Bananas', unit: 'lb', eachLb: 0.4, offTag: 'en:bananas', exclude: ['chips', 'bread', 'pudding', 'dried', 'baby', 'muffin'] },
  { id: 'apples', name: 'Apples', unit: 'lb', eachLb: 0.4, offTag: 'en:apples', exclude: ['juice', 'sauce', 'cider', 'chips', 'pie', 'dried', 'vinegar', 'butter', 'sliced'] },
  { id: 'carrots', name: 'Carrots', unit: 'lb', eachLb: 0.15, offTag: 'en:carrots', exclude: ['juice', 'cake', 'canned', 'frozen', 'baby food'] },
  { id: 'lettuce', name: 'Lettuce', unit: 'each', offTag: 'en:lettuces', exclude: ['salad kit', 'dressing', 'wrap'] },
  { id: 'garlic', name: 'Garlic', unit: 'each', offTag: 'en:garlic', exclude: ['powder', 'salt', 'minced', 'bread', 'sauce', 'paste', 'roasted'] },
  { id: 'milk', name: 'Milk', unit: 'gal', exclude: ['chocolate', 'almond', 'oat', 'soy', 'coconut', 'powder', 'condensed', 'evaporated', 'cream', 'shake', 'strawberry'] },
  { id: 'eggs', name: 'Eggs', unit: 'dozen', exclude: ['substitute', 'beaters', 'whites', 'noodle', 'roll', 'boiled', 'bites'] },
  { id: 'bread', name: 'Bread (loaf)', unit: 'each', search: 'sandwich bread', exclude: ['crumbs', 'mix', 'pudding', 'garlic', 'stuffing', 'sticks'] },
  { id: 'rice', name: 'Rice', unit: 'lb', search: 'white rice', exclude: ['cakes', 'krispies', 'pudding', 'vinegar', 'noodle', 'cereal', 'microwavable', 'ready'] },
  { id: 'chicken_breast', name: 'Chicken breast', unit: 'lb', search: 'boneless chicken breast', exclude: ['breaded', 'nuggets', 'canned', 'deli', 'sliced', 'strips', 'cooked', 'grilled'] },
  { id: 'ground_beef', name: 'Ground beef', unit: 'lb', exclude: ['patties', 'frozen meals', 'jerky', 'cooked'] },
  { id: 'butter', name: 'Butter', unit: 'lb', exclude: ['peanut', 'almond', 'cookies', 'popcorn', 'apple', 'substitute', 'spread', 'crackers'] },
  { id: 'cheddar', name: 'Cheddar cheese', unit: 'lb', search: 'cheddar cheese block', exclude: ['crackers', 'sauce', 'soup', 'popcorn', 'chips', 'macaroni', 'spread'] },
];

const byId = new Map(CATALOG.map((i) => [i.id, i]));

// Matches a store's product name to a catalog item, or null.
function matchItem(item, productName) {
  const name = String(productName || '').toLowerCase();
  const words = (item.search || item.name).toLowerCase().replace(/\(.*?\)/g, '').split(/\s+/).filter(Boolean);
  const stem = (w) => w.replace(/(oes|es|s)$/, '');
  if (!words.every((w) => name.includes(stem(w)))) return false;
  return !(item.exclude || []).some((w) => name.includes(w));
}

module.exports = { CATALOG, byId, matchItem };
