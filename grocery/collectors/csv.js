'use strict';
// Prices you add yourself (weekly flyers, receipts, a store's website) in data/manual.csv:
// store,address,lat,lon,item,product,price,size,date,url
// e.g.  Aldi Main St,1 Main St,40.71,-74.00,tomatoes,Roma tomatoes,1.49,1 lb,2026-11-20,
const fs = require('fs');
const path = require('path');
const { makeRecord } = require('../lib/prices');
const { parseSize } = require('../lib/units');

function parseCsv(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const cells = [];
    let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q && c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = !q;
      else if (c === ',' && !q) { cells.push(cur); cur = ''; }
      else cur += c;
    }
    cells.push(cur);
    rows.push(cells.map((s) => s.trim()));
  }
  return rows;
}

async function collect(cfg = {}, ctx = {}) {
  const file = path.resolve(ctx.root || path.join(__dirname, '..'), cfg.file || 'data/manual.csv');
  if (!fs.existsSync(file)) return [];
  const [header, ...rows] = parseCsv(fs.readFileSync(file, 'utf8'));
  const col = Object.fromEntries(header.map((h, i) => [h.toLowerCase(), i]));
  const out = [];
  for (const r of rows) {
    const get = (k) => (col[k] == null ? '' : r[col[k]] || '');
    const size = parseSize(get('size') || '1 each');
    const rec = size && makeRecord({
      source: 'manual',
      store: { id: 'manual:' + get('store').toLowerCase(), name: get('store'), address: get('address'), lat: get('lat'), lon: get('lon') },
      item: get('item'), product: get('product'), price: get('price'), qty: size.qty, unit: size.unit, date: get('date') || undefined, url: get('url'),
    });
    if (rec) out.push(rec);
    else ctx.log && ctx.log(`csv: skipped row: ${r.join(',')}`);
  }
  return out;
}

module.exports = { name: 'csv', collect, parseCsv };
