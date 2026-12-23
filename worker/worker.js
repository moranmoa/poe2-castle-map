// Cloudflare Worker: a tiny CORS proxy for GGG's public endgame-castles API, so the static site
// (GitHub Pages) can show live data. Only the 4 known leagues can be requested; responses are cached ~60 s.
//   GET https://<worker>/?league=trade|hc|ssf|hcssf
const LEAGUES = {
  trade: 'Conquerors of Wraeclast',
  hc: 'HC Conquerors of Wraeclast',
  ssf: 'SSF Conquerors of Wraeclast',
  hcssf: 'HC SSF Conquerors of Wraeclast',
};
const ALLOWED_ORIGINS = ['https://moranmoa.github.io', 'http://localhost:5178', 'http://localhost:5181', 'http://127.0.0.1:5178'];

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'GET') return new Response('method not allowed', { status: 405, headers: cors });

    const league = new URL(request.url).searchParams.get('league') || 'trade';
    if (!LEAGUES[league]) return new Response('unknown league', { status: 400, headers: cors });

    const upstream = 'https://web.poecdn.com/api/endgame-castles/' + encodeURIComponent(LEAGUES[league]);
    const res = await fetch(upstream, { cf: { cacheTtl: 60, cacheEverything: true }, headers: { 'User-Agent': 'poe2-castle-map (cloudflare worker)' } });
    return new Response(res.body, {
      status: res.status,
      headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' },
    });
  },
};
