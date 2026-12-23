/* Castle Map – frontend (no dependencies). Strings come from i18n.js via t(). */
'use strict';

const S = 40;                       // pixels per atlas block
// Known factions; any new faction that appears in the API is added at runtime (see addFaction)
const FACTIONS = ['Ezomyte', 'Maraketh', 'Karui'];
const FCOLOR = { Ezomyte: '#4a8fe0', Maraketh: '#e0b23c', Karui: '#4fb37a' };
const EXTRA_COLORS = ['#9b7bff', '#e0614f', '#d77bd0', '#8fbf3f', '#ff8a3d'];
const LEAGUE_API = {
  trade: 'Conquerors of Wraeclast', hc: 'HC Conquerors of Wraeclast',
  ssf: 'SSF Conquerors of Wraeclast', hcssf: 'HC SSF Conquerors of Wraeclast',
};
const REFRESH_MS = 5 * 60 * 1000;
// Live data proxy (Cloudflare Worker in /worker). Empty = no proxy: the site uses the repository snapshot.
const LIVE_PROXY = '';
const WEAK_N = 5;

const $ = s => document.querySelector(s);
const SVG_TAGS = ['svg', 'g', 'circle', 'line', 'text', 'rect', 'path', 'polyline', 'title'];
const el = (tag, attrs = {}, parent) => {
  const e = SVG_TAGS.includes(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v);
  }
  if (parent) parent.appendChild(e);
  return e;
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shortName = a => (a || '—').replace(/#\d+$/, '');
const loc = () => LANGS[LANG].locale;
const fmtNum = n => Number(n).toLocaleString(loc());
const pct = v => Math.round(v * 100) + '%';
function fmtDate(iso) { return iso ? new Date(iso).toLocaleString(loc(), { dateStyle: 'short', timeStyle: 'short' }) : '—'; }
function fmtDur(h) {
  if (h == null || isNaN(h)) return '—';
  if (h < 1) return t('dur.min', { n: Math.max(1, Math.round(h * 60)) });
  if (h < 48) return t('dur.h', { n: h.toFixed(h < 10 ? 1 : 0) });
  return t('dur.d', { n: (h / 24).toFixed(1) });
}
function hashColor(str) {
  let h = 0; for (const ch of str) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return `hsl(${h % 360} 70% 58%)`;
}
function lerpColor(stops, x) {
  x = Math.max(0, Math.min(1, x));
  for (let i = 1; i < stops.length; i++) {
    if (x <= stops[i][0]) {
      const [t0, a] = stops[i - 1], [t1, b] = stops[i], f = (x - t0) / (t1 - t0 || 1);
      return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(',')})`;
    }
  }
  return `rgb(${stops[stops.length - 1][1].join(',')})`;
}
const RAMP_RG = [[0, [214, 60, 50]], [0.5, [230, 190, 60]], [1, [80, 190, 110]]];
const RAMP_VIR = [[0, [68, 1, 84]], [0.33, [59, 82, 139]], [0.66, [33, 145, 140]], [1, [253, 231, 37]]];
const RAMP_AGE = [[0, [255, 255, 255]], [0.15, [255, 200, 80]], [0.5, [200, 90, 60]], [1, [60, 50, 80]]];
const RAMP_EXP = [[0, [80, 120, 200]], [0.34, [230, 190, 60]], [1, [230, 40, 40]]];

/* ------------------------------------------------------------------ state */
const state = {
  league: localStorage.getItem('cm.league') || 'trade',
  raw: null, castles: [], byIdx: new Map(), edges: [], ghosts: [], now: Date.now(), sourceKey: '',
  selected: null, ownerHL: null,
  filters: { factions: new Set(FACTIONS), text: '', minStr: 0, minCmd: 0, ageH: 0, front: false, attack: false, weak: false },
  colorMode: 'faction', sort: { key: 'index', dir: 1 },
  history: null,
  names: JSON.parse(localStorage.getItem('cm.names') || '{}'),
  view: { x: 0, y: 0, k: 1 },
  // the local proxy (server.js) only exists on localhost; on GitHub Pages go straight to the static data
  useStatic: !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname),
};
// custom name (user, localStorage) > official in-game name > "Castle #n"
const castleName = c => state.names[state.league + ':' + c.index] || c.official || t('castle', { n: c.index });

/* ------------------------------------------------------------------ data */
async function fetchJSON(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(url + ' → ' + r.status);
  return r.json();
}
// Order: local server proxy → static snapshot in the repo (GitHub Pages) → direct API → bundled sample
async function load(force) {
  setStatus(t('loading'));
  const tries = [
    [`/api/castles?league=${state.league}${force ? '&force' : ''}`, 'src.local'],
    [`data/${state.league}.json`, 'src.static'],
    ['https://web.poecdn.com/api/endgame-castles/' + encodeURIComponent(LEAGUE_API[state.league]), 'src.direct'],
    ['sample.json', 'src.sample'],
  ];
  if (state.useStatic) tries.shift();   // no local server here; skip the 404
  if (LIVE_PROXY) tries.splice(state.useStatic ? 0 : 1, 0, [`${LIVE_PROXY}?league=${state.league}`, 'src.live']);
  let json = null, lastErr;
  for (const [url, src] of tries) {
    try {
      const j = await fetchJSON(url);
      if (!j || !Array.isArray(j.data)) throw new Error(url + ': bad data');
      json = j; state.sourceKey = src; if (src !== 'src.local') state.useStatic = true; break;
    } catch (e) { lastErr = e; }
  }
  if (!json) { setStatus(t('loadError', { msg: lastErr ? lastErr.message : '?' })); return; }
  state.raw = json;
  process(json);
  renderAll();
  loadHistory();
}
async function loadHistory() {
  state.history = null;
  const urls = [state.useStatic ? null : `/api/history?league=${state.league}`, `data/history-${state.league}.json`];
  for (const url of urls) {
    if (!url) continue;
    try { state.history = await fetchJSON(url); break; } catch { }
  }
  if (activeTab() === 'events') renderEvents();
  if (activeTab() === 'details') renderDetails();
}

function process(json) {
  const rows = json.data || [];
  state.now = json.meta?.last_update ? Date.parse(json.meta.last_update) : Date.now();
  const castles = rows.map(c => ({ ...c }));
  for (const c of castles) if (c.faction && !FACTIONS.includes(c.faction)) addFaction(c.faction);
  state.byIdx = new Map(castles.map(c => [c.index, c]));

  const edges = [], seen = new Set(), missing = new Map();
  for (const c of castles) for (const j of c.adjacent_castle_indices) {
    if (!state.byIdx.has(j)) { (missing.get(j) || missing.set(j, []).get(j)).push(c.index); continue; }
    const key = Math.min(c.index, j) + '-' + Math.max(c.index, j);
    if (seen.has(key)) continue; seen.add(key);
    const b = state.byIdx.get(j);
    edges.push({ a: c, b, front: c.faction !== b.faction });
  }
  state.edges = edges;
  state.ghosts = [...missing].map(([index, nbs]) => {
    const pts = nbs.map(i => state.byIdx.get(i));
    return { index, nbs, block_x: pts.reduce((s, p) => s + p.block_x, 0) / pts.length, block_y: pts.reduce((s, p) => s + p.block_y, 0) / pts.length };
  });

  const ownerCount = {};
  for (const c of castles) ownerCount[c.account] = (ownerCount[c.account] || 0) + 1;
  [...castles].sort((a, b) => b.commanders - a.commanders).forEach((c, i) => c.cmdRank = i + 1);
  [...castles].sort((a, b) => b.relative_strength - a.relative_strength).forEach((c, i) => c.strRank = i + 1);
  for (const c of castles) {
    const nb = c.adjacent_castle_indices.map(j => state.byIdx.get(j)).filter(Boolean);
    c.nb = nb;
    c.enemies = nb.filter(n => n.faction !== c.faction).length;
    c.allies = nb.length - c.enemies;
    c.unknownNb = c.adjacent_castle_indices.length - nb.length;
    c.holdH = c.captured ? (state.now - Date.parse(c.captured)) / 3.6e6 : null;
    c.ownerCount = ownerCount[c.account];
    c.attack = !!(c.flags && c.flags.UnderAttack);
    c.weakRank = null;
    const nm = (typeof CASTLE_NAMES !== 'undefined' && CASTLE_NAMES[state.league] || {})[c.index];
    c.official = nm && nm[1] === c.block_x && nm[2] === c.block_y ? nm[0] : null;
    c.officialSrc = c.official ? nm[3] : null;
  }
  // 5 weakest per faction: lowest relative_strength, ties → fewer commanders, then oldest capture (then lower index)
  state.weakest = {};
  for (const f of FACTIONS) {
    const list = castles.filter(c => c.faction === f).sort((a, b) =>
      a.relative_strength - b.relative_strength || a.commanders - b.commanders ||
      (Date.parse(a.captured || 0) - Date.parse(b.captured || 0)) || a.index - b.index).slice(0, WEAK_N);
    list.forEach((c, i) => c.weakRank = i + 1);
    state.weakest[f] = list;
  }
  // same-faction connected components ("territory clusters")
  let cid = 0;
  for (const c of castles) c.cluster = null;
  for (const c of castles) {
    if (c.cluster != null) continue;
    const stack = [c]; c.cluster = cid; const members = [];
    while (stack.length) {
      const x = stack.pop(); members.push(x);
      for (const n of x.nb) if (n.faction === c.faction && n.cluster == null) { n.cluster = cid; stack.push(n); }
    }
    for (const m of members) m.clusterSize = members.length;
    cid++;
  }
  state.clusterCount = cid;
  state.castles = castles;
}

/* ------------------------------------------------------------------ filters */
function passes(c) {
  const f = state.filters;
  if (!f.factions.has(c.faction)) return false;
  if (c.relative_strength * 100 < f.minStr) return false;
  if (c.commanders < f.minCmd) return false;
  if (f.ageH && !(c.holdH != null && c.holdH <= f.ageH)) return false;
  if (f.front && !c.enemies) return false;
  if (f.attack && !c.attack) return false;
  if (f.weak && !c.weakRank) return false;
  if (f.text) {
    const q = f.text.toLowerCase().trim();
    const hay = [c.account, '#' + c.index, String(c.index), castleName(c), c.faction].join(' ').toLowerCase();
    if (/^#?\d+$/.test(q)) { if (c.index !== Number(q.replace('#', ''))) return false; }
    else if (!hay.includes(q)) return false;
  }
  return true;
}

/* ------------------------------------------------------------------ colors & legend */
function nodeColor(c) {
  switch (state.colorMode) {
    case 'owner': return hashColor(c.account || '');
    case 'strength': return lerpColor(RAMP_RG, c.relative_strength);
    case 'commanders': return lerpColor(RAMP_VIR, Math.log10(1 + c.commanders) / Math.log10(1 + state.maxCmd));
    case 'age': return lerpColor(RAMP_AGE, c.holdH == null ? 1 : Math.min(1, c.holdH / (24 * 10)));
    case 'exposure': return lerpColor(RAMP_EXP, c.nb.length ? c.enemies / c.nb.length : 0);
    case 'cluster': return c.clusterSize === 1 ? '#777' : hashColor('cl' + c.cluster + c.faction);
    default: return FCOLOR[c.faction] || '#999';
  }
}
function renderLegend() {
  const L = $('#legend'); const m = state.colorMode;
  const side = LANGS[LANG].dir === 'rtl' ? 'left' : 'right';
  const grad = (stops, a, b, title) => `<div>${title}</div><div class="grad" style="background:linear-gradient(to ${side},${
    stops.map(s => `rgb(${s[1].join(',')}) ${s[0] * 100}%`).join(',')})"></div><div class="ends"><span>${a}</span><span>${b}</span></div>`;
  let h = '';
  if (m === 'faction') h = FACTIONS.map(f => `<div><span class="sw" style="background:${FCOLOR[f]}"></span>${f}</div>`).join('');
  else if (m === 'owner') h = `<div>${t('legend.owner')}</div>`;
  else if (m === 'strength') h = grad(RAMP_RG, '0%', '100%', t('legend.strength'));
  else if (m === 'commanders') h = grad(RAMP_VIR, '0', fmtNum(state.maxCmd), t('legend.commanders'));
  else if (m === 'age') h = grad(RAMP_AGE, t('legend.ageA'), t('legend.ageB'), t('legend.age'));
  else if (m === 'exposure') h = grad(RAMP_EXP, t('legend.expA'), t('legend.expB'), t('legend.exposure'));
  else if (m === 'cluster') h = `<div>${t('legend.cluster')}</div>`;
  h += `<hr style="border-color:var(--line)">
    <div><svg width="14" height="14"><circle cx="7" cy="7" r="5" fill="none" stroke="#ff5a4a" stroke-width="2"/></svg> ${t('legend.attack')}</div>
    <div><svg width="14" height="14"><circle cx="7" cy="7" r="5" fill="none" stroke="#fff" stroke-dasharray="2 2"/></svg> ${t('legend.recent')}</div>
    ${$('#optWeak').checked ? `<div><svg width="16" height="14"><circle cx="7" cy="8" r="5" fill="none" stroke="#ff4fd8" stroke-width="2"/><circle cx="12" cy="4" r="3.5" fill="#ff4fd8"/></svg> ${t('legend.weak')}</div>` : ''}
    <div><svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" stroke="#ffefc8" stroke-width="2" stroke-dasharray="5 3"/></svg> ${t('legend.front')}</div>`;
  L.innerHTML = h;
}

