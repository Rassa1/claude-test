'use strict';
// Kroger public API (developer.kroger.com, free key). Covers the Kroger family of stores:
// Kroger, Ralphs, Fred Meyer, King Soopers, Fry's, Smith's, QFC, Harris Teeter, Mariano's, Food 4 Less and more.
// Needs env KROGER_CLIENT_ID and KROGER_CLIENT_SECRET, and "zip" in config.json.
const { CATALOG, matchItem } = require('../lib/catalog');
const { makeRecord } = require('../lib/prices');
const { parseSize } = require('../lib/units');

const API = 'https://api.kroger.com/v1';

async function token(fetchFn, id, secret) {
  const res = await fetchFn(`${API}/connect/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64') },
    body: 'grant_type=client_credentials&scope=product.compact',
  });
  if (!res.ok) throw new Error(`Kroger auth failed (${res.status})`);
  return (await res.json()).access_token;
}

// One product from the API -> record, or null when it isn't the catalog item or has no price.
function toRecord(p, item, store) {
  if (!matchItem(item, p.description)) return null;
  const it = (p.items || [])[0];
  if (!it || !it.price) return null;
  const price = it.price.promo > 0 ? it.price.promo : it.price.regular;
  const size = it.soldBy === 'WEIGHT' ? { qty: 1, unit: 'lb' } : parseSize(it.size);
  if (!size) return null;
  return makeRecord({
    source: 'kroger', store, item: item.id, product: p.description, price, qty: size.qty, unit: size.unit,
    url: `https://www.kroger.com/p/${p.productId}`,
  });
}

async function collect(cfg = {}, ctx = {}) {
  const fetchFn = ctx.fetch || fetch;
  const id = process.env.KROGER_CLIENT_ID, secret = process.env.KROGER_CLIENT_SECRET;
  if (!id || !secret) throw new Error('set KROGER_CLIENT_ID and KROGER_CLIENT_SECRET');
  if (!cfg.zip) throw new Error('set collectors.kroger.zip in config.json');
  const auth = { Authorization: 'Bearer ' + (await token(fetchFn, id, secret)) };
  const get = async (url) => {
    const res = await fetchFn(url, { headers: auth });
    if (!res.ok) throw new Error(`Kroger ${res.status} for ${url}`);
    return res.json();
  };

  const locs = await get(`${API}/locations?filter.zipCode.near=${encodeURIComponent(cfg.zip)}&filter.radiusInMiles=${cfg.radiusMiles || 10}&filter.limit=${cfg.maxStores || 5}`);
  const out = [];
  for (const l of locs.data || []) {
    const a = l.address || {};
    const store = {
      id: 'kroger:' + l.locationId, name: l.name, chain: l.chain,
      address: [a.addressLine1, a.city, a.state, a.zipCode].filter(Boolean).join(', '),
      lat: l.geolocation && l.geolocation.latitude, lon: l.geolocation && l.geolocation.longitude,
    };
    for (const item of CATALOG) {
      const term = item.search || item.name.replace(/\(.*?\)/g, '').trim();
      const body = await get(`${API}/products?filter.term=${encodeURIComponent(term)}&filter.locationId=${l.locationId}&filter.limit=${cfg.perItem || 20}`);
      for (const p of body.data || []) {
        const r = toRecord(p, item, store);
        if (r) out.push(r);
      }
    }
  }
  return out;
}

module.exports = { name: 'kroger', collect, toRecord };
