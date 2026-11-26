# Grocery Price Compare

Collects grocery prices from many stores into one site. Pick items (e.g. tomatoes + onions) and amounts, and it picks the **one store** where your whole list costs least. It also shows how much splitting across stores would save, and a full price table per item.

![Best store result](screenshot.png)

## Run
```
cd grocery
npm start          # http://localhost:3100, collects on start and every 12 h
npm run collect    # collect once into data/prices.json
npm test
```
No dependencies (Node 20+).

## Price sources (`config.json` → `collectors`)
| Source | What it covers | Setup |
|---|---|---|
| `kroger` | Kroger family: Kroger, Ralphs, Fred Meyer, King Soopers, Fry's, Smith's, QFC, Harris Teeter, Mariano's… (US) | Free key at developer.kroger.com → env `KROGER_CLIENT_ID`, `KROGER_CLIENT_SECRET`; set `zip` |
| `openprices` | Open Prices (Open Food Facts): crowd-sourced shelf prices from any store, worldwide. Loose produce. | No key. Set `currency`, optionally `country` or `near` {lat, lon} + `radiusKm` |
| `csv` | Any store you add by hand (flyers, receipts, websites) | Rows in `data/manual.csv` |
| `demo` | 5 made-up stores so it works out of the box | Set `enabled: false` once real sources are on |

To add another chain, write `collectors/<name>.js` exporting `collect(cfg)` that returns `makeRecord(...)` rows, and register it in `collect.js`.

## How "best store" is picked
- Every price is converted to a common unit (lb, gal, dozen, each), so a 3 lb bag and a per-lb price compare fairly; produce sold per piece uses a typical weight.
- Per store, the cheapest matching product for each item × your amount is summed.
- Stores carrying **everything** rank first, cheapest total wins. If none has it all, the store with the most items is shown with what's missing.
- Optional "near me" filter uses your location and a radius.

## Limits
- Most chains (Walmart, Target, Aldi, Costco…) have no public price API and their terms forbid scraping, so they aren't collected automatically; add them via `csv` or a collector using an official/partner feed.
- Store-brand vs name-brand isn't distinguished: the cheapest match counts.