/* ------------------------------------------------------------------ map */
// Projection. The API's atlas blocks form a grid that the game shows rotated (isometric camera):
// calibrated in-game with #55 Shakari Acropolis (1,10) and #48 Craiceann Refuge (1,8), where 2 blocks "down"
// appear ~1050 px right and ~950 px down on screen → 45° rotation with a slight vertical squash.
// "Game orientation" off shows the raw grid (atlas y grows upward).
const ROT = 45 * Math.PI / 180, SQUASH = 0.9;
function T(bx, by) {
  const x0 = bx, y0 = -by;
  if (!$('#optRotate').checked) return [x0, y0];
  return [x0 * Math.cos(ROT) + y0 * Math.sin(ROT), (-x0 * Math.sin(ROT) + y0 * Math.cos(ROT)) * SQUASH];
}
// map bounds follow the data (and the projection), so new castles anywhere still fit
function computeBounds() {
  const pts = state.castles.map(c => T(c.block_x, c.block_y));
  state.X0 = Math.min(...pts.map(p => p[0])) - 3; state.X1 = Math.max(...pts.map(p => p[0])) + 3;
  state.Y0 = Math.min(...pts.map(p => p[1])) - 3; state.Y1 = Math.max(...pts.map(p => p[1])) + 3;
}
const P = c => { const [x, y] = T(c.block_x, c.block_y); return [(x - state.X0) * S, (y - state.Y0) * S]; };
const mapW = () => (state.X1 - state.X0) * S, mapH = () => (state.Y1 - state.Y0) * S;

