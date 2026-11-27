const test = require('node:test');
const assert = require('node:assert');
const { fee, normCdf, fairProbUp, simulateMarket, makeSnap } = require('../lib/engine');
const { strategies } = require('../lib/strategies');

test('Kalshi taker fee rounds up to the cent', () => {
  assert.strictEqual(fee(100, 0.5), 1.75);
  assert.strictEqual(fee(1, 0.5), 0.02);
  assert.strictEqual(fee(10, 0.9), 0.07);
});

test('fair probability is 50% at the strike and rises above it', () => {
  assert.ok(Math.abs(normCdf(0) - 0.5) < 1e-6);
  assert.ok(Math.abs(fairProbUp(100, 100, 0.001, 5) - 0.5) < 1e-6);
  assert.ok(fairProbUp(100.2, 100, 0.001, 5) > 0.6);
});

const snap = (minute, yesBid, yesAsk) => makeSnap({ minute, minsLeft: 15 - minute, yesBid, yesAsk, spot: 100, strike: 100, vol: {} });

test('hold to settlement: win pays $1 per contract minus cost and fee', () => {
  const t = simulateMarket([snap(10, 0.84, 0.85)], 'yes', strategies.band, { ...strategies.band.defaults }, { stake: 10 });
  assert.strictEqual(t.contracts, 11);
  assert.strictEqual(t.pnl, Math.round((11 - 11 * 0.85 - fee(11, 0.85)) * 100) / 100);
});

test('stop loss sells at the bid before settlement', () => {
  const p = { ...strategies.band.defaults, stopLoss: 0.2 };
  const t = simulateMarket([snap(10, 0.84, 0.85), snap(11, 0.6, 0.62)], 'yes', strategies.band, p, { stake: 10 });
  assert.strictEqual(t.exit, 0.6);
  assert.match(t.how, /stop loss/);
});
