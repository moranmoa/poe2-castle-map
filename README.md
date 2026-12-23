# PoE2 Castle Map – Conquerors of Wraeclast

An interactive map of the **Path of Exile 2 endgame castles** (league *Conquerors of Wraeclast*), built from GGG's public castle API.

**Live:** https://moranmoa.github.io/poe2-castle-map/

Unofficial fan tool. Not affiliated with or endorsed by Grinding Gear Games.

## Languages

English (default), Русский, Português (BR), Deutsch, 简体中文, 한국어, plus עברית.
The language is detected from your browser and can be changed from the menu in the top corner. Your choice is saved in the browser.
Faction and player names are always shown as the API returns them.

Why these languages: after English, Russian, Brazilian Portuguese, German, Chinese and Korean are the largest PoE communities on the global realm. Chinese and Korean account names show up in the castle data too. Hebrew is included because the project started in Hebrew.

## What it shows

**Map**
- Every castle at its atlas position, with **adjacency lines** and highlighted **front lines** (neighbours from different factions).
- A soft **territory** layer around each castle.
- **5 weakest castles per faction** get a magenta ring and a numbered badge (1 = weakest).
  - Order: lowest `relative_strength`.
  - Ties go to fewer commanders, then the oldest capture, then the lower castle index.
  - The marking can be toggled on and off, and there's also a "weakest 5 only" filter.
- **Color modes:**
  - faction
  - owner (one color per player)
  - relative strength
  - commanders (log scale)
  - time since capture
  - share of hostile neighbours
  - contiguous territory clusters
- Optional marker size by commanders.
- **Under attack** castles get a pulsing red ring. Castles captured in the last 24 h get a dashed ring.
- Castle #79, which is referenced by its neighbours but missing from the API, is drawn as "?" at an estimated position.
- Pan and zoom with mouse or touch. Hover tooltips. A deep link per castle (`#trade/12`).

**Castle names (Trade league):** 45 of the 99 castles show their in-game name, on the map labels, the castle panel, the table, search and lists. Labels can show the name, the owner or both. A custom name you type in the castle panel takes priority. The API has no names, so they come from:
- 44 names matched in-game by [wraeclastatlas.com](https://wraeclastatlas.com/). Each one was checked against the castle's atlas block in the API and against the in-game name list on [exalted.gg](https://exalted.gg/poe2/castles).
- #62 *Asenath Keep*, read from the in-game tooltip.
- A name is only shown while the castle at that index is still at the same block. Other leagues use a different castle layout, so they show no names.
- Names are proper nouns and stay in English. Naming rules are on the [poe2wiki](https://www.poe2wiki.net/wiki/Conquerors_of_Wraeclast).

**New content from GGG:** new castles, a new faction or castles outside the current area are picked up automatically. Each new faction gets its own color and filter.

**Filters:** faction, text search (player / castle # / custom name), minimum strength, minimum commanders, captured within (1 h – 1 week), front line only, under attack only, weakest 5 only. Stats follow the filters.

**Castle panel:**
- owner and all of that player's castles
- capture time and how long it's been held
- strength and commanders, with rank among all castles
- flags and atlas block
- a neighbour table and territory cluster size
- the castle's own change history
- a custom name you can give it, stored in your browser

**Stats:**
- share per faction, plus a card per faction: commanders, average strength, full-strength castles, front-line castles, under attack, captures in the last 24 h, players, median hold time, largest cluster, number of clusters
- the 5 weakest castles per faction
- front length between each pair of factions
- captures per day
- a strength histogram
- top players by castle count
- the castles with the most commanders

**Table:** all castles, sortable by any column, with **CSV export**.

**History:**
- An event log worked out from snapshots: ownership changes (player to player and faction to faction), attacks starting and ending, and commander changes.
- A chart of castles per faction over time.

**Leagues:** Trade, Hardcore, SSF, HC SSF.

## How it works

- `public/` is a static site with no build step and no dependencies.
- **GitHub Pages:** the GGG API doesn't allow direct browser requests (no CORS). A scheduled GitHub Action (`.github/workflows/update-data.yml`, every ~30 min) runs `scripts/update-data.js`, which:
  - fetches the 4 leagues
  - writes `public/data/<league>.json` (current snapshot)
  - adds to `public/data/history-<league>.json` (timeline and events)
  - commits the changes and redeploys Pages
- **Locally:** `node server.js` serves the same site, proxies the API live (5-minute cache), and keeps its own snapshot history in `data/history/`.

## Run locally

Requires Node.js 18+.

```bash
node server.js          # http://localhost:5178
# or refresh the static data once:
node scripts/update-data.js
```

## Data

See [SCHEMA.md](SCHEMA.md) for every API field and how it's used.
Source: `https://web.poecdn.com/api/endgame-castles/<league name>`.

## License

MIT. See [LICENSE](LICENSE).