// Territory: vector cells (each castle's nearest-area, clipped to a circle) drawn in SVG, so borders stay sharp
// at any zoom. Edges between cells of different factions are drawn as border lines.
function renderTerritory() {
  computeBounds();
  let G = $('#territory');
  if (G.tagName.toLowerCase() !== 'g') {   // an older cached index.html still has <image id="territory">
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.id = 'territory'; G.replaceWith(g); G = g;
  }
  G.innerHTML = '';
  if (!$('#optTerritory').checked || !state.castles.length) return;
  const R = 2.4, SEG = 40;
  const pts = state.castles.map(c => { const [x, y] = T(c.block_x, c.block_y); return { c, x, y }; });
  const px = (x, y) => [((x - state.X0) * S).toFixed(1), ((y - state.Y0) * S).toFixed(1)];
  const cells = pts.map((p, i) => {
    let poly = [];
    for (let k = 0; k < SEG; k++) { const a = k / SEG * 2 * Math.PI; poly.push([p.x + R * Math.cos(a), p.y + R * Math.sin(a), -1]); }
    const near = [];
    for (let j = 0; j < pts.length; j++) {
      if (j === i) continue;
      const q = pts[j], dx = q.x - p.x, dy = q.y - p.y;
      if (dx * dx + dy * dy > 4 * R * R) continue;
      near.push(j);
      // keep the half-plane closer to p: (v - m)·(q - p) <= 0
      const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, side = v => (v[0] - mx) * dx + (v[1] - my) * dy;
      const out = [];
      for (let k = 0; k < poly.length; k++) {
        const A = poly[k], B = poly[(k + 1) % poly.length], sa = side(A), sb = side(B);
        if (sa <= 0) out.push(A);
        if ((sa <= 0) !== (sb <= 0)) {
          const t = sa / (sa - sb);
          out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, j]);   // vertex on the bisector with j
        }
      }
      // tag original vertices that sit on this bisector so shared edges can be found
      poly = out;
      if (poly.length < 3) break;
    }
    return { p, poly, near };
  });
  const gCells = el('g', { class: 'terr-cells' }, G), gEdges = el('g', { class: 'terr-edges' }, G);
  for (const { p, poly } of cells) {
    if (poly.length < 3) continue;
    el('path', { d: 'M' + poly.map(v => px(v[0], v[1]).join(',')).join('L') + 'Z', fill: nodeColor(p.c), class: 'terr-cell' }, gCells);
  }
  // shared edges: consecutive vertices that both lie on the bisector with the same neighbour j
  const onBis = (v, p, q) => Math.abs((v[0] - (p.x + q.x) / 2) * (q.x - p.x) + (v[1] - (p.y + q.y) / 2) * (q.y - p.y)) < 1e-6;
  const drawn = new Set();
  cells.forEach(({ p, poly, near }, i) => {
    for (let k = 0; k < poly.length; k++) {
      const A = poly[k], B = poly[(k + 1) % poly.length];
      for (const j of near) {
        if (j < i && drawn.has(j + '-' + i)) continue;
        const q = pts[j];
        if (onBis(A, p, q) && onBis(B, p, q)) {
          drawn.add(i + '-' + j);
          const [x1, y1] = px(A[0], A[1]), [x2, y2] = px(B[0], B[1]);
          el('line', { x1, y1, x2, y2, class: p.c.faction !== q.c.faction ? 'terr-front' : 'terr-inner' }, gEdges);
          break;
        }
      }
    }
  });
}
const rgbCache = new Map();
function toRgb(c) {
  if (c.startsWith('#')) return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  if (rgbCache.has(c)) return rgbCache.get(c);
  const tmp = document.createElement('div'); tmp.style.color = c; document.body.appendChild(tmp);
  const m = getComputedStyle(tmp).color.match(/\d+/g).map(Number).slice(0, 3); tmp.remove(); rgbCache.set(c, m); return m;
}

// Fixed atlas landmarks (not in the API). Positions in atlas blocks, placed from an in-game comparison.
// Artwork is drawn here as simple original SVG shapes.
const LANDMARKS = [
  { id: 'monoliths', block_x: -0.06, block_y: 1.53, label: () => t('lm.monoliths') },
  { id: 'ziggurat', block_x: 0.20, block_y: -1.71, label: () => 'Ziggurat Refuge' },
];
function drawLandmark(lm, parent) {
  const [x, y] = P(lm);
  const g = el('g', { class: 'landmark lm-' + lm.id, transform: `translate(${x},${y}) scale(1.5)` }, parent);
  if (lm.id === 'monoliths') {
    // ring of obelisks around a small keep
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * 2 * Math.PI - Math.PI / 2, ox = Math.cos(a) * 30, oy = Math.sin(a) * 22;
      el('path', { d: `M${ox - 3.5},${oy + 7}L${ox - 2.5},${oy - 9}L${ox},${oy - 13}L${ox + 2.5},${oy - 9}L${ox + 3.5},${oy + 7}Z`, class: 'lm-stone' }, g);
    }
    el('path', { d: 'M-14,10L-14,-6L-10,-6L-10,-12L-6,-12L-6,-6L-2,-6L-2,-14L2,-14L2,-6L6,-6L6,-12L10,-12L10,-6L14,-6L14,10Z', class: 'lm-keep' }, g);
    el('path', { d: 'M-3,10L-3,3Q0,-1 3,3L3,10Z', class: 'lm-door' }, g);
  } else {
    // stepped pyramid
    el('path', { d: 'M-20,12L20,12L15,5L-15,5Z M-14,4L14,4L9,-3L-9,-3Z M-8,-4L8,-4L3,-11L-3,-11Z', class: 'lm-zig' }, g);
    el('path', { d: 'M-2,12L-2,7L2,7L2,12Z', class: 'lm-door' }, g);
  }
  el('text', { y: 28, class: 'lm-label', text: lm.label() }, g);
  el('title', { text: lm.label() }, g);
}

