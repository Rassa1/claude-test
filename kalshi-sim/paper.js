// Live paper trader: watches the current Kalshi 15-minute BTC market in real time, runs each
// strategy against live quotes, and records the trades it WOULD make (no real orders, no key).
// Positions settle from Kalshi's official result. State survives restarts.
//
//   node paper.js                 # runs data/best.json + each strategy's defaults
//   node paper.js --config my.json   # [{ "name": "...", "strategy": "value", "params": {...} }, ...]
//   node paper.js --report        # summary of everything recorded so far
//   node paper.js --stake 25 --every 5

const fs = require('fs');
const path = require('path');
const { kalshi, coinbase, sleep, num } = require('./lib/api');
const { realizedVol, fairProbUp, makeSnap, fee, summarize, VOL_LOOKBACKS } = require('./lib/engine');
const { strategies } = require('./lib/strategies');
const { DATA, arg, money, pct, fmtParams, table } = require('./lib/cli');

const SERIES = 'KXBTC15M';
const STATE = path.join(DATA, 'paper-state.json');
const LOG = path.join(DATA, 'paper-log.jsonl');

function loadConfigs() {
  if (arg('config')) return JSON.parse(fs.readFileSync(arg('config'), 'utf8'));
  const list = [];
  const bestFile = path.join(DATA, 'best.json');
  if (fs.existsSync(bestFile)) {
    const b = JSON.parse(fs.readFileSync(bestFile, 'utf8'));
    list.push({ name: `best-${b.strategy}`, strategy: b.strategy, params: b.params });
  }
  for (const [name, s] of Object.entries(strategies)) list.push({ name: `${name}-default`, strategy: name, params: s.defaults });
  return list;
}

const loadState = () => (fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : { open: [], closed: [], startedAt: new Date().toISOString() });
const saveState = (st) => fs.writeFileSync(STATE, JSON.stringify(st, null, 1));
const log = (ev) => fs.appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), ...ev }) + '\n');

function report(st) {
  const names = [...new Set([...st.closed, ...st.open].map((t) => t.config))];
  console.log(`Paper trading since ${st.startedAt}\n`);
  console.log(
    table(
      names.map((n) => {
        const s = summarize(st.closed.filter((t) => t.config === n));
        return { config: n, trades: s.trades, win: pct(s.winRate), pnl: money(s.pnl), fees: money(s.fees), open: st.open.filter((t) => t.config === n).length };
      }),
      ['config', 'trades', 'win', 'pnl', 'fees', 'open'],
    ),
  );
}

// BTC 1-minute closes keyed by minute end time, refreshed once a minute (for volatility).
let btcMinutes = {};
let btcFetchedMinute = 0;
async function refreshBtcMinutes() {
  const minute = Math.floor(Date.now() / 60000);
  if (minute === btcFetchedMinute) return;
  const rows = await coinbase('/products/BTC-USD/candles', { granularity: 60 });
  btcMinutes = {};
  for (const [time, , , , close] of rows) btcMinutes[time + 60] = close;
  btcFetchedMinute = minute;
}

async function currentMarket() {
  const r = await kalshi('/markets', { series_ticker: SERIES, status: 'open', limit: 10 });
  const now = Date.now();
  return r.markets.find((m) => Date.parse(m.open_time) <= now && now < Date.parse(m.close_time)) || null;
}

async function settle(st) {
  const due = [...new Set(st.open.filter((p) => Date.now() / 1000 > p.closeTs).map((p) => p.ticker))];
  for (const ticker of due) {
    const { market } = await kalshi(`/markets/${ticker}`);
    if (market.result !== 'yes' && market.result !== 'no') continue;
    for (const p of st.open.filter((x) => x.ticker === ticker)) {
      const won = p.side === market.result;
      const pnl = Math.round((p.contracts * (won ? 1 : 0) - p.cost - p.fees) * 100) / 100;
      const t = { ...p, exit: won ? 1 : 0, how: won ? 'settled win' : 'settled loss', pnl, result: market.result };
      st.closed.push(t);
      log({ type: 'settle', ...t });
      console.log(`  ✔ ${p.config}: ${ticker} ${p.side.toUpperCase()} ${t.how} ${money(pnl)}`);
    }
    st.open = st.open.filter((x) => x.ticker !== ticker);
  }
}

