'use strict';
const { byId } = require('./catalog');
const { toItemUnits } = require('./units');

// Builds a normalized price record, or null if the size can't be converted.
// store: { id, name, chain?, address?, lat?, lon? }
function makeRecord({ source, store, item, product, price, qty, unit, date, url }) {
  const cat = byId.get(item);
  const p = Number(price);
  if (!cat || !store || !store.id || !(p > 0)) return null;
  const amount = toItemUnits(Number(qty), unit, cat);
  if (!amount) return null;
  return {
    source,
    store: { id: String(store.id), name: store.name || String(store.id), chain: store.chain || null, address: store.address || null, lat: num(store.lat), lon: num(store.lon) },
    item,
    product: product || cat.name,
    price: round(p),
    size: `${qty} ${unit}`,
    unitPrice: round(p / amount, 4),
    unit: cat.unit,
    date: date || new Date().toISOString().slice(0, 10),
    url: url || null,
  };
}

const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

module.exports = { makeRecord, round };
