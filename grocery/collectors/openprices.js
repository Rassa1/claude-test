'use strict';
// Open Prices (prices.openfoodfacts.org): free, open, crowd-sourced shelf prices from stores worldwide. No key needed.
// Covers loose produce (items with an offTag in the catalog).
const { CATALOG } = require('../lib/catalog');
const { makeRecord } = require('../lib/prices');
const { distanceKm } = require('../lib/optimizer');

const API = 'https://prices.openfoodfacts.org/api/v1/prices';

async function collect(cfg = {}, ctx = {}) {
  const fetchFn = ctx.fetch || fetch;
  const currency = cfg.currency || 'USD';
  const maxPages = cfg.maxPages || 3;
  const since = new Date(Date.now() - (cfg.maxAgeDays || 120) * 864e5).toISOString().slice(0, 10);
  const out = [];
  for (const item of CATALOG.filter((i) => i.offTag)) {
    for (let page = 1; page <= maxPages; page++) {
      const url = `${API}?category_tag=${encodeURIComponent(item.offTag)}&currency=${currency}&date__gte=${since}&order_by=-date&size=100&page=${page}`;
      const res = await fetchFn(url, { headers: { 'User-Agent': 'grocery-price-compare/1.0' } });
      if (!res.ok) throw new Error(`Open Prices ${res.status} for ${item.id}`);
      const body = await res.json();
      for (const p of body.items || []) {
        const loc = p.location || {};
        if (cfg.country && loc.osm_address_country && loc.osm_address_country !== cfg.country) continue;
        const store = {
          id: 'osm:' + (loc.osm_type || '') + (loc.osm_id || p.location_id),
          name: loc.osm_name || loc.osm_brand || 'Unknown store',
          address: [loc.osm_address_city, loc.osm_address_country].filter(Boolean).join(', ') || null,
          lat: loc.osm_lat, lon: loc.osm_lon,
        };
        if (cfg.near && cfg.radiusKm) {
          const d = distanceKm(cfg.near, store);
          if (d == null || d > cfg.radiusKm) continue;
        }
        const perKg = p.price_per === 'KILOGRAM';
        const rec = makeRecord({
          source: 'openprices', store, item: item.id,
          product: item.name + ((p.labels_tags || []).includes('en:organic') ? ' (organic)' : ''),
          price: p.price, qty: 1, unit: perKg ? 'kg' : 'each', date: p.date,
          url: `https://prices.openfoodfacts.org/prices/${p.id}`,
        });
        if (rec) out.push(rec);
      }
      if (!body.pages || page >= body.pages) break;
    }
  }
  return out;
}

module.exports = { name: 'openprices', collect };
