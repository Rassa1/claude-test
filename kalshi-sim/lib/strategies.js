// Trading rules. Each strategy looks at one snapshot of the current 15-minute market and
// says what to do. `pos` is the open position in this market, or null.
//
// Snapshot fields: minute (since open), minsLeft, yesBid, yesAsk, noBid, noAsk, spot (BTC),
// strike (target price), moveBps (spot vs strike in basis points), vol[15|30|60] (per-minute).
//
// Every strategy shares the exit params: takeProfit / stopLoss (in dollars per contract,
// against the bid). Leave them null to hold to settlement.

const { fairProbUp, fee } = require('./engine');

function exitRule(s, p, pos) {
  if (!pos) return null;
  const bid = pos.side === 'yes' ? s.yesBid : s.noBid;
  if (p.takeProfit != null && bid >= pos.entry + p.takeProfit) return { action: 'sell', why: 'take profit' };
  if (p.stopLoss != null && bid <= pos.entry - p.stopLoss) return { action: 'sell', why: 'stop loss' };
  return null;
}

const inWindow = (s, p) => s.minute >= p.minMinute && s.minute <= p.maxMinute;
const inBand = (price, p) => price >= p.minPrice && price <= p.maxPrice;

const strategies = {
  // Model the chance BTC ends above the target from distance-to-strike and recent volatility.
  // Buy whichever side is cheaper than that fair value by at least `minEdge` (after fees).
  value: {
    describe: 'Buy a side when the market price is below a volatility-model fair value by minEdge',
    defaults: { minMinute: 2, maxMinute: 13, minEdge: 0.05, minPrice: 0.1, maxPrice: 0.9, volLookback: 30, volMult: 1.2, takeProfit: null, stopLoss: null },
    space: {
      minMinute: [1, 3, 5, 7, 9, 11],
      maxMinute: [6, 9, 11, 13, 14],
      minEdge: [0.02, 0.04, 0.06, 0.08, 0.1, 0.15],
      minPrice: [0.03, 0.1, 0.2, 0.35],
      maxPrice: [0.65, 0.8, 0.9, 0.97],
      volLookback: [15, 30, 60],
      volMult: [0.8, 1, 1.2, 1.5, 2],
      takeProfit: [null, null, 0.1, 0.2, 0.3],
      stopLoss: [null, null, 0.15, 0.3],
    },
    decide(s, p, pos) {
      if (pos) return exitRule(s, p, pos);
      if (!inWindow(s, p)) return null;
      const fair = fairProbUp(s.spot, s.strike, s.vol[p.volLookback], s.minsLeft, p.volMult);
      if (fair == null) return null;
      const edgeYes = fair - s.yesAsk - fee(100, s.yesAsk) / 100;
      const edgeNo = 1 - fair - s.noAsk - fee(100, s.noAsk) / 100;
      const [side, edge, price] = edgeYes >= edgeNo ? ['yes', edgeYes, s.yesAsk] : ['no', edgeNo, s.noAsk];
      if (edge < p.minEdge || !inBand(price, p)) return null;
      return { action: 'buy', side, why: `fair ${(side === 'yes' ? fair : 1 - fair).toFixed(2)} vs ask ${price}` };
    },
  },

  // Buy whichever side the market already favors (or the underdog) once its price is in a band.
  band: {
    describe: 'Buy the favorite (or underdog) once its ask is inside [minPrice, maxPrice]',
    defaults: { pick: 'favorite', minMinute: 10, maxMinute: 14, minPrice: 0.8, maxPrice: 0.95, takeProfit: null, stopLoss: null },
    space: {
      pick: ['favorite', 'underdog'],
      minMinute: [1, 3, 5, 7, 9, 11, 13],
      maxMinute: [5, 8, 11, 13, 14],
      minPrice: [0.03, 0.1, 0.2, 0.5, 0.6, 0.7, 0.8, 0.9],
      maxPrice: [0.15, 0.3, 0.45, 0.7, 0.8, 0.9, 0.95, 0.98],
      takeProfit: [null, null, 0.1, 0.2],
      stopLoss: [null, null, 0.15, 0.3],
    },
    decide(s, p, pos) {
      if (pos) return exitRule(s, p, pos);
      if (!inWindow(s, p)) return null;
      const favYes = s.yesAsk >= s.noAsk;
      const yesFirst = p.pick === 'favorite' ? favYes : !favYes;
      const side = yesFirst ? 'yes' : 'no';
      const price = yesFirst ? s.yesAsk : s.noAsk;
      if (!inBand(price, p)) return null;
      return { action: 'buy', side, why: `${p.pick} at ${price}` };
    },
  },

  // Ride BTC's move: once spot is `minMoveBps` past the target, buy that side if it's not too pricey.
  momentum: {
    describe: 'Buy the side BTC is moving toward once it is minMoveBps past the target',
    defaults: { minMinute: 3, maxMinute: 12, minMoveBps: 5, maxPrice: 0.8, takeProfit: null, stopLoss: null },
    space: {
      minMinute: [1, 3, 5, 7, 9, 11],
      maxMinute: [6, 9, 11, 13, 14],
      minMoveBps: [2, 4, 6, 8, 12, 16, 25],
      maxPrice: [0.6, 0.7, 0.8, 0.9, 0.95],
      takeProfit: [null, null, 0.1, 0.2],
      stopLoss: [null, null, 0.15, 0.3],
    },
    decide(s, p, pos) {
      if (pos) return exitRule(s, p, pos);
      if (!inWindow(s, p) || s.moveBps == null) return null;
      if (s.moveBps >= p.minMoveBps && s.yesAsk <= p.maxPrice) return { action: 'buy', side: 'yes', why: `+${s.moveBps.toFixed(1)}bps` };
      if (s.moveBps <= -p.minMoveBps && s.noAsk <= p.maxPrice) return { action: 'buy', side: 'no', why: `${s.moveBps.toFixed(1)}bps` };
      return null;
    },
  },
};

function validParams(p) {
  if (p.minMinute != null && p.maxMinute != null && p.minMinute > p.maxMinute) return false;
  if (p.minPrice != null && p.maxPrice != null && p.minPrice >= p.maxPrice) return false;
  return true;
}

module.exports = { strategies, validParams };
