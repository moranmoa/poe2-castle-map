// Fetches all 4 leagues from the GGG API and updates the static data used by GitHub Pages:
//   public/data/<league>.json          – current snapshot (raw API response)
//   public/data/history-<league>.json  – timeline of faction counts + change events
// Run by .github/workflows/update-data.yml on a schedule; can also be run locally: node scripts/update-data.js
'use strict';
const fs = require('fs');
const path = require('path');
const { LEAGUES, API, compact, factionCounts, diff } = require('../lib/history');

const OUT = path.join(__dirname, '..', 'public', 'data');
const MAX_EVENTS = 5000;
const MAX_TIMELINE = 6000;   // ~4 months at one point per 30 min
fs.mkdirSync(OUT, { recursive: true });

const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

async function update(league) {
  const res = await fetch(API + encodeURIComponent(LEAGUES[league]), { headers: { 'User-Agent': 'poe2-castle-map (github actions)' } });
  if (!res.ok) throw new Error(`${league}: HTTP ${res.status}`);
  const json = await res.json();
  if (!Array.isArray(json.data) || !json.meta || !json.meta.last_update) throw new Error(`${league}: unexpected payload`);

  const curFile = path.join(OUT, `${league}.json`), histFile = path.join(OUT, `history-${league}.json`);
  const prev = readJSON(curFile);
  const hist = readJSON(histFile) || { league, snapshots: 0, first: null, last: null, timeline: [], events: [] };
  const t = json.meta.last_update;
  if (hist.last === t) { console.log(`${league}: unchanged (${t})`); return; }

  const rows = compact(json);
  const evs = prev && Array.isArray(prev.data) ? diff(compact(prev), rows, t) : [];
  hist.events = evs.reverse().concat(hist.events).slice(0, MAX_EVENTS);      // newest first
  hist.timeline.push({ t, counts: factionCounts(rows) });
  hist.timeline = hist.timeline.slice(-MAX_TIMELINE);
  hist.snapshots += 1; hist.first = hist.first || t; hist.last = t;

  fs.writeFileSync(curFile, JSON.stringify(json));
  fs.writeFileSync(histFile, JSON.stringify(hist));
  console.log(`${league}: ${t} · ${json.data.length} castles · ${evs.length} new events`);
}

(async () => {
  let failed = 0;
  for (const l of Object.keys(LEAGUES)) {
    try { await update(l); } catch (e) { failed++; console.error(e.message); }
  }
  if (failed === Object.keys(LEAGUES).length) process.exit(1);
})();
