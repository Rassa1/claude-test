# Hide + Seek Map

Unofficial companion map for the Jet Lag: The Game hide and seek home game. `index.html` is one self-contained file: host it anywhere or open it directly (needs internet for the map).

- **Questions:** pick a card, tap the map, enter the answer. The area the hider can't be in goes grey. Places, borders, coastlines, transit lines and stations load from OpenStreetMap.
- **Hider cards:** every curse, powerup and time bonus, adjusted for game size.
- **Map log:** flip, hide or delete clues, and share the whole map as a link.

## Editing

Edit `src/`, then run `node build.mjs` to rebuild `index.html`. Libraries are in `vendor/` (licences in `vendor/LICENSES.txt`).

Map: OpenFreeMap, with OpenStreetMap tiles as backup. Places: public Overpass servers, then Photon. Search and regions: Nominatim. Card text is paraphrased and the art is original. Rules reference: https://www.lifack.ch/docs/quick_start_guide/

## Bay Area page

A version with all map data beside the page, for hosts that block outside requests. The scripts in `bay/` make it. Run them from an empty working folder: download the tile and style files and run `tiles.py`, `strip.py`, `op.sh`/`op2.sh` (Overpass), `reg.py` (borders), `pack.py`, then `comp.js <path to src/cards.js>`. Then run `node build.mjs <that folder>`, which writes `site/`. The data itself isn't in this repo.
