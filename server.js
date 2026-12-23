// Castle Map – local server (Node 18+, no dependencies)
// - Serves ./public
// - Proxies the GGG endgame-castles API (it sends no CORS headers) with a short cache
// - Records snapshots to ./data/history/<league>.jsonl so the UI can show change history
//
// Usage:  node server.js            (port 5178)
//         PORT=8080 node server.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 5178;
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const HIST_DIR = path.join(ROOT, 'data', 'history');
const { LEAGUES, API, compact, build } = require('./lib/history');
const POLL_MS = 5 * 60 * 1000;   // API itself caches ~5 minutes
const CACHE_MS = 60 * 1000;

fs.mkdirSync(HIST_DIR, { recursive: true });

const cache = {}; // league -> {at, body}
const lastSaved = {}; // league -> meta.last_update of last stored snapshot

function histFile(league) { return path.join(HIST_DIR, league + '.jsonl'); }

function loadLastSaved(league) {
  if (league in lastSaved) return lastSaved[league];
  lastSaved[league] = null;
  try {
    const lines = fs.readFileSync(histFile(league), 'utf8').trim().split('\n');
    const last = JSON.parse(lines[lines.length - 1]);
    lastSaved[league] = last.t;
  } catch { /* no history yet */ }
  return lastSaved[league];
}

// Compact snapshot row: [index, faction, account, captured, relative_strength, commanders, underAttack]
function record(league, json) {
  const t = json && json.meta && json.meta.last_update;
  if (!t || loadLastSaved(league) === t) return;
  const rows = compact(json);
  fs.appendFileSync(histFile(league), JSON.stringify({ t, rows }) + '\n');
  lastSaved[league] = t;
}

async function getLeague(league, force) {
  const c = cache[league];
  if (!force && c && Date.now() - c.at < CACHE_MS) return c.body;
  const res = await fetch(API + encodeURIComponent(LEAGUES[league]), { headers: { 'User-Agent': 'castle-map-local/1.0' } });
  if (!res.ok) throw new Error('upstream HTTP ' + res.status);
  const body = await res.text();
  const json = JSON.parse(body);
  cache[league] = { at: Date.now(), body };
  try { record(league, json); } catch (e) { console.error('record failed', e.message); }
  return body;
}

function history(league) {
  let lines = [];
  try { lines = fs.readFileSync(histFile(league), 'utf8').trim().split('\n').filter(Boolean); } catch { }
  const snaps = lines.map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  return build(league, snaps);
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };

function send(res, code, body, type) {
  res.writeHead(code, { 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/leagues') return send(res, 200, JSON.stringify(LEAGUES));
    if (url.pathname === '/api/castles' || url.pathname === '/api/history') {
      const league = url.searchParams.get('league') || 'trade';
      if (!LEAGUES[league]) return send(res, 400, JSON.stringify({ error: 'unknown league' }));
      if (url.pathname === '/api/history') return send(res, 200, JSON.stringify(history(league)));
      return send(res, 200, await getLeague(league, url.searchParams.has('force')));
    }
    // static
    let p = decodeURIComponent(url.pathname);
    if (p === '/') p = '/index.html';
    const file = path.normalize(path.join(PUBLIC, p));
    if (!file.startsWith(PUBLIC)) return send(res, 403, 'forbidden', 'text/plain');
    fs.readFile(file, (err, buf) => {
      if (err) return send(res, 404, 'not found', 'text/plain');
      send(res, 200, buf, MIME[path.extname(file)] || 'application/octet-stream');
    });
  } catch (e) {
    send(res, 502, JSON.stringify({ error: e.message }));
  }
}).listen(PORT, () => console.log(`Castle map: http://localhost:${PORT}`));

// Background poller so history keeps growing while the server runs
async function pollAll() {
  for (const l of Object.keys(LEAGUES)) {
    try { await getLeague(l, true); } catch (e) { console.error(l, e.message); }
  }
}
pollAll();
setInterval(pollAll, POLL_MS);