function renderMap() {
  computeBounds();
  state.maxCmd = Math.max(1, ...state.castles.map(c => c.commanders));
  const grid = $('#gridLayer'), E = $('#edgeLayer'), N = $('#nodeLayer'), Lb = $('#labelLayer');
  grid.innerHTML = E.innerHTML = N.innerHTML = Lb.innerHTML = '';
  for (let x = 0; x * S <= mapW(); x += 2) el('line', { x1: x * S, y1: 0, x2: x * S, y2: mapH(), class: 'gridline' }, grid);
  for (let y = 0; y * S <= mapH(); y += 2) el('line', { x1: 0, y1: y * S, x2: mapW(), y2: y * S, class: 'gridline' }, grid);
  if ($('#optLandmarks').checked) LANDMARKS.forEach(lm => drawLandmark(lm, grid));

  const showEdges = $('#optEdges').checked, showFront = $('#optFront').checked;
  state.edgeEls = [];
  if (showEdges || showFront) for (const e of state.edges) {
    if (!showEdges && !e.front) continue;
    const [x1, y1] = P(e.a), [x2, y2] = P(e.b);
    state.edgeEls.push({ e, ln: el('line', { x1, y1, x2, y2, class: 'edge' + (e.front && showFront ? ' front' : '') }, E) });
  }
  for (const g of state.ghosts) {
    const [x, y] = P(g);
    for (const i of g.nbs) { const [x2, y2] = P(state.byIdx.get(i)); el('line', { x1: x, y1: y, x2, y2, class: 'edge', 'stroke-dasharray': '2 4' }, E); }
    const gg = el('g', { class: 'ghost' }, N);
    el('circle', { cx: x, cy: y, r: 11 }, gg); el('text', { x, y, text: '?' }, gg);
    el('title', { text: t('ghost.title', { n: g.index }) }, gg);
  }

  const sizeBy = $('#optSize').checked, labels = $('#optLabels').checked, weak = $('#optWeak').checked;
  state.nodeEls = new Map();
  for (const c of state.castles) {
    const [x, y] = P(c);
    const r = sizeBy ? 6 + 3.2 * Math.log10(1 + c.commanders) : 10;
    const g = el('g', { class: 'node', transform: `translate(${x},${y})`, 'data-i': c.index }, N);
    if (c.holdH != null && c.holdH < 24) el('circle', { r: r + 5, class: 'ring-recent' }, g);
    if (weak && c.weakRank) el('circle', { r: r + 2.5, class: 'ring-weak' }, g);
    if (c.attack) { el('circle', { r: r + 3, class: 'ring-attack' }, g); el('circle', { r: r + 3, fill: 'none', stroke: '#ff5a4a', 'stroke-width': 2 }, g); }
    el('circle', { r, class: 'body', fill: nodeColor(c) }, g);
    el('text', { class: 'idx', text: c.index, 'font-size': r < 9 ? 7 : 9 }, g);
    if (weak && c.weakRank) {
      const bx = r * 0.85, by = -r * 0.85;
      el('circle', { cx: bx, cy: by, r: 6, class: 'weak-mark' }, g);
      el('text', { x: bx, y: by, class: 'weak-mark-t', text: c.weakRank }, g);
    }
    let lab = null;
    if (labels) {
      const mode = $('#labelMode').value, nm = state.names[state.league + ':' + c.index] || c.official, own = shortName(c.account);
      const txt = mode === 'owner' ? own : mode === 'name' ? (nm || '') : mode === 'both' ? (nm ? nm + ' · ' + own : own) : (nm || own);
      if (txt) lab = el('text', { x, y: y + r + 11, class: 'label' + (nm && mode !== 'owner' ? ' named' : ''), text: txt }, Lb);
    }
    state.nodeEls.set(c.index, { g, lab });
    g.addEventListener('click', ev => { ev.stopPropagation(); select(c.index); });
    g.addEventListener('mouseenter', ev => showTip(c, ev));
    g.addEventListener('mousemove', moveTip);
    g.addEventListener('mouseleave', hideTip);
  }
  applyFilterClasses();
  applyView();
}

function applyFilterClasses() {
  let n = 0;
  for (const c of state.castles) {
    const ok = passes(c); if (ok) n++;
    const { g, lab } = state.nodeEls.get(c.index);
    g.classList.toggle('dim', !ok); lab && lab.classList.toggle('dim', !ok);
    g.classList.toggle('sel', c.index === state.selected);
    g.classList.toggle('owner-hl', state.ownerHL != null && c.account === state.ownerHL && c.index !== state.selected);
  }
  for (const { e, ln } of state.edgeEls) ln.classList.toggle('hl', state.selected != null && (e.a.index === state.selected || e.b.index === state.selected));
  $('#filterCount').textContent = t('f.count', { n, total: state.castles.length });
}

/* tooltip */
function showTip(c, ev) {
  const tip = $('#tooltip');
  tip.innerHTML = `<b>${esc(castleName(c))}</b> · <span style="color:${FCOLOR[c.faction]}">${c.faction}</span>
    ${c.attack ? ` <span class="badge attack">${t('badge.attack')}</span>` : ''}${c.weakRank ? ` <span class="badge weak">${t('badge.weak', { k: c.weakRank, f: c.faction })}</span>` : ''}<br>
    <span class="ltr">${esc(c.account)}</span><br>
    ${t('tip.str', { s: pct(c.relative_strength), c: fmtNum(c.commanders), h: fmtDur(c.holdH) })}<br>
    ${t('tip.nb', { a: c.allies, e: c.enemies })}${c.ownerCount > 1 ? t('tip.owner', { n: c.ownerCount }) : ''}`;
  tip.hidden = false; moveTip(ev);
}
function moveTip(ev) {
  const tip = $('#tooltip'), r = $('#mapWrap').getBoundingClientRect();
  let x = ev.clientX - r.left + 14, y = ev.clientY - r.top + 14;
  if (x + tip.offsetWidth > r.width) x -= tip.offsetWidth + 28;
  if (y + tip.offsetHeight > r.height) y -= tip.offsetHeight + 28;
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
}
function hideTip() { $('#tooltip').hidden = true; }

/* pan / zoom */
function applyView() { const v = state.view; $('#viewport').setAttribute('transform', `translate(${v.x},${v.y}) scale(${v.k})`); }
function fit() {
  const r = $('#map').getBoundingClientRect();
  if (!r.width || !state.castles.length) return;
  const xs = state.castles.map(c => P(c)[0]), ys = state.castles.map(c => P(c)[1]);
  const minX = Math.min(...xs) - 40, maxX = Math.max(...xs) + 40, minY = Math.min(...ys) - 40, maxY = Math.max(...ys) + 50;
  const k = Math.min(r.width / (maxX - minX), r.height / (maxY - minY));
  state.view = { k, x: (r.width - (maxX - minX) * k) / 2 - minX * k, y: (r.height - (maxY - minY) * k) / 2 - minY * k };
  applyView();
}
function zoomAt(f, cx, cy) {
  const v = state.view, k = Math.max(0.2, Math.min(8, v.k * f)); f = k / v.k;
  v.x = cx - (cx - v.x) * f; v.y = cy - (cy - v.y) * f; v.k = k; applyView();
}
function centerOn(c) {
  const r = $('#map').getBoundingClientRect(), [x, y] = P(c), v = state.view;
  v.x = r.width / 2 - x * v.k; v.y = r.height / 2 - y * v.k; applyView();
}
(function setupPanZoom() {
  const svg = $('#map'); let drag = null;
  svg.addEventListener('wheel', e => { e.preventDefault(); const r = svg.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  svg.addEventListener('mousedown', e => { drag = { x: e.clientX, y: e.clientY, vx: state.view.x, vy: state.view.y, moved: false }; svg.classList.add('dragging'); });
  window.addEventListener('mousemove', e => {
    if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    state.view.x = drag.vx + dx; state.view.y = drag.vy + dy; applyView();
  });
  window.addEventListener('mouseup', () => { if (drag) svg.classList.remove('dragging'); setTimeout(() => drag = null, 0); });
  svg.addEventListener('click', () => {
    if (drag && drag.moved) return;
    if (state.selected != null) { state.selected = null; state.ownerHL = null; applyFilterClasses(); renderDetails(); }
  });
  // touch: one-finger pan, two-finger pinch
  let touch = null;
  svg.addEventListener('touchstart', e => { touch = { ts: [...e.touches].map(p => [p.clientX, p.clientY]), v: { ...state.view } }; }, { passive: true });
  svg.addEventListener('touchmove', e => {
    if (!touch) return; e.preventDefault();
    const ts = [...e.touches].map(p => [p.clientX, p.clientY]);
    if (ts.length === 1 && touch.ts.length === 1) {
      state.view.x = touch.v.x + ts[0][0] - touch.ts[0][0]; state.view.y = touch.v.y + ts[0][1] - touch.ts[0][1]; applyView();
    } else if (ts.length === 2 && touch.ts.length === 2) {
      const d = a => Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]);
      const r = svg.getBoundingClientRect();
      state.view = { ...touch.v }; zoomAt(d(ts) / d(touch.ts), (ts[0][0] + ts[1][0]) / 2 - r.left, (ts[0][1] + ts[1][1]) / 2 - r.top);
    }
  }, { passive: false });
  svg.addEventListener('touchend', () => touch = null);
  document.querySelectorAll('#mapControls [data-zoom]').forEach(b => b.onclick = () => { const r = svg.getBoundingClientRect(); zoomAt(+b.dataset.zoom, r.width / 2, r.height / 2); });
  $('#fit').onclick = fit;
})();

