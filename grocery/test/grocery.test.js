'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseSize, toItemUnits } = require('../lib/units');
const { byId, matchItem } = require('../lib/catalog');
const { makeRecord } = require('../lib/prices');
const { bestStores } = require('../lib/optimizer');
const kroger = require('../collectors/kroger');
const openprices = require('../collectors/openprices');
const demo = require('../collectors/demo');
const { createServer } = require('../server');

test('parses package sizes', () => {
  assert.deepStrictEqual(parseSize('16 oz'), { qty: 16, unit: 'oz' });
  assert.deepStrictEqual(parseSize('1/2 gal'), { qty: 0.5, unit: 'gal' });
  assert.deepStrictEqual(parseSize('3 lb bag'), { qty: 3, unit: 'lb' });
  assert.deepStrictEqual(parseSize('12 ct'), { qty: 12, unit: 'ct' });
  assert.deepStrictEqual(parseSize('64 fl oz'), { qty: 64, unit: 'floz' });
  assert.deepStrictEqual(parseSize('each'), { qty: 1, unit: 'each' });
});

test('converts to item units', () => {
  assert.strictEqual(toItemUnits(32, 'oz', byId.get('tomatoes')), 2);
  assert.strictEqual(toItemUnits(12, 'ct', byId.get('eggs')), 1);
  assert.ok(Math.abs(toItemUnits(1, 'kg', byId.get('onions')) - 2.20462) < 1e-6);
  assert.ok(Math.abs(toItemUnits(3, 'each', byId.get('tomatoes')) - 0.99) < 1e-9);
  assert.strictEqual(toItemUnits(1, 'lb', byId.get('milk')), null);
});

test('matches products to items', () => {
  assert.ok(matchItem(byId.get('tomatoes'), 'Roma Tomatoes'));
  assert.ok(!matchItem(byId.get('tomatoes'), 'Hunts Diced Tomatoes'));
  assert.ok(matchItem(byId.get('onions'), 'Yellow Onion'));
  assert.ok(!matchItem(byId.get('onions'), 'Onion Powder'));
});

const rec = (store, item, price, qty = 1, unit = 'lb') => makeRecord({ source: 't', store: { id: store, name: store }, item, price, qty, unit });

test('picks the one store cheapest for all selected items', () => {
  const records = [
    rec('A', 'tomatoes', 1.0), rec('A', 'onions', 3.0), // A: cheapest tomatoes, total 4 for 1lb each
    rec('B', 'tomatoes', 1.5), rec('B', 'onions', 1.0), // B: total 2.5
    rec('C', 'tomatoes', 0.5),                          // C: no onions
  ];
  const r = bestStores(records, [{ item: 'tomatoes', qty: 1 }, { item: 'onions', qty: 1 }]);
  assert.strictEqual(r.best.store.id, 'B');
  assert.strictEqual(r.best.total, 2.5);
  assert.deepStrictEqual(r.ranked.map((s) => s.store.id), ['B', 'A', 'C']);
  assert.strictEqual(r.split.total, 1.5); // C tomatoes + B onions
});

test('quantities change the winner', () => {
  const records = [rec('A', 'tomatoes', 1.0), rec('A', 'onions', 3.0), rec('B', 'tomatoes', 2.0), rec('B', 'onions', 1.0)];
  const r = bestStores(records, [{ item: 'tomatoes', qty: 5 }, { item: 'onions', qty: 1 }]);
  assert.strictEqual(r.best.store.id, 'A'); // 5+3=8 vs 10+1=11
});

test('no store has everything: best is null, closest match first', () => {
  const r = bestStores([rec('A', 'tomatoes', 1), rec('B', 'onions', 1)], [{ item: 'tomatoes', qty: 1 }, { item: 'onions', qty: 1 }]);
  assert.strictEqual(r.best, null);
  assert.strictEqual(r.ranked[0].missing.length, 1);
});

test('kroger: maps API products, skips wrong matches', () => {
  const store = { id: 'kroger:1', name: 'Kroger' };
  const item = byId.get('tomatoes');
  const byWeight = kroger.toRecord({ productId: '1', description: 'Roma Tomato', items: [{ soldBy: 'WEIGHT', price: { regular: 1.49, promo: 0 } }] }, item, store);
  assert.strictEqual(byWeight.unitPrice, 1.49);
  const pack = kroger.toRecord({ productId: '2', description: 'Cherry Tomatoes', items: [{ size: '10 oz', price: { regular: 2.5, promo: 2 } }] }, item, store);
  assert.strictEqual(pack.unitPrice, 3.2);
  assert.strictEqual(kroger.toRecord({ productId: '3', description: 'Diced Tomatoes', items: [{ size: '14.5 oz', price: { regular: 1 } }] }, item, store), null);
});

test('openprices: reads per-kg and per-unit prices', async () => {
  const page = { pages: 1, items: [
    { id: 9, price: 4.4, price_per: 'KILOGRAM', date: '2026-11-01', location: { osm_type: 'NODE', osm_id: 5, osm_name: 'Shop X', osm_lat: 1, osm_lon: 2 } },
    { id: 10, price: 0.5, price_per: 'UNIT', date: '2026-11-02', location: { osm_type: 'NODE', osm_id: 6, osm_name: 'Shop Y' } },
  ] };
  const fakeFetch = async (url) => ({ ok: true, json: async () => (url.includes('en%3Atomatoes') ? page : { items: [], pages: 1 }) });
  const recs = await openprices.collect({}, { fetch: fakeFetch });
  assert.strictEqual(recs.length, 2);
  assert.strictEqual(recs[0].unitPrice, 1.9958); // 4.4 / 2.20462
  assert.strictEqual(recs[1].unitPrice, 1.5152); // 0.5 / 0.33
});

test('server answers best-store requests', async () => {
  const records = await demo.collect();
  const srv = createServer({ getData: () => ({ updatedAt: 'x', sources: {}, records }) }).listen(0);
  const port = srv.address().port;
  const r = await (await fetch(`http://localhost:${port}/api/best?items=tomatoes:2,onions:1`)).json();
  assert.ok(r.best && r.best.lines.length === 2);
  const res = await fetch(`http://localhost:${port}/../server.js`);
  assert.notStrictEqual(res.status, 200);
  srv.close();
});
