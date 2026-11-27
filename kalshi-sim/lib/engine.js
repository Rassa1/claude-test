// Shared simulation pieces used by the backtester, the optimizer and the live paper trader.

const VOL_LOOKBACKS = [15, 30, 60];

// Kalshi taker fee: 0.07 x contracts x P x (1 - P), rounded up to the next cent.
function fee(contracts, price, rate = 0.07) {
  return Math.ceil(rate * contracts * price * (1 - price) * 100 - 1e-9) / 100;
}

// Standard normal CDF (Abramowitz-Stegun 7.1.26).
function normCdf(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

// Per-minute realized volatility of log returns over the `lookback` minutes ending at ts.
function realizedVol(btcAt, ts, lookback) {
  let sum = 0;
  let sum2 = 0;
  let n = 0;
  let prev = btcAt(ts - lookback * 60);
  for (let t = ts - (lookback - 1) * 60; t <= ts; t += 60) {
    const p = btcAt(t);
    if (prev && p) {
      const r = Math.log(p / prev);
      sum += r;
      sum2 += r * r;
      n++;
    }
    prev = p;
  }
  if (n < 5) return null;
  return Math.sqrt(Math.max(sum2 / n - (sum / n) ** 2, 0));
}

// Chance BTC finishes at/above the strike. Settlement averages the final 60s, which trims
// the effective remaining variance by roughly 2/3 of a minute.
function fairProbUp(spot, strike, volPerMin, minsLeft, volMult = 1) {
  if (!spot || !strike || !volPerMin) return null;
  const tau = Math.max(minsLeft - 2 / 3, 1 / 60);
  const sd = volPerMin * volMult * Math.sqrt(tau);
  return normCdf(Math.log(spot / strike) / sd);
}

function btcLookup(btc) {
  return (ts) => btc[ts] ?? btc[ts - 60] ?? null;
}

// Decision points for one historical market: the quotes at the end of minutes 1..14.
function buildSnapshots(market, btcAt) {
  const snaps = [];
  for (let k = 1; k <= 14; k++) {
    const q = market.minutes[k - 1];
    if (!q || q.bid === null || q.ask === null) continue;
    const ts = market.openTs + 60 * k;
    const vol = {};
    for (const lb of VOL_LOOKBACKS) vol[lb] = realizedVol(btcAt, ts, lb);
    snaps.push(makeSnap({ minute: k, minsLeft: 15 - k, yesBid: q.bid, yesAsk: q.ask, spot: btcAt(ts), strike: market.strike, vol, ts }));
  }
  return snaps;
}

function makeSnap(s) {
  return { ...s, noBid: round3(1 - s.yesAsk), noAsk: round3(1 - s.yesBid), moveBps: s.spot && s.strike ? (s.spot / s.strike - 1) * 1e4 : null };
}

const round3 = (x) => Math.round(x * 1000) / 1000;

// Run one strategy over one market. Returns the trade (or null).
function simulateMarket(snaps, result, strategy, params, opts = {}) {
  const stake = opts.stake ?? 10;
  const slip = opts.slip ?? 0;
  let pos = null;
  for (const s of snaps) {
    const d = strategy.decide(s, params, pos);
    if (!d) continue;
    if (d.action === 'buy' && !pos) {
      const price = Math.min(round3((d.side === 'yes' ? s.yesAsk : s.noAsk) + slip), 0.999);
      if (price <= 0 || price >= 1) continue;
      const contracts = Math.floor(stake / price);
      if (contracts < 1) continue;
      pos = { side: d.side, entryMinute: s.minute, entry: price, contracts, cost: contracts * price, fees: fee(contracts, price), why: d.why };
    } else if (d.action === 'sell' && pos) {
      const price = Math.max(round3((pos.side === 'yes' ? s.yesBid : s.noBid) - slip), 0);
      const f = price > 0 ? fee(pos.contracts, price) : 0;
      pos.fees += f;
      return close(pos, price, `sold m${s.minute} (${d.why})`, s.minute);
    }
  }
  if (!pos) return null;
  const won = pos.side === result;
  return close(pos, won ? 1 : 0, won ? 'settled win' : 'settled loss', 15);
}

function close(pos, exitPrice, how, exitMinute) {
  const pnl = pos.contracts * exitPrice - pos.cost - pos.fees;
  return { ...pos, exit: exitPrice, exitMinute, how, pnl: Math.round(pnl * 100) / 100 };
}

function summarize(trades) {
  const n = trades.length;
  const pnl = trades.reduce((a, t) => a + t.pnl, 0);
  const cost = trades.reduce((a, t) => a + t.cost, 0);
  const fees = trades.reduce((a, t) => a + t.fees, 0);
  const wins = trades.filter((t) => t.pnl > 0).length;
  let peak = 0;
  let eq = 0;
  let maxDD = 0;
  for (const t of trades) {
    eq += t.pnl;
    peak = Math.max(peak, eq);
    maxDD = Math.max(maxDD, peak - eq);
  }
  const mean = n ? pnl / n : 0;
  const sd = n > 1 ? Math.sqrt(trades.reduce((a, t) => a + (t.pnl - mean) ** 2, 0) / (n - 1)) : 0;
  return {
    trades: n,
    winRate: n ? wins / n : 0,
    pnl: Math.round(pnl * 100) / 100,
    fees: Math.round(fees * 100) / 100,
    roi: cost ? pnl / cost : 0,
    avg: mean,
    maxDD: Math.round(maxDD * 100) / 100,
    tStat: sd ? (mean / sd) * Math.sqrt(n) : 0,
  };
}

function loadHistory(file) {
  const h = JSON.parse(require('fs').readFileSync(file, 'utf8'));
  const btcAt = btcLookup(h.btc);
  for (const m of h.markets) m.snaps = buildSnapshots(m, btcAt);
  return h;
}

module.exports = { fee, normCdf, realizedVol, fairProbUp, buildSnapshots, makeSnap, simulateMarket, summarize, loadHistory, btcLookup, VOL_LOOKBACKS };
