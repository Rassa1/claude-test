# kalshi-sim

Paper trader and backtester for Kalshi's **15-minute BTC up/down** markets (`KXBTC15M`).
It uses real Kalshi prices and real BTC prices but **places no orders** and needs no API key.

Each market asks: will BTC (CF Benchmarks BRTI, 60-second average) be at or above the
"target price" when the 15 minutes end? A YES contract pays $1 if so, NO pays $1 if not.

## Commands

```bash
cd kalshi-sim
npm run fetch                 # download the last 30 days: every market + 1-minute bid/ask + BTC price
npm run optimize              # search thousands of settings, saves the winner to data/best.json
npm run backtest              # month-long replay of data/best.json, with daily P&L
node backtest.js --days 2 --trades          # just the last 2 days, every trade listed
node backtest.js --strategy momentum --params '{"minMoveBps":10}' --stake 25
npm run paper                 # live paper trading (polls every 5s); Ctrl+C to stop
npm run report                # paper-trading results so far
```

Behind an HTTPS proxy, the `fetch` and `paper` scripts set `NODE_USE_ENV_PROXY=1` (Node 22.21+).

## Strategies (`lib/strategies.js`)

| name | idea | main knobs |
|---|---|---|
| `value` | Estimate the fair chance from BTC's distance to the target and recent volatility; buy whichever side is cheaper than that by `minEdge` | `minEdge`, `volLookback`, `volMult`, minute window, price band |
| `band` | Buy the favorite (or the underdog) once its price is in a band | `pick`, `minPrice`/`maxPrice`, minute window |
| `momentum` | Buy the side BTC is moving toward once it's `minMoveBps` past the target | `minMoveBps`, `maxPrice`, minute window |

All share `takeProfit` / `stopLoss` (dollars per contract; `null` = hold to settlement) and the
minute window (`minMinute`..`maxMinute`, minutes since the market opened). Add a strategy by
adding an entry with `defaults`, `space` (values the optimizer tries) and `decide()`.

## How the simulation works

- Buys fill at the **ask**, sells at the **bid** (taker), at the 1-minute candle close.
- Kalshi taker fee: `ceil(0.07 × contracts × price × (1 − price))` per order. Settlement is free.
- Fixed `--stake` per trade (default $10), at most one round trip per market.
- The optimizer picks settings on the first 75% of the month and reports how they did on the
  last 25% they never saw. **Trust the test column**: settings that only shine on train are overfit.
- Known gaps: quotes are minute-level (the live trader sees 5-second quotes); order-book depth
  isn't modeled, so large stakes would fill worse; BTC comes from Coinbase, not the BRTI itself.
