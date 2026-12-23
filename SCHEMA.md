# API schema – endgame castles

```
GET https://web.poecdn.com/api/endgame-castles/<league name, URL-encoded>
```

| League | API name |
|---|---|
| Trade | `Conquerors of Wraeclast` |
| Hardcore | `HC Conquerors of Wraeclast` |
| SSF | `SSF Conquerors of Wraeclast` |
| HC SSF | `HC SSF Conquerors of Wraeclast` |

- **CORS:** the server sends no `Access-Control-Allow-Origin` header, so browsers can't read it directly. That's why there's a local proxy (`server.js`) and static snapshots refreshed by a GitHub Action.
- **Caching:** `Cache-Control: max-age≈294`, so data changes roughly every 5 minutes.

## Response

```json
{ "data": [ { …castle… } ], "meta": { "last_update": "2026-12-23T05:24:41Z" } }
```

| Field | Type | Meaning | Used for |
|---|---|---|---|
| `meta.last_update` | ISO-8601 | When GGG last refreshed the snapshot | status line, history timestamps |
| `index` | int | Stable castle id (0–99). **Not** its array position | labels, deep links, custom names |
| `block_x`, `block_y` | int | Atlas grid position (x ≈ −22…21, y ≈ 0…21, y grows **up**) | map layout |
| `captured` | ISO-8601 | When the current owner captured it | hold time, age coloring, captures per day, "captured within" filter, weakest tie-break |
| `faction` | string | `Ezomyte` / `Maraketh` / `Karui` | colors, territory, front lines, clusters, per-faction stats |
| `account` | string | Owner account `name#1234` | owner coloring, castles per player, leaderboard |
| `relative_strength` | float 0–1 | Strength relative to the castle's maximum (1 = full) | strength coloring, ranking, histogram, filter, **weakest 5 per faction** |
| `commanders` | int | Commanders garrisoned (very skewed: 0 … 15k+) | log coloring, marker size, ranking, totals, weakest tie-break |
| `adjacent_castle_indices` | int[] | Neighbouring castles (symmetric graph, 1–7 neighbours) | adjacency and front lines, hostile/allied counts, territory clusters, front length |
| `flags` | object | Status flags. Only `{"UnderAttack": true}` has been seen | pulsing ring, filter, attack start/end events |

## Observations

- In the Trade league, castle **#79 is missing** from `data` but is still listed as a neighbour. It's drawn as "?" at the average position of its neighbours.
- The API has no castle names and no history. History comes from comparing snapshots, so captures that happen and get reversed between two snapshots are missed.