/* ------------------------------------------------------------------ selection / details */
function select(i, center) {
  state.selected = i;
  const c = state.byIdx.get(i);
  state.ownerHL = c ? c.account : null;
  applyFilterClasses();
  if (c && center) centerOn(c);
  switchTab('details');
  history.replaceState(null, '', `#${state.league}/${i}`);
}
const castleLink = c => { const nm = state.names[state.league + ':' + c.index] || c.official;
  return `<a href="#" data-sel="${c.index}" style="color:${FCOLOR[c.faction]}">#${c.index}${nm ? ' ' + esc(nm) : ''}</a>`; };
const nameSpan = a => `<span class="ltr">${esc(shortName(a))}</span>`;
function renderDetails() {
  const box = $('#tab-details');
  const c = state.byIdx.get(state.selected);
  if (!c) { box.innerHTML = `<p class="muted">${t('details.hint')}</p>` + overviewHTML(); bindLinks(box); return; }
  const owned = state.castles.filter(x => x.account === c.account);
  const evs = (state.history?.events || []).filter(e => e.index === c.index).slice(0, 15);
  const N = state.castles.length;
  box.innerHTML = `
    <h2>${esc(castleName(c))} <span class="badge" style="background:${FCOLOR[c.faction]}">${c.faction}</span>
      ${c.attack ? `<span class="badge attack">⚔ ${t('badge.attack')}</span>` : ''}
      ${c.weakRank ? `<span class="badge weak">${t('badge.weak', { k: c.weakRank, f: c.faction })}</span>` : ''}</h2>
    <input class="rename" id="rename" placeholder="${esc(t('rename.ph'))}" value="${esc(state.names[state.league + ':' + c.index] || '')}">
    ${c.official ? `<p class="muted" style="font-size:11px;margin:4px 0 0">${t('name.official', { n: esc(c.official), s: t('nsrc.' + c.officialSrc) })}</p>` : ''}
    <h3>${t('h.ownership')}</h3>
    <dl class="kv">
      <dt>${t('owner')}</dt><dd class="ltr">${esc(c.account)}</dd>
      <dt>${t('ownerCastles')}</dt><dd>${owned.length} ${owned.length > 1 ? '(' + owned.map(castleLink).join(', ') + ')' : ''}</dd>
      <dt>${t('captured')}</dt><dd>${fmtDate(c.captured)}</dd>
      <dt>${t('heldFor')}</dt><dd>${fmtDur(c.holdH)}</dd>
    </dl>
    <h3>${t('h.power')}</h3>
    <dl class="kv">
      <dt>${t('strength')}</dt><dd>${(c.relative_strength * 100).toFixed(1)}% <span class="muted">${t('rank', { r: c.strRank, n: N })}</span>
        <div class="bar"><div style="width:${c.relative_strength * 100}%;background:${lerpColor(RAMP_RG, c.relative_strength)}"></div></div></dd>
      <dt>${t('commanders')}</dt><dd>${fmtNum(c.commanders)} <span class="muted">${t('rank', { r: c.cmdRank, n: N })}</span></dd>
      <dt>${t('flags')}</dt><dd>${Object.keys(c.flags || {}).length ? Object.entries(c.flags).map(([k, v]) => `${esc(k)}=${esc(v)}`).join(', ') : `<span class="muted">${t('none')}</span>`}</dd>
    </dl>
    <h3>${t('h.position')}</h3>
    <dl class="kv">
      <dt>${t('block')}</dt><dd class="ltr">x ${c.block_x}, y ${c.block_y}</dd>
      <dt>${t('neighbours')}</dt><dd>${t('nbSummary', { n: c.adjacent_castle_indices.length, a: c.allies, e: `<b style="color:var(--danger)">${c.enemies}</b>` })}${c.unknownNb ? t('nbUnknown', { u: c.unknownNb }) : ''}</dd>
      <dt>${t('cluster')}</dt><dd>${t('clusterText', { n: c.clusterSize, f: c.faction })}${c.clusterSize === 1 ? t('isolated') : ''}</dd>
    </dl>
    <div class="scrollx"><table style="margin-top:6px"><thead><tr><th>#</th><th>${t('col.faction')}</th><th>${t('col.owner')}</th><th class="num">${t('col.str')}</th><th class="num">${t('col.cmd')}</th><th>${t('col.held')}</th></tr></thead><tbody>
      ${c.nb.map(n => `<tr data-sel="${n.index}"><td>${n.index}</td><td style="color:${FCOLOR[n.faction]}">${n.faction}${n.attack ? ' ⚔' : ''}</td>
        <td>${nameSpan(n.account)}</td><td class="num">${pct(n.relative_strength)}</td><td class="num">${fmtNum(n.commanders)}</td><td>${fmtDur(n.holdH)}</td></tr>`).join('')}
    </tbody></table></div>
    <h3>${t('h.castleHistory')}</h3>
    ${evs.length ? `<ul class="list">${evs.map(eventHTML).join('')}</ul>`
      : `<p class="muted">${state.history ? t('hist.noneSince', { t: fmtDate(state.history.first) }) : t('hist.unavailable')}</p>`}`;
  bindLinks(box);
  $('#rename').onchange = e => {
    const k = state.league + ':' + c.index;
    if (e.target.value.trim()) state.names[k] = e.target.value.trim(); else delete state.names[k];
    localStorage.setItem('cm.names', JSON.stringify(state.names)); renderDetails();
  };
}
function overviewHTML() {
  const recent = [...state.castles].filter(c => c.captured).sort((a, b) => Date.parse(b.captured) - Date.parse(a.captured)).slice(0, 12);
  const attacked = state.castles.filter(c => c.attack);
  return `<h3>${t('h.underAttack', { n: attacked.length })}</h3>
    ${attacked.length ? `<ul class="list">${attacked.map(c => `<li data-sel="${c.index}">⚔ ${castleLink(c)} ${nameSpan(c.account)} · ${c.faction} · ${t('cmdrsN', { n: fmtNum(c.commanders) })}</li>`).join('')}</ul>` : `<p class="muted">${t('none')}</p>`}
    <h3>${t('h.recent')}</h3>
    <ul class="list">${recent.map(c => `<li data-sel="${c.index}">${castleLink(c)} → <span style="color:${FCOLOR[c.faction]}">${c.faction}</span>
      ${nameSpan(c.account)} · <span class="muted">${t('ago', { d: fmtDur(c.holdH) })}</span></li>`).join('')}</ul>`;
}
function bindLinks(root) {
  root.querySelectorAll('[data-sel]').forEach(a => a.onclick = e => { e.preventDefault(); e.stopPropagation(); select(+a.dataset.sel, true); });
}

