'use strict';
// Converts any package size into the catalog item's unit (lb, gal, each, dozen).
const UNITS = {
  lb: ['w', 1], lbs: ['w', 1], pound: ['w', 1], pounds: ['w', 1],
  oz: ['w', 1 / 16], ounce: ['w', 1 / 16], ounces: ['w', 1 / 16],
  kg: ['w', 2.20462], kilogram: ['w', 2.20462], g: ['w', 0.00220462], gram: ['w', 0.00220462], grams: ['w', 0.00220462],
  gal: ['v', 1], gallon: ['v', 1], gallons: ['v', 1],
  qt: ['v', 0.25], quart: ['v', 0.25], pt: ['v', 0.125], pint: ['v', 0.125],
  floz: ['v', 1 / 128], l: ['v', 0.264172], liter: ['v', 0.264172], litre: ['v', 0.264172], ml: ['v', 0.000264172],
  each: ['c', 1], ea: ['c', 1], ct: ['c', 1], count: ['c', 1], pc: ['c', 1], pcs: ['c', 1], unit: ['c', 1],
  dozen: ['c', 12], dz: ['c', 12], loaf: ['c', 1], head: ['c', 1], bulb: ['c', 1],
};

function unitInfo(u) {
  const key = String(u || '').toLowerCase().replace(/[\s.]/g, '');
  return UNITS[key] || null;
}

// "16 oz", "1/2 gal", "2.5 lb bag", "12 ct", "each" -> { qty, unit }
function parseSize(text) {
  if (text == null) return null;
  const s = String(text).toLowerCase().replace(/fl\.?\s*oz/g, 'floz');
  const multi = s.match(/(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*([a-z]+)/); // "6 x 100 g"
  if (multi && unitInfo(multi[3])) return { qty: Number(multi[1]) * Number(multi[2]), unit: multi[3] };
  const m = s.match(/(\d+\s*\/\s*\d+|\d*\.?\d+)\s*-?\s*([a-z]+)/);
  if (m && unitInfo(m[2])) {
    const qty = m[1].includes('/') ? m[1].split('/').reduce((a, b) => Number(a) / Number(b)) : Number(m[1]);
    return { qty, unit: m[2] };
  }
  const bare = s.match(/\b(each|ea|lb|dozen|loaf|head|bulb)\b/);
  return bare ? { qty: 1, unit: bare[1] } : null;
}

// qty of `unit` expressed in the item's unit, or null if it can't be converted.
function toItemUnits(qty, unit, item) {
  const from = unitInfo(unit);
  const to = unitInfo(item.unit);
  if (!from || !to || !(qty > 0)) return null;
  let [dim, f] = from;
  let base = qty * f;
  if (dim === 'c' && to[0] === 'w' && item.eachLb) { dim = 'w'; base *= item.eachLb; }
  if (dim === 'w' && to[0] === 'c' && item.eachLb) { dim = 'c'; base /= item.eachLb; }
  if (dim !== to[0]) return null;
  return base / to[1];
}

module.exports = { parseSize, toItemUnits, unitInfo };
