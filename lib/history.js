// Shared history helpers (used by server.js and scripts/update-data.js)
'use strict';

const LEAGUES = {
  trade: 'Conquerors of Wraeclast',
  hc: 'HC Conquerors of Wraeclast',
  ssf: 'SSF Conquerors of Wraeclast',
  hcssf: 'HC SSF Conquerors of Wraeclast',
};
const API = 'https://web.poecdn.com/api/endgame-castles/';

// Compact row: [index, faction, account, captured, relative_strength, commanders, underAttack]
const compact = json => json.data.map(c => [c.index, c.faction, c.account, c.captured, c.relative_strength, c.commanders,
  c.flags && c.flags.UnderAttack ? 1 : 0]);

const factionCounts = rows => {
  const counts = {};
  for (const r of rows) counts[r[1]] = (counts[r[1]] || 0) + 1;
  return counts;
};

// Events between two compact snapshots (prev may be null). Returned oldest → newest.
function diff(prevRows, rows, t) {
  if (!prevRows) return [];
  const prev = new Map(prevRows.map(r => [r[0], r]));
  const events = [];
  for (const r of rows) {
    const p = prev.get(r[0]);
    if (!p) continue;
    if (p[2] !== r[2] || p[3] !== r[3]) {
      events.push({ t, type: 'capture', index: r[0], captured: r[3],
        from: { faction: p[1], account: p[2] }, to: { faction: r[1], account: r[2] } });
    }
    if (!p[6] && r[6]) events.push({ t, type: 'attack_start', index: r[0], faction: r[1], account: r[2] });
    if (p[6] && !r[6]) events.push({ t, type: 'attack_end', index: r[0], faction: r[1], account: r[2] });
    if (p[2] === r[2] && Math.abs(r[5] - p[5]) >= 5)
      events.push({ t, type: 'commanders', index: r[0], faction: r[1], account: r[2], from: p[5], to: r[5] });
  }
  return events;
}

// Build the /api/history shape from a list of {t, rows} snapshots
function build(league, snaps) {
  const events = [], timeline = [];
  let prev = null;
  for (const s of snaps) {
    timeline.push({ t: s.t, counts: factionCounts(s.rows) });
    events.push(...diff(prev, s.rows, s.t));
    prev = s.rows;
  }
  return { league, snapshots: snaps.length, first: snaps[0] ? snaps[0].t : null,
    last: snaps.length ? snaps[snaps.length - 1].t : null, timeline, events: events.reverse() };
}

module.exports = { LEAGUES, API, compact, factionCounts, diff, build };