/* ------------------------------------------------------------------ stats */
function median(a) { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function weakestHTML() {
  return `<h3>${t('h.weakest')}</h3><p class="muted" style="font-size:11px;margin:0 0 6px">${t('weak.rule')}</p>
    <div class="cards">${FACTIONS.map(f => `<div class="card" style="border-top-color:${FCOLOR[f]}"><span style="color:${FCOLOR[f]}">${f}</span>
      <ol style="margin:4px 0 0;padding-inline-start:18px">${(state.weakest[f] || []).map(c => `<li data-sel="${c.index}" style="cursor:pointer">${castleLink(c)} ${nameSpan(c.account)}<br>
        <span class="muted">${t('weak.item', { s: (c.relative_strength * 100).toFixed(1) + '%', c: fmtNum(c.commanders), e: c.enemies })}</span></li>`).join('')}</ol></div>`).join('')}</div>`;
}
function renderStats() {
  const box = $('#tab-stats'); const cs = state.castles.filter(passes); const total = cs.length || 1;
  const fs = FACTIONS.map(f => {
    const list = cs.filter(c => c.faction === f);
    const clusters = {}; list.forEach(c => clusters[c.cluster] = c.clusterSize);
    return { f, n: list.length, cmd: list.reduce((s, c) => s + c.commanders, 0),
      avgStr: list.length ? list.reduce((s, c) => s + c.relative_strength, 0) / list.length : 0,
      full: list.filter(c => c.relative_strength >= 1).length,
      front: list.filter(c => c.enemies).length, attack: list.filter(c => c.attack).length,
      owners: new Set(list.map(c => c.account)).size, recent: list.filter(c => c.holdH != null && c.holdH < 24).length,
      medHold: median(list.map(c => c.holdH).filter(h => h != null)),
      biggest: Math.max(0, ...Object.values(clusters)), nClusters: Object.keys(clusters).length };
  });
  const pairs = {};
  for (const e of state.edges) if (e.front && passes(e.a) && passes(e.b)) { const k = [e.a.faction, e.b.faction].sort().join(' ↔ '); pairs[k] = (pairs[k] || 0) + 1; }
  const owners = {};
  for (const c of cs) { const o = owners[c.account] ||= { a: c.account, n: 0, cmd: 0, f: new Set(), idx: [] }; o.n++; o.cmd += c.commanders; o.f.add(c.faction); o.idx.push(c); }
  const topOwners = Object.values(owners).sort((a, b) => b.n - a.n || b.cmd - a.cmd).slice(0, 15);
  const topCmd = [...cs].sort((a, b) => b.commanders - a.commanders).slice(0, 10);
  const row = (k, v) => `<dt>${t(k)}</dt><dd>${v}</dd>`;

  box.innerHTML = `
    <div class="bar" style="height:14px;display:flex">${fs.map(x => `<div title="${x.f} ${x.n}" style="width:${x.n / total * 100}%;background:${FCOLOR[x.f]}"></div>`).join('')}</div>
    <div class="cards" style="margin-top:8px">${fs.map(x => `<div class="card" style="border-top-color:${FCOLOR[x.f]}">
      <span style="color:${FCOLOR[x.f]}">${x.f}</span><b>${x.n}</b><span class="muted">${t('stats.share', { p: (x.n / total * 100).toFixed(0) })}</span>
      <dl class="kv" style="margin-top:6px">
        ${row('s.cmd', fmtNum(x.cmd))}${row('s.avgStr', pct(x.avgStr))}${row('s.full', x.full)}${row('s.front', x.front)}${row('s.attack', x.attack)}
        ${row('s.recent', x.recent)}${row('s.players', x.owners)}${row('s.medHold', fmtDur(x.medHold))}${row('s.biggest', x.biggest)}${row('s.clusters', x.nClusters)}
      </dl></div>`).join('')}</div>
    ${weakestHTML()}
    <h3>${t('h.fronts')}</h3>
    <dl class="kv">${Object.entries(pairs).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('') || '<dt>—</dt><dd></dd>'}</dl>
    <h3>${t('h.perDay')}</h3>
    ${captureChart(cs)}
    <p class="muted" style="font-size:11px">${t('note.perDay')}</p>
    <h3>${t('h.strDist')}</h3>
    ${strengthChart(cs)}
    <h3>${t('h.topOwners')}</h3>
    <div class="scrollx"><table><thead><tr><th>${t('col.player')}</th><th class="num">${t('col.castles')}</th><th class="num">${t('col.cmd')}</th><th>${t('col.faction')}</th><th>#</th></tr></thead><tbody>
      ${topOwners.map(o => `<tr data-owner="${esc(o.a)}"><td>${nameSpan(o.a)}</td><td class="num">${o.n}</td><td class="num">${fmtNum(o.cmd)}</td>
        <td>${[...o.f].map(f => `<span style="color:${FCOLOR[f]}">${f}</span>`).join(' ')}</td><td>${o.idx.map(castleLink).join(' ')}</td></tr>`).join('')}
    </tbody></table></div>
    <h3>${t('h.topCmd')}</h3>
    <ul class="list">${topCmd.map(c => `<li data-sel="${c.index}">${castleLink(c)} ${nameSpan(c.account)} — ${t('cmdrsN', { n: fmtNum(c.commanders) })}</li>`).join('')}</ul>
    <div class="note">${t('note.data', { n: state.castles.length, e: state.edges.length, c: state.clusterCount })}${
      state.ghosts.length ? t('note.missing', { list: state.ghosts.map(g => '#' + g.index).join(', ') }) : ''}<br>${t('note.filtered')}</div>`;
  bindLinks(box);
  box.querySelectorAll('[data-owner]').forEach(tr => tr.onclick = () => {
    state.filters.text = tr.dataset.owner; $('#search').value = shortName(tr.dataset.owner); refreshFilters();
    const first = state.castles.find(c => c.account === tr.dataset.owner); if (first) select(first.index, true);
  });
}
function captureChart(cs) {
  const days = {};
  for (const c of cs) if (c.captured) { const d = c.captured.slice(0, 10); (days[d] ||= Object.fromEntries(FACTIONS.map(f => [f, 0])))[c.faction]++; }
  const keys = Object.keys(days).sort(); if (!keys.length) return `<p class="muted">${t('noData')}</p>`;
  const W = 420, H = 130, bw = Math.min(36, (W - 20) / keys.length - 4), max = Math.max(...keys.map(k => FACTIONS.reduce((s, f) => s + days[k][f], 0)));
  let svg = `<svg class="chart" width="${W}" height="${H + 18}" style="direction:ltr">`;
  keys.forEach((k, i) => {
    let y = H; const x = 10 + i * (bw + 4);
    for (const f of FACTIONS) { const h = days[k][f] / max * (H - 14); if (h) svg += `<rect x="${x}" y="${y - h}" width="${bw}" height="${h}" fill="${FCOLOR[f]}"><title>${k} ${f}: ${days[k][f]}</title></rect>`; y -= h; }
    svg += `<text x="${x + bw / 2}" y="${y - 3}" text-anchor="middle">${FACTIONS.reduce((s, f) => s + days[k][f], 0)}</text>`;
    svg += `<text x="${x + bw / 2}" y="${H + 13}" text-anchor="middle">${k.slice(8)}/${k.slice(5, 7)}</text>`;
  });
  return svg + '</svg>';
}
function strengthChart(cs) {
  const b = new Array(10).fill(0); cs.forEach(c => b[Math.min(9, Math.floor(c.relative_strength * 10))]++);
  const W = 420, H = 100, bw = 38, max = Math.max(1, ...b);
  let svg = `<svg class="chart" width="${W}" height="${H + 18}" style="direction:ltr">`;
  b.forEach((v, i) => { const h = v / max * (H - 14), x = 8 + i * (bw + 3);
    svg += `<rect x="${x}" y="${H - h}" width="${bw}" height="${h}" fill="${lerpColor(RAMP_RG, (i + .5) / 10)}"></rect><text x="${x + bw / 2}" y="${H - h - 3}" text-anchor="middle">${v || ''}</text>
      <text x="${x + bw / 2}" y="${H + 13}" text-anchor="middle">${i * 10}${i === 9 ? '+' : ''}%</text>`; });
  return svg + '</svg>';
}

/* ------------------------------------------------------------------ table */
const COLS = [
  ['index', '#', c => c.index, true], ['name', 'col.name', c => castleName(c)], ['faction', 'col.faction', c => c.faction],
  ['account', 'col.owner', c => c.account], ['relative_strength', 'col.str', c => c.relative_strength, true, pct],
  ['commanders', 'col.cmd', c => c.commanders, true, fmtNum], ['holdH', 'col.held', c => c.holdH ?? 1e9, true, (v, c) => fmtDur(c.holdH)],
  ['enemies', 'col.enemies', c => c.enemies, true], ['allies', 'col.allies', c => c.allies, true], ['clusterSize', 'col.cluster', c => c.clusterSize, true],
  ['ownerCount', 'col.ownerCount', c => c.ownerCount, true], ['weakRank', 'col.weak', c => c.weakRank ?? 99, true, (v, c) => c.weakRank ?? ''],
];
function renderTable() {
  const box = $('#tab-table'); const { key, dir } = state.sort; const col = COLS.find(c => c[0] === key);
  const rows = state.castles.filter(passes).sort((a, b) => { const x = col[2](a), y = col[2](b); return (x > y ? 1 : x < y ? -1 : 0) * dir; });
  box.innerHTML = `<div style="display:flex;justify-content:space-between;margin-bottom:6px"><span class="muted">${t('table.count', { n: rows.length })}</span><button id="csv">${t('csv')}</button></div>
    <div class="scrollx"><table><thead><tr>${COLS.map(c => `<th data-k="${c[0]}" class="${c[3] ? 'num' : ''} ${c[0] === key ? 'sorted' : ''}">${c[1] === '#' ? '#' : t(c[1])}${c[0] === key ? (dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr data-sel="${r.index}">${COLS.map(c => {
      const v = c[2](r); const s = c[4] ? c[4](v, r) : v;
      const style = c[0] === 'faction' ? `style="color:${FCOLOR[r.faction]}"` : '';
      return `<td class="${c[3] ? 'num' : ''} ${c[0] === 'account' ? 'ltr' : ''}" ${style}>${esc(c[0] === 'account' ? shortName(s) : s)}${c[0] === 'faction' && r.attack ? ' ⚔' : ''}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div>`;
  box.querySelectorAll('th').forEach(th => th.onclick = () => {
    state.sort = { key: th.dataset.k, dir: state.sort.key === th.dataset.k ? -state.sort.dir : (COLS.find(c => c[0] === th.dataset.k)[3] ? -1 : 1) }; renderTable();
  });
  bindLinks(box);
  $('#csv').onclick = () => {
    const head = ['index', 'name', 'faction', 'account', 'block_x', 'block_y', 'captured', 'hold_hours', 'relative_strength', 'commanders', 'under_attack', 'weakest_rank', 'neighbors', 'enemy_neighbors', 'cluster_size', 'owner_castles'];
    const lines = [head.join(',')].concat(rows.map(c => [c.index, castleName(c), c.faction, c.account, c.block_x, c.block_y, c.captured, c.holdH?.toFixed(2), c.relative_strength, c.commanders, c.attack ? 1 : 0, c.weakRank ?? '', c.adjacent_castle_indices.join(' '), c.enemies, c.clusterSize, c.ownerCount]
      .map(v => /[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : (v ?? '')).join(',')));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' }));
    a.download = `castles-${state.league}-${(state.raw.meta?.last_update || '').slice(0, 16).replace(/[:T]/g, '-')}.csv`; a.click();
  };
}

/* ------------------------------------------------------------------ events / history */
function eventHTML(e) {
  const c = state.byIdx.get(e.index); const link = c ? castleLink(c) : '#' + e.index;
  const when = `<span class="muted">${fmtDate(e.t)}</span>`;
  const who = (f, a) => `<span style="color:${FCOLOR[f]}">${f}</span> ${nameSpan(a)}`;
  if (e.type === 'capture') return `<li data-sel="${e.index}">${t('ev.capture', { c: link, from: who(e.from.faction, e.from.account), to: who(e.to.faction, e.to.account) })}
     ${e.from.faction === e.to.faction ? `<span class="muted">${t('ev.intra')}</span>` : ''} · ${when}</li>`;
  if (e.type === 'attack_start') return `<li data-sel="${e.index}">${t('ev.attackStart', { c: link, f: e.faction, a: nameSpan(e.account) })} · ${when}</li>`;
  if (e.type === 'attack_end') return `<li data-sel="${e.index}">${t('ev.attackEnd', { c: link })} · ${when}</li>`;
  if (e.type === 'commanders') return `<li data-sel="${e.index}">${t('ev.cmd', { c: link, a: fmtNum(e.from), b: fmtNum(e.to) })} · ${when}</li>`;
  return '';
}
function renderEvents() {
  const box = $('#tab-events'); const h = state.history;
  if (!h) { box.innerHTML = `<div class="note">${t('hist.offline')}</div>` + overviewHTML(); bindLinks(box); return; }
  const filt = $('#evFilter')?.value || 'all';
  const evs = h.events.filter(e => filt === 'all' || e.type === filt || (filt === 'cross' && e.type === 'capture' && e.from.faction !== e.to.faction));
  box.innerHTML = `<div class="note">${t('hist.note', { n: h.snapshots, a: fmtDate(h.first), b: fmtDate(h.last) })}</div>
    ${h.timeline.length > 1 ? `<h3>${t('h.timeline')}</h3>` + timelineChart(h.timeline) : ''}
    <h3>${t('h.events', { n: h.events.length })}</h3>
    <select id="evFilter"><option value="all">${t('evf.all')}</option><option value="capture">${t('evf.capture')}</option><option value="cross">${t('evf.cross')}</option>
      <option value="attack_start">${t('evf.attack')}</option><option value="commanders">${t('evf.cmd')}</option></select>
    ${evs.length ? `<ul class="list">${evs.slice(0, 300).map(eventHTML).join('')}</ul>` : `<p class="muted">${t('ev.empty')}</p>`}
    ${overviewHTML()}`;
  $('#evFilter').value = filt; $('#evFilter').onchange = renderEvents;
  bindLinks(box);
}
function timelineChart(tl) {
  const W = 420, H = 120, t0 = Date.parse(tl[0].t), t1 = Date.parse(tl[tl.length - 1].t) || t0 + 1;
  const max = Math.max(...tl.flatMap(s => FACTIONS.map(f => s.counts[f] || 0))) + 2;
  const X = x => 30 + (Date.parse(x) - t0) / (t1 - t0 || 1) * (W - 40), Y = v => H - v / max * (H - 10);
  let svg = `<svg class="chart" width="${W}" height="${H + 16}" style="direction:ltr"><text x="2" y="${Y(max - 2) + 4}">${max - 2}</text><text x="2" y="${H}">0</text>`;
  for (const f of FACTIONS) svg += `<polyline fill="none" stroke="${FCOLOR[f]}" stroke-width="2" points="${tl.map(s => X(s.t) + ',' + Y(s.counts[f] || 0)).join(' ')}"/>`;
  svg += `<text x="30" y="${H + 13}">${fmtDate(tl[0].t)}</text><text x="${W - 10}" y="${H + 13}" text-anchor="end">${fmtDate(tl[tl.length - 1].t)}</text>`;
  return svg + '</svg>';
}

/* ------------------------------------------------------------------ i18n + UI wiring */
function applyI18n() {
  document.documentElement.lang = LANG; document.documentElement.dir = LANGS[LANG].dir;
  document.title = `${t('title')} – Conquerors of Wraeclast`;
  document.querySelectorAll('[data-i18n]').forEach(e => e.textContent = t(e.dataset.i18n));
  document.querySelectorAll('[data-i18n-title]').forEach(e => e.title = t(e.dataset.i18nTitle));
  document.querySelectorAll('[data-i18n-ph]').forEach(e => e.placeholder = t(e.dataset.i18nPh));
}
function setLang(l) {
  LANG = l; localStorage.setItem('cm.lang', l); $('#lang').value = l; applyI18n();
  if (state.raw) renderAll();
}
function setStatus(s) { $('#status').textContent = s; }
function switchTab(tab) {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab').forEach(d => d.classList.toggle('active', d.id === 'tab-' + tab));
  renderTab(tab);
}
function renderTab(tab) { ({ details: renderDetails, stats: renderStats, table: renderTable, events: renderEvents })[tab](); }
function activeTab() { return document.querySelector('#tabs button.active').dataset.tab; }
function refreshFilters() { applyFilterClasses(); const tab = activeTab(); if (tab !== 'details') renderTab(tab); }

function renderAll() {
  renderLegend(); renderTerritory(); renderMap();
  if (!state.fitted) { fit(); state.fitted = true; }
  renderTab(activeTab());
  setStatus(t('status', { t: fmtDate(state.raw.meta?.last_update), src: t(state.sourceKey) }));
}

function addChip(f) {
  const b = el('button', { class: 'chip', html: `<span class="dot" style="background:${FCOLOR[f]}"></span>${esc(f)}` }, $('#factionChips'));
  b.onclick = () => { const s = state.filters.factions; s.has(f) ? s.delete(f) : s.add(f); b.classList.toggle('off', !s.has(f)); refreshFilters(); };
}
function addFaction(f) {
  FACTIONS.push(f); FCOLOR[f] = EXTRA_COLORS[(FACTIONS.length - 4) % EXTRA_COLORS.length];
  state.filters.factions.add(f); addChip(f);
}

function setupUI() {
  const ls = $('#lang');
  for (const [code, L] of Object.entries(LANGS)) el('option', { value: code, text: L.name }, ls);
  ls.value = LANG; ls.onchange = e => setLang(e.target.value);
  applyI18n();

  $('#league').value = state.league;
  $('#league').onchange = e => { state.league = e.target.value; localStorage.setItem('cm.league', state.league); state.selected = null; state.ownerHL = null; load(); };
  $('#refresh').onclick = () => load(true);
  $('#search').oninput = e => { state.filters.text = e.target.value; refreshFilters(); };
  $('#search').onkeydown = e => { if (e.key !== 'Enter') return; const hit = state.castles.filter(passes); if (hit.length) select(hit[0].index, true); };
  const chips = $('#factionChips');
  FACTIONS.forEach(addChip);
  $('#fStrength').oninput = e => { state.filters.minStr = +e.target.value; $('#fStrengthV').textContent = e.target.value + '%'; refreshFilters(); };
  $('#fCmd').oninput = e => { state.filters.minCmd = +e.target.value || 0; refreshFilters(); };
  $('#fAge').onchange = e => { state.filters.ageH = +e.target.value || 0; refreshFilters(); };
  $('#fFront').onchange = e => { state.filters.front = e.target.checked; refreshFilters(); };
  $('#fAttack').onchange = e => { state.filters.attack = e.target.checked; refreshFilters(); };
  $('#fWeak').onchange = e => { state.filters.weak = e.target.checked; refreshFilters(); };
  $('#fReset').onclick = () => {
    Object.assign(state.filters, { factions: new Set(FACTIONS), text: '', minStr: 0, minCmd: 0, ageH: 0, front: false, attack: false, weak: false });
    $('#search').value = ''; $('#fStrength').value = 0; $('#fStrengthV').textContent = '0%'; $('#fCmd').value = 0; $('#fAge').value = '';
    $('#fFront').checked = $('#fAttack').checked = $('#fWeak').checked = false; chips.querySelectorAll('.chip').forEach(c => c.classList.remove('off')); refreshFilters();
  };
  $('#colorMode').onchange = e => { state.colorMode = e.target.value; renderLegend(); renderTerritory(); renderMap(); };
  $('#optTerritory').onchange = renderTerritory;
  ['#optEdges', '#optFront', '#optLabels', '#optSize', '#labelMode', '#optLandmarks'].forEach(s => $(s).onchange = renderMap);
  $('#optRotate').onchange = () => { localStorage.setItem('cm.rotate', $('#optRotate').checked ? '1' : '0'); renderTerritory(); renderMap(); fit(); };
  $('#optRotate').checked = localStorage.getItem('cm.rotate') !== '0';
  $('#optWeak').onchange = () => { renderLegend(); renderMap(); };
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => switchTab(b.dataset.tab));
  window.addEventListener('resize', () => { if (state.castles.length) fit(); });

  const m = location.hash.match(/^#(\w+)\/(\d+)$/);
  if (m && LEAGUE_API[m[1]]) { state.league = m[1]; $('#league').value = m[1]; state.pendingSelect = +m[2]; }
  window.addEventListener('hashchange', () => {
    const h = location.hash.match(/^#(\w+)\/(\d+)$/);
    if (!h || !LEAGUE_API[h[1]]) return;
    if (h[1] !== state.league) { state.league = h[1]; $('#league').value = h[1]; load().then(() => select(+h[2], true)); }
    else if (+h[2] !== state.selected && state.byIdx.has(+h[2])) select(+h[2], true);
  });
}

setupUI();
load().then(() => { if (state.pendingSelect != null && state.byIdx.has(state.pendingSelect)) select(state.pendingSelect, true); });
setInterval(() => load(), REFRESH_MS);
