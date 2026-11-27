// Small HTTP helpers for Kalshi (public market data, no key needed) and Coinbase (BTC spot).
// Behind an HTTPS proxy, run node with NODE_USE_ENV_PROXY=1 (the npm scripts do this).

const KALSHI = 'https://api.elections.kalshi.com/trade-api/v2';
const COINBASE = 'https://api.exchange.coinbase.com';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let last = 0;
const MIN_GAP_MS = 110; // ~9 requests/sec, under both public rate limits

async function getJson(url, tries = 5) {
  for (let i = 0; i < tries; i++) {
    const wait = last + MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'kalshi-sim/1.0', Accept: 'application/json' } });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return await res.json();
    } catch (err) {
      if (i === tries - 1) throw new Error(`${url}: ${err.message}`);
      await sleep(500 * 2 ** i);
    }
  }
}

const qs = (o) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');

const kalshi = (path, params = {}) => getJson(`${KALSHI}${path}${Object.keys(params).length ? '?' + qs(params) : ''}`);
const coinbase = (path, params = {}) => getJson(`${COINBASE}${path}${Object.keys(params).length ? '?' + qs(params) : ''}`);

const num = (x) => (x === undefined || x === null || x === '' ? null : Number(x));

module.exports = { kalshi, coinbase, sleep, num };
