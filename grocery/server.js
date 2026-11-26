'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { CATALOG } = require('./lib/catalog');
const { bestStores, filterNear } = require('./lib/optimizer');
const { collectAndSave, loadConfig } = require('./collect');

const PUBLIC = path.join(__dirname, 'public');
const DATA = path.join(__dirname, 'data', 'prices.json');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

function createServer({ getData }) {
  const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  const nearFrom = (q) => (q.lat != null && q.lon != null ? { lat: Number(q.lat), lon: Number(q.lon) } : null);

  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const q = Object.fromEntries(url.searchParams);

    if (url.pathname === '/api/catalog') return json(res, 200, CATALOG.map(({ id, name, unit }) => ({ id, name, unit })));
    if (url.pathname === '/api/status') {
      const d = getData();
      return json(res, 200, { updatedAt: d.updatedAt, sources: d.sources, count: d.records.length, stores: new Set(d.records.map((r) => r.store.id)).size });
    }
    if (url.pathname === '/api/prices') {
      const recs = filterNear(getData().records, nearFrom(q), Number(q.radiusKm) || 0);
      return json(res, 200, q.item ? recs.filter((r) => r.item === q.item) : recs);
    }
    if (url.pathname === '/api/best') {
      // ?items=tomatoes:2,onions:1&lat=..&lon=..&radiusKm=..
      const list = String(q.items || '').split(',').filter(Boolean).map((s) => {
        const [item, qty] = s.split(':');
        return { item, qty: qty ? Number(qty) : 1 };
      });
      if (!list.length) return json(res, 400, { error: 'pick at least one item' });
      return json(res, 200, bestStores(getData().records, list, { near: nearFrom(q), radiusKm: Number(q.radiusKm) || 0 }));
    }

    const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : path.normalize(url.pathname));
    if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
}

if (require.main === module) {
  const config = loadConfig();
  let data = { updatedAt: null, sources: {}, records: [] };
  try { data = JSON.parse(fs.readFileSync(DATA, 'utf8')); } catch {}
  const refresh = () => collectAndSave(config).then((d) => { data = d; }).catch((e) => console.error('refresh failed:', e.message));
  refresh();
  setInterval(refresh, (config.refreshHours || 12) * 3600e3).unref();
  const port = process.env.PORT || config.port || 3100;
  createServer({ getData: () => data }).listen(port, () => console.log(`Grocery prices on http://localhost:${port}`));
}

module.exports = { createServer };
