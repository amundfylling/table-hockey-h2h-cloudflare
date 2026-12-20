---
tags: [build, data, identity]
---

# Source files and validation

Start in [main and EXTRA_SOURCES](../../../scripts/build_h2h.py). The primary inputs are
Sportscorpion matches, player profiles, tournaments, tournament metadata and an ITHF ranking
text file. [download.py](../../../scripts/download.py) defines their defaults and handles conditional
requests and retries. The [workflow](../../../.github/workflows/build.yml) can override local defaults.

Two optional Sportscorpion inputs supply [team results](tournaments.md).
`TEAM_MATCHES_PARQUET_URL` selects team scores, including matches with no individual games.
`FINAL_STANDINGS_CSV_URL` selects final placings. Both enter the source hashes when present.

| Supplemental feed | URL setting | Source marker |
|---|---|---|
| Swedish results | `EXTRA_MATCHES_URL` | `bordshockey` |
| European results | `TABLE_HOCKEY_EU_MATCHES_URL` | `table-hockey.eu` |
| Czech results | `TREFIK_MATCHES_URL` | `trefik` |
| Finland | `FINLAND_MATCHES_URL` | `poytajaakiekko` |
| Latvian results | `ESCORE_MATCHES_URL` | `escore.live` |
| Latvian results | `GALDAHOKEJS_MATCHES_URL` | `galdahokejs` |

An empty URL disables that feed. Finland allows a missing file. The last four share
`TABLE_HOCKEY_SCRAPERS_DATA_URL`. Check the current constant before assuming a branch.
The [migration plan](../../../plans/007-read-scraper-data-from-a-stable-branch.md) records intent.

## Adding a feed or diagnosing missing rows

1. Give the file a unique cache name and validation key in `EXTRA_SOURCES`. Add its marker
   and precedence to `DATA_SOURCES`. `classify_sources` uses the row's `source` text.
   Unmatched text falls back to the primary source, even for a supplemental file.
2. Check `read_extra_matches_parquet` for column translations, source URLs and IDs. A missing
   player ID can be filled by a unique normalized name. See [identity](identity.md).
3. `process_matches_df` requires distinct positive IDs and nonnegative integral scores,
   rejects placeholder scores and marks walkovers for [reconciliation](reconciliation.md).
   Unknown overtime labels become false. Unparseable dates can survive as missing dates.
4. Compare `meta.json`'s `source_validation` with `sources`. The first records input checks
   and removals. The second describes games left in the published H2H population.
   CI allows at most 1% primary rejection and 40% per supplemental feed. It also requires
   1,000 ranking rows, a ranking at most 45 days old and 1,000 tournament levels.

Cover [row validation](../../../tests/test_match_validation.py), [schema and source IDs](../../../tests/test_bordshockey_source_fields.py),
[missing files](../../../tests/test_download_not_found.py), [errors](../../../tests/test_data_errors.py),
[ranking parsing](../../../tests/test_ranking_data.py), [levels](../../../tests/test_tournament_metadata.py)
and [source totals](../../../tests/test_source_summary.py). Check [the fixture](verification.md)
when adding a required file.

[Wiki](../index.md) · [#build](../tags.md#build) · [#data](../tags.md#data) · [#identity](../tags.md#identity)
