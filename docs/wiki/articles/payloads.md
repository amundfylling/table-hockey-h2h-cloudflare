---
tags: [architecture, build, data]
---

# Generated files and their readers

For the full flow see [architecture](overview.md). Paths in the table are relative to
`public/data/`. [build_h2h.py](../../../scripts/build_h2h.py)
writes a sibling `.data-build/` tree, then `publish_staged_data` swaps it into place
with `.data-previous/` as backup. [Atomic publish tests](../../../tests/test_atomic_publish.py)
cover recovery. [Sitemaps](routing.md) are written separately after the swap.

| File | Writer or purpose | Reader |
|---|---|---|
| `players.json` | Eligible profiles, search keys and world ranking | [Finder](selection.md) |
| `h2h/{id}.json` | `build_player_files` | [Career and matchup loader](loading.md) |
| `og/{id}.json` | `og_payload` and `OG_SUMMARY_KEYS` | [Pages Functions](routing.md) |
| `tournaments.json` | Source tournament catalog from `load_tournaments` | Separate from the browse list |
| `t/{id % 1000}.json` | `build_tournament_files`, object keyed by full ID | [Event page](tournaments.md) |
| `ithf-tournaments.json` | Calendar links when available | [Next build](ithf.md) |
| `tournament-list.json`, `leaderboard.json` | Compact tables, each with a `fields` array | [Browse pages](browse.md) |
| `unexpected.json` | `players` by ID and ranked `rivalries` rows in `fields` order | [Giant killers](unexpected.md) |
| `records.json`, `rivalries.json` | Home highlights with different populations | [Home](browse.md) |
| `meta.json` | Time, totals, source hashes, validation and optional pending ITHF IDs | [Footer and CI](deployment.md) |

## Reading one player file

`player` describes the owner. `rating` is optional. `opponents["42"]` holds `player`,
`summary`, `matches` and, when available, `forecast` and `vs_rating`. Each match carries
event, stage, round, date, overtime, provenance and goals. Switching owners exchanges
`goals_for_player` and `goals_for_opponent`, wins and losses, and reverses the forecast.
Draws, dates, match count and overtime count stay the same.

## Adding a field

Decide its scope first. A per-game field needs serialization on both sides and
[normalization](../../../public/js/data.js). A total for filtered results must be recomputed in
[the view](results.md). Expose preview data deliberately through `og_payload`, which
omits match arrays. Verify [compact data](../../../tests/test_og_payload.py),
[mirrored records](../../../tests/test_h2h_integrity.py) and [the snapshot](verification.md).
Never edit generated JSON or scan the player directory.

[Wiki](../index.md) · [#architecture](../tags.md#architecture) · [#build](../tags.md#build) · [#data](../tags.md#data)
