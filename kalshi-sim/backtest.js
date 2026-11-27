// Replay a strategy over downloaded history and show what it would have made.
//
//   node backtest.js                                   # best config from optimize.js (or value defaults)
//   node backtest.js --strategy band --params '{"minPrice":0.85}'
//   node backtest.js --days 2 --stake 25 --trades     # last 2 days, $25 per trade, list every trade

const fs = require('fs');
const path = require('path');
const { loadHistory, simulateMarket, summarize } = require('./lib/engine');
const { strategies } = require('./lib/strategies');
const { DATA, arg, money, pct, fmtParams, table } = require('./lib/cli');

function pickConfig() {
  const bestFile = path.join(DATA, 'best.json');
  if (!arg('strategy') && fs.existsSync(bestFile)) {
    const best = JSON.parse(fs.readFileSync(bestFile, 'utf8'));
    return { name: best.strategy, params: { ...best.params, ...JSON.parse(arg('params', '{}')) } };
  }
  const name = arg('strategy', 'value');
  if (!strategies[name]) throw new Error(`Unknown strategy "${name}". Options: ${Object.keys(strategies).join(', ')}`);
  return { name, params: { ...strategies[name].defaults, ...JSON.parse(arg('params', '{}')) } };
}

function main() {
  const h = loadHistory(path.join(DATA, 'history.json'));
  const { name, params } = pickConfig();
  const stake = Number(arg('stake', 10));
  const days = arg('days') ? Number(arg('days')) : null;
  const lastTs = h.markets[h.markets.length - 1].closeTs;
  const markets = days ? h.markets.filter((m) => m.openTs >= lastTs - days * 86400) : h.markets;

  const trades = [];
  for (const m of markets) {
    const t = simulateMarket(m.snaps, m.result, strategies[name], params, { stake, slip: Number(arg('slip', 0)) });
    if (t) trades.push({ ...t, ticker: m.ticker, openTs: m.openTs });
  }
  const s = summarize(trades);

  console.log(`Strategy: ${name}  ${fmtParams(params)}`);
  console.log(`Markets: ${markets.length}  (${new Date(markets[0].openTs * 1000).toISOString().slice(0, 16)} → ${new Date(lastTs * 1000).toISOString().slice(0, 16)} UTC)  stake ${money(stake)}/trade\n`);

  if (arg('trades')) {
    console.log(
      table(
        trades.map((t) => ({
          time: new Date(t.openTs * 1000).toISOString().slice(5, 16).replace('T', ' '),
          side: t.side,
          min: t.entryMinute,
          price: t.entry.toFixed(3),
          qty: t.contracts,
          result: t.how,
          pnl: money(t.pnl),
        })),
        ['time', 'side', 'min', 'price', 'qty', 'result', 'pnl'],
      ),
      '\n',
    );
  }

  const byDay = {};
  for (const t of trades) {
    const d = new Date(t.openTs * 1000).toISOString().slice(0, 10);
    (byDay[d] ||= []).push(t);
  }
  let cum = 0;
  console.log(
    table(
      Object.entries(byDay).map(([d, ts]) => {
        const x = summarize(ts);
        cum += x.pnl;
        return { day: d, trades: x.trades, win: pct(x.winRate), pnl: money(x.pnl), total: money(cum) };
      }),
      ['day', 'trades', 'win', 'pnl', 'total'],
    ),
  );
  console.log(`\nTrades ${s.trades} | win rate ${pct(s.winRate)} | P&L ${money(s.pnl)} (fees ${money(s.fees)}) | ROI ${pct(s.roi)} | avg ${money(s.avg)}/trade | max drawdown ${money(s.maxDD)}`);
}

main();
