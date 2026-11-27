// Download past Kalshi 15-minute BTC markets with 1-minute bid/ask candles, plus Coinbase
// 1-minute BTC prices for the same period. Cached in data/ and only new markets are fetched.
//
//   node fetch-history.js --days 30

const fs = require('fs');
const path = require('path');
const { kalshi, coinbase, num } = require('./lib/api');

const SERIES = 'KXBTC15M';
const BATCH = 24;
const DATA = path.join(__dirname, 'data');
const FILE = path.join(DATA, 'history.json');

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : def;
}

const toSec = (iso) => Math.floor(Date.parse(iso) / 1000);

async function listSettledMarkets(minCloseTs) {
  const out = [];
  let cursor;
  do {
    const r = await kalshi('/markets', { series_ticker: SERIES, status: 'settled', min_close_ts: minCloseTs, limit: 1000, cursor });
    out.push(...r.markets);
    cursor = r.cursor;
    process.stdout.write(`\r  markets listed: ${out.length}`);
  } while (cursor);
  process.stdout.write('\n');
  return out;
}

function parseCandles(candles, openTs) {
  // One row per minute of the market: row k holds the quotes at openTs + 60*k (end of minute k).
  const rows = [];
  for (const c of candles || []) {
    const k = Math.round((c.end_period_ts - openTs) / 60);
    if (k < 1 || k > 15) continue;
    rows[k] = {
      bid: num(c.yes_bid?.close_dollars),
      ask: num(c.yes_ask?.close_dollars),
      last: num(c.price?.close_dollars),
      vol: num(c.volume_fp) || 0,
    };
  }
  // Carry quotes forward over minutes with no candle.
  const filled = [];
  let prev = null;
  for (let k = 1; k <= 15; k++) {
    const r = rows[k] || (prev ? { ...prev, vol: 0 } : null);
    filled.push(r);
    if (r) prev = r;
  }
  return filled; // index 0 = end of minute 1 ... index 14 = end of minute 15 (close)
}

async function fetchCandles(markets) {
  // Batch endpoint: limit is tickers x window-minutes <= 10000, so group consecutive markets.
  markets.sort((a, b) => a.openTs - b.openTs);
  const batches = [];
  for (const m of markets) {
    const b = batches[batches.length - 1];
    const fits = b && b.length < BATCH && (b.length + 1) * ((m.closeTs - b[0].openTs) / 60 + 2) <= 9500;
    if (fits) b.push(m);
    else batches.push([m]);
  }
  let done = 0;
  for (const batch of batches) {
    const start = batch[0].openTs - 60;
    const end = Math.max(...batch.map((m) => m.closeTs)) + 60;
    const r = await kalshi('/markets/candlesticks', {
      market_tickers: batch.map((m) => m.ticker).join(','),
      start_ts: start,
      end_ts: end,
      period_interval: 1,
    });
    const byTicker = Object.fromEntries((r.markets || []).map((x) => [x.market_ticker || x.ticker, x.candlesticks]));
    for (const m of batch) m.minutes = parseCandles(byTicker[m.ticker], m.openTs);
    done += batch.length;
    process.stdout.write(`\r  candles: ${done}/${markets.length}`);
  }
  process.stdout.write('\n');
}

async function fetchBtc(fromTs, toTs, existing) {
  // Coinbase returns at most 300 candles per call: [time, low, high, open, close, volume].
  const btc = existing || {};
  let t = fromTs;
  const total = Math.ceil((toTs - fromTs) / 18000);
  let n = 0;
  while (t < toTs) {
    const end = Math.min(t + 300 * 60, toTs);
    if (!(String(t + 60) in btc && String(end) in btc)) {
      const rows = await coinbase('/products/BTC-USD/candles', {
        granularity: 60,
        start: new Date(t * 1000).toISOString(),
        end: new Date(end * 1000).toISOString(),
      });
      // Key by minute END time (= the price you'd know at that moment).
      for (const [time, , , , close] of rows) btc[time + 60] = close;
    }
    t = end;
    process.stdout.write(`\r  btc: ${++n}/${total}`);
  }
  process.stdout.write('\n');
  return btc;
}

async function main() {
  const days = Number(arg('days', 30));
  fs.mkdirSync(DATA, { recursive: true });
  const cache = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { markets: [], btc: {} };
  const have = new Set(cache.markets.map((m) => m.ticker));

  const since = Math.floor(Date.now() / 1000) - days * 86400;
  console.log(`Fetching ${SERIES} markets from the last ${days} days...`);
  const listed = await listSettledMarkets(since);
  const fresh = listed
    .filter((m) => !have.has(m.ticker) && m.floor_strike && (m.result === 'yes' || m.result === 'no'))
    .map((m) => ({
      ticker: m.ticker,
      openTs: toSec(m.open_time),
      closeTs: toSec(m.close_time),
      strike: Number(m.floor_strike),
      settle: num(m.expiration_value),
      result: m.result,
    }));
  console.log(`  new markets to download: ${fresh.length}`);
  await fetchCandles(fresh);

  const markets = [...cache.markets, ...fresh.filter((m) => m.minutes.some(Boolean))]
    .filter((m) => m.closeTs >= since)
    .sort((a, b) => a.openTs - b.openTs);

  // BTC history: 60 minutes before the first market (for volatility) to the last close.
  const btcFrom = Math.floor((markets[0].openTs - 3600) / 60) * 60;
  const btcTo = markets[markets.length - 1].closeTs;
  const btcAll = await fetchBtc(btcFrom, btcTo, cache.btc);
  const btc = {};
  for (const [k, v] of Object.entries(btcAll)) if (k >= btcFrom) btc[k] = v;

  fs.writeFileSync(FILE, JSON.stringify({ series: SERIES, fetchedAt: new Date().toISOString(), markets, btc }));
  const first = new Date(markets[0].openTs * 1000).toISOString();
  const lastT = new Date(btcTo * 1000).toISOString();
  console.log(`Saved ${markets.length} markets (${first} → ${lastT}) to ${path.relative(process.cwd(), FILE)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
