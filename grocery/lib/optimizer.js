'use strict';
const { byId } = require('./catalog');
const { round } = require('./prices');

function distanceKm(a, b) {
  if (a.lat == null || a.lon == null || b.lat == null || b.lon == null) return null;
  const r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// Keeps records for stores within radiusKm of `near` (stores with no location are dropped when filtering).
function filterNear(records, near, radiusKm) {
  if (!near || !radiusKm) return records;
  return records.filter((r) => {
    const d = distanceKm(near, r.store);
    return d != null && d <= radiusKm;
  });
}

// Cheapest record per store per item.
function cheapestByStore(records) {
  const stores = new Map();
  for (const r of records) {
    let s = stores.get(r.store.id);
    if (!s) stores.set(r.store.id, (s = { store: r.store, items: new Map() }));
    const cur = s.items.get(r.item);
    if (!cur || r.unitPrice < cur.unitPrice || (r.unitPrice === cur.unitPrice && r.date > cur.date)) s.items.set(r.item, r);
  }
  return stores;
}

// list: [{ item, qty }] with qty in the item's unit.
// Returns stores ranked: carries everything first, then by total cost.
function bestStores(records, list, { near, radiusKm } = {}) {
  const wanted = list.filter((l) => byId.has(l.item) && l.qty > 0);
  const stores = cheapestByStore(filterNear(records, near, radiusKm));
  const ranked = [];
  for (const { store, items } of stores.values()) {
    const lines = [];
    const missing = [];
    for (const { item, qty } of wanted) {
      const r = items.get(item);
      if (!r) { missing.push(item); continue; }
      lines.push({ item, name: byId.get(item).name, qty, unit: r.unit, product: r.product, size: r.size, price: r.price, unitPrice: r.unitPrice, cost: round(r.unitPrice * qty), date: r.date, url: r.url, source: r.source });
    }
    if (!lines.length) continue;
    ranked.push({
      store: { ...store, distanceKm: near ? round(distanceKm(near, store) ?? NaN, 1) : null },
      total: round(lines.reduce((a, l) => a + l.cost, 0)),
      covers: lines.length,
      missing,
      lines,
    });
  }
  ranked.sort((a, b) => b.covers - a.covers || a.total - b.total);

  // Cheapest possible if you visited several stores (for comparison).
  const split = [];
  for (const { item, qty } of wanted) {
    let best = null;
    for (const s of stores.values()) {
      const r = s.items.get(item);
      if (r && (!best || r.unitPrice < best.unitPrice)) best = r;
    }
    if (best) split.push({ item, store: best.store.name, cost: round(best.unitPrice * qty) });
  }

  const best = ranked[0] && ranked[0].missing.length === 0 ? ranked[0] : null;
  return {
    best,
    ranked,
    split: { total: round(split.reduce((a, s) => a + s.cost, 0)), lines: split, stores: new Set(split.map((s) => s.store)).size },
    unavailable: wanted.filter((w) => !split.some((s) => s.item === w.item)).map((w) => w.item),
  };
}

module.exports = { bestStores, cheapestByStore, distanceKm, filterNear };
