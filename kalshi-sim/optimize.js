// Search strategy settings for the most profit on past data.
//
// To avoid fooling ourselves, settings are chosen on the first part of the history (train) and
// then checked on the most recent part they never saw (test). A config that only does well
// on train is overfit; trust the test column.
//
//   node optimize.js                      # all strategies, 3000 random configs each
//   node optimize.js --strategy value --samples 8000 --train 0.7 --minTrades 50

const fs = require('fs');
const path = require('path');
const { loadHistory, simulateMarket, summarize } = require('./lib/engine');
const { strategies, validParams } = require('./lib/strategies');
const { DATA, arg, money, pct, fmtParams, table } = require('./lib/cli');

// Small deterministic RNG so runs are repeatable.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

function sampleConfigs(strat, n, rand) {
  const keys = Object.keys(strat.space);
  const seen = new Set();
  const out = [strat.defaults];
  seen.add(JSON.stringify(strat.defaults));
  for (let tries = 0; out.length < n && tries < n * 20; tries++) {
    const p = {};
    for (const k of keys) p[k] = strat.space[k][Math.floor(rand() * strat.space[k].length)];
    const key = JSON.stringify(p);
    if (seen.has(key) || !validParams(p)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

function run(markets, strat, params, stake) {
  const trades = [];
  for (const m of markets) {
    const t = simulateMarket(m.snaps, m.result, strat, params, { stake });
    if (t) trades.push(t);
  }
  return summarize(trades);
}

function main() {
  const h = loadHistory(path.join(DATA, 'history.json'));
  const stake = Number(arg('stake', 10));
  const samples = Number(arg('samples', 3000));
  const trainFrac = Number(arg('train', 0.75));
  const minTrades = Number(arg('minTrades', 40));
  const names = arg('strategy') ? [arg('strategy')] : Object.keys(strategies);

  const cut = Math.floor(h.markets.length * trainFrac);
  const train = h.markets.slice(0, cut);
  const test = h.markets.slice(cut);
  const d = (m) => new Date(m.openTs * 1000).toISOString().slice(0, 10);
  console.log(`Train: ${train.length} markets (${d(train[0])} → ${d(train[train.length - 1])})`);
  console.log(`Test:  ${test.length} markets (${d(test[0])} → ${d(test[test.length - 1])})  stake ${money(stake)}/trade\n`);

  const leaders = [];
  for (const name of names) {
    const strat = strategies[name];
    const configs = sampleConfigs(strat, samples, rng(42));
    const scored = [];
    for (const params of configs) {
      const tr = run(train, strat, params, stake);
      if (tr.trades >= minTrades * trainFrac) scored.push({ params, tr });
    }
    scored.sort((a, b) => b.tr.pnl - a.tr.pnl);
    const top = scored.slice(0, 8).map((x) => ({ ...x, te: run(test, strat, x.params, stake) }));
    for (const x of top) leaders.push({ strategy: name, ...x });

    console.log(`== ${name}: ${strat.describe}  (${configs.length} configs tried)`);
    console.log(
      table(
        top.map((x, i) => ({
          '#': i + 1,
          'train P&L': money(x.tr.pnl),
          'train n': x.tr.trades,
          'train win': pct(x.tr.winRate),
          'test P&L': money(x.te.pnl),
          'test n': x.te.trades,
          'test win': pct(x.te.winRate),
          'test ROI': pct(x.te.roi),
        })),
        ['#', 'train P&L', 'train n', 'train win', 'test P&L', 'test n', 'test win', 'test ROI'],
      ),
    );
    top.slice(0, 3).forEach((x, i) => console.log(`  #${i + 1}: ${fmtParams(x.params)}`));
    console.log();
  }

  // Best = top train performer that also made money on the unseen test period.
  const pick = leaders.filter((x) => x.te.pnl > 0).sort((a, b) => b.tr.pnl - a.tr.pnl)[0];
  if (!pick) {
    console.log('No config was profitable on both train and test. Nothing saved to best.json.');
    return;
  }
  const full = run(h.markets, strategies[pick.strategy], pick.params, stake);
  const best = { strategy: pick.strategy, params: pick.params, stake, train: pick.tr, test: pick.te, full, chosenAt: new Date().toISOString() };
  fs.writeFileSync(path.join(DATA, 'best.json'), JSON.stringify(best, null, 2));
  console.log(`Best (saved to data/best.json): ${pick.strategy}  ${fmtParams(pick.params)}`);
  console.log(`  train ${money(pick.tr.pnl)} on ${pick.tr.trades} trades | test ${money(pick.te.pnl)} on ${pick.te.trades} trades | full month ${money(full.pnl)}, win ${pct(full.winRate)}, max drawdown ${money(full.maxDD)}`);
}

main();