async function tick(st, configs, opts) {
  await refreshBtcMinutes();
  const [m, ticker] = await Promise.all([currentMarket(), coinbase('/products/BTC-USD/ticker')]);
  await settle(st);
  if (!m || !m.floor_strike) return console.log(`${new Date().toISOString().slice(11, 19)}  waiting for next market...`);

  const now = Date.now() / 1000;
  const openTs = Date.parse(m.open_time) / 1000;
  const closeTs = Date.parse(m.close_time) / 1000;
  const spot = Number(ticker.price);
  const lastMin = Math.floor(now / 60) * 60;
  const btcAt = (ts) => (ts >= lastMin ? spot : btcMinutes[ts] ?? btcMinutes[ts - 60] ?? null);
  const vol = {};
  for (const lb of VOL_LOOKBACKS) vol[lb] = realizedVol(btcAt, lastMin, lb);
  const s = makeSnap({
    minute: Math.floor((now - openTs) / 60),
    minsLeft: (closeTs - now) / 60,
    yesBid: num(m.yes_bid_dollars),
    yesAsk: num(m.yes_ask_dollars),
    spot,
    strike: Number(m.floor_strike),
    vol,
    ts: now,
  });
  if (!(s.yesAsk > 0) || s.yesAsk > 1) return;

  for (const c of configs) {
    const strat = strategies[c.strategy];
    const pos = st.open.find((p) => p.config === c.name && p.ticker === m.ticker) || null;
    const done = st.closed.some((p) => p.config === c.name && p.ticker === m.ticker);
    if (done && !pos) continue; // one round trip per market, like the backtest
    const d = strat.decide(s, c.params, pos);
    if (!d) continue;
    if (d.action === 'buy' && !pos) {
      const price = d.side === 'yes' ? s.yesAsk : s.noAsk;
      const contracts = Math.floor(opts.stake / price);
      if (contracts < 1 || price >= 1) continue;
      const p = { config: c.name, ticker: m.ticker, closeTs, side: d.side, entryMinute: s.minute, entry: price, contracts, cost: contracts * price, fees: fee(contracts, price), why: d.why, spot, strike: s.strike };
      st.open.push(p);
      log({ type: 'buy', ...p });
      console.log(`  ▶ ${c.name}: BUY ${contracts} ${d.side.toUpperCase()} @ ${price} (${d.why})`);
    } else if (d.action === 'sell' && pos) {
      const price = pos.side === 'yes' ? s.yesBid : s.noBid;
      const f = price > 0 ? fee(pos.contracts, price) : 0;
      const t = { ...pos, fees: pos.fees + f, exit: price, how: `sold m${s.minute} (${d.why})` };
      t.pnl = Math.round((t.contracts * price - t.cost - t.fees) * 100) / 100;
      st.open = st.open.filter((x) => x !== pos);
      st.closed.push(t);
      log({ type: 'sell', ...t });
      console.log(`  ◀ ${c.name}: SELL ${pos.contracts} ${pos.side.toUpperCase()} @ ${price} ${money(t.pnl)}`);
    }
  }

  const fair = fairProbUp(spot, s.strike, vol[30], s.minsLeft);
  const total = summarize(st.closed).pnl;
  console.log(
    `${new Date().toISOString().slice(11, 19)}  ${m.ticker}  min ${s.minute}  BTC ${spot.toFixed(2)} vs ${s.strike.toFixed(2)} (${s.moveBps.toFixed(1)}bps)  YES ${s.yesBid}/${s.yesAsk}  model ${fair == null ? '-' : fair.toFixed(2)}  open ${st.open.length}  closed ${st.closed.length}  P&L ${money(total)}`,
  );
}

async function main() {
  fs.mkdirSync(DATA, { recursive: true });
  const st = loadState();
  if (arg('report')) return report(st);
  const configs = loadConfigs();
  const opts = { stake: Number(arg('stake', 10)) };
  const every = Number(arg('every', 5)) * 1000;
  console.log(`Paper trading ${SERIES} with ${money(opts.stake)} per trade. Configs:`);
  for (const c of configs) console.log(`  ${c.name}: ${fmtParams(c.params)}`);
  console.log('Ctrl+C to stop; `node paper.js --report` for results.\n');
  for (;;) {
    try {
      await tick(st, configs, opts);
      saveState(st);
    } catch (e) {
      console.log(`  (error: ${e.message.slice(0, 160)}; retrying)`);
    }
    await sleep(every);
  }
}

main();
