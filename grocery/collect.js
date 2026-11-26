'use strict';
// Runs every enabled collector and saves all prices to data/prices.json.
// Usage: node collect.js
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const COLLECTORS = {
  demo: require('./collectors/demo'),
  csv: require('./collectors/csv'),
  openprices: require('./collectors/openprices'),
  kroger: require('./collectors/kroger'),
};

function loadConfig(file = path.join(ROOT, 'config.json')) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

async function collectAll(config = loadConfig(), ctx = {}) {
  const log = ctx.log || console.log;
  const records = [];
  const sources = {};
  for (const [name, cfg] of Object.entries(config.collectors || {})) {
    if (!cfg || !cfg.enabled) continue;
    const c = COLLECTORS[name];
    if (!c) { log(`unknown collector "${name}"`); continue; }
    try {
      const got = await c.collect(cfg, { ...ctx, root: ROOT, log });
      records.push(...got);
      sources[name] = { ok: true, count: got.length };
      log(`${name}: ${got.length} prices`);
    } catch (e) {
      sources[name] = { ok: false, error: e.message };
      log(`${name}: failed: ${e.message}`);
    }
  }
  return { updatedAt: new Date().toISOString(), sources, records };
}

async function collectAndSave(config, ctx) {
  const data = await collectAll(config, ctx);
  const file = path.join(ROOT, 'data', 'prices.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
  return data;
}

if (require.main === module) collectAndSave().catch((e) => { console.error(e); process.exit(1); });

module.exports = { collectAll, collectAndSave, loadConfig, COLLECTORS };
