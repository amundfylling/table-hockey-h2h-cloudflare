# Table Hockey H2H

Table hockey comparisons built from static data on Cloudflare Pages. The browser reads JSON
compiled at build time. Pages Functions handle link previews, crawler summaries and redirects.

Use the [project wiki](docs/wiki/index.md) to trace a feature, find the code and tests behind a
statistic, or browse by [tag](docs/wiki/tags.md) or [source file](docs/wiki/sources.md).

Update the affected docs with each code change. Run `python3 docs/wiki/check.py --base HEAD`
before committing (Python 3.11+). CI checks the full PR or push. See the
[maintenance guide](docs/wiki/AGENTS.md) for review notes and index generation.

## Data source

The primary results and profiles come from:

- https://github.com/amundfylling/Scorpion-Scraper-2.0

Raw URLs (overridable via env vars):

- `MATCHES_PARQUET_URL`: `https://raw.githubusercontent.com/amundfylling/Scorpion-Scraper-2.0/main/data/scraped_matches.parquet`
- `PLAYERS_CSV_URL`: `https://raw.githubusercontent.com/amundfylling/Scorpion-Scraper-2.0/main/data/players_data.csv`
- `TOURNAMENTS_CSV_URL`: `https://raw.githubusercontent.com/amundfylling/Scorpion-Scraper-2.0/main/data/tournament_data.csv`
- `TOURNAMENT_METADATA_CSV_URL`: `https://raw.githubusercontent.com/amundfylling/Scorpion-Scraper-2.0/main/data/tournament_metadata.csv`
- `RANKING_TXT_URL`: `https://stiga.trefik.cz/ithf/ranking/ranking.txt`
- `EXTRA_MATCHES_URL`: bordshockey.net supplemental results Parquet, `https://raw.githubusercontent.com/amundfylling/bordshockey.net-scraper/refs/heads/main/data/bordshockey_results.parquet` (set to an empty string to disable)
- `TABLE_HOCKEY_EU_MATCHES_URL`: table-hockey.eu results Parquet in the same schema, `https://raw.githubusercontent.com/amundfylling/table-hockey-eu-fetch/refs/heads/main/data/table_hockey_eu_results.parquet` (set to an empty string to disable)
- `TREFIK_MATCHES_URL`: Czech results from stiga.trefik.cz, built by [table-hockey-scrapers](https://github.com/amundfylling/table-hockey-scrapers), `https://raw.githubusercontent.com/amundfylling/table-hockey-scrapers/refs/heads/claude/project-thread-1p5hg7/data/trefik_results.parquet` (set to an empty string to disable)
- `FINLAND_MATCHES_URL`: Finnish results from tulos.poytajaakiekko.fi, `https://raw.githubusercontent.com/amundfylling/table-hockey-scrapers/refs/heads/claude/project-thread-1p5hg7/data/finland_results.parquet`. The scraper has no Finnish results yet, so a missing file (HTTP 404) or an empty one is skipped (set to an empty string to disable)
- `ESCORE_MATCHES_URL`: Latvian results from escore.live, `https://raw.githubusercontent.com/amundfylling/table-hockey-scrapers/refs/heads/claude/project-thread-1p5hg7/data/escore_results.parquet` (set to an empty string to disable)
- `GALDAHOKEJS_MATCHES_URL`: Latvian results from galdahokejs.lv, `https://raw.githubusercontent.com/amundfylling/table-hockey-scrapers/refs/heads/claude/project-thread-1p5hg7/data/galdahokejs_results.parquet` (set to an empty string to disable)
- `REQUIRE_RANKINGS`: set to `1` to fail the build instead of deploying without ranking data
- `MIN_RANKING_ROWS`: minimum parsed ranking rows when rankings are required (CI: `1000`)
- `MAX_RANKING_AGE_DAYS`: optional maximum age for required ranking data (CI: `45`)
- `REQUIRE_TOURNAMENT_METADATA`: set to `1` to require tournament-level metadata
- `MIN_TOURNAMENT_LEVELS`: minimum parsed tournament levels when metadata is required (CI: `1000`)
- `MAX_MAIN_REJECTION_RATE`: maximum rejected fraction of primary match rows (CI: `0.01`)
- `MAX_EXTRA_REJECTION_RATE`: maximum rejected fraction of rows, checked per supplemental source (CI: `0.40`)

## Build-time slicing

`python3 scripts/build_h2h.py`:

- Downloads raw data into `.cache/`.
- Converts and normalizes types.
- Joins current world ranking data by `RankingID` / `ID_Player`.
- Joins tournament level metadata by `TournamentID`.
- Filters to players with at least `MIN_MATCHES` matches (`50` by default).
- Keeps games between eligible players in H2H files. Ratings, tournament results and records
  draw on the wider dataset. See [counting rules](docs/wiki/articles/counts.md).
- Generates static JSON into `public/data/`:
  - `players.json` (eligible profiles)
  - `tournaments.json`
  - `meta.json` (counts, validation metrics, and source hashes; powers the freshness footer)
  - `h2h/{playerId}.json` (one file per player; opponents nested)
  - `og/{playerId}.json` (compact share metadata for the Pages Function)
  - `leaderboard.json` (rated profiles grouped by alias, best first)
  - `unexpected.json` (ranked pairs for [Most Unexpected Rivalries](docs/wiki/articles/unexpected.md))
  - `tournament-list.json` (browse rows excluding team events and fragments)
  - `t/{id % 1000}.json` (tournament details and redirects)
  - `records.json` and `rivalries.json` (home highlights)
  - `ithf-tournaments.json` (when calendar links are available)

The build writes a complete sibling staging tree and swaps it into `public/data/` only after every
artifact succeeds, so an interrupted local build leaves the previous complete dataset available.

Full source downloads and generated JSON stay out of Git. A small committed fixture supports
the [pipeline snapshot](docs/wiki/articles/verification.md).

## Local run

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
npm ci
python3 scripts/build_h2h.py
python3 -m http.server --directory public 8000
```

Open `http://localhost:8000`.

Run the data validation tests with:

```bash
python -m unittest discover -s tests -v
node --test tests-js/*.test.mjs
```

For a smaller local H2H build, raise the match threshold:

```bash
MIN_MATCHES=1000 python3 scripts/build_h2h.py
```

To rebuild from files already present in `.cache/` without refreshing the sources:

```bash
SKIP_DOWNLOADS=1 python3 scripts/build_h2h.py
```

## Cloudflare Pages deployment

Required GitHub Secrets:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_PROJECT_NAME`

The GitHub Actions workflow validates pull requests, then builds and deploys the dataset on
push to main, daily at 04:00 UTC, or via manual dispatch. The daily run can skip the build and
deploy when source files match and no new pending ITHF event needs checking. CI also runs an
accessibility check of the main views (`npm ci && npm run a11y`, after the data build) and
repeats clicks that once went wrong (`npm run interactions`). Just before the checks it gives all
scripts one shared version, so browsers never mix cached scripts with new ones.

## Changing the data source

Override URLs at build time using environment variables:

```bash
export MATCHES_PARQUET_URL="https://raw.githubusercontent.com/your-org/your-repo/main/data/scraped_matches.parquet"
export PLAYERS_CSV_URL="https://raw.githubusercontent.com/your-org/your-repo/main/data/players_data.csv"
export TOURNAMENTS_CSV_URL="https://raw.githubusercontent.com/your-org/your-repo/main/data/tournament_data.csv"
export TOURNAMENT_METADATA_CSV_URL="https://raw.githubusercontent.com/your-org/your-repo/main/data/tournament_metadata.csv"
export RANKING_TXT_URL="https://example.com/ranking.txt"
export EXTRA_MATCHES_URL="https://example.com/supplemental-results.parquet"
export TABLE_HOCKEY_EU_MATCHES_URL="https://example.com/table-hockey-eu-results.parquet"
export TREFIK_MATCHES_URL="https://example.com/trefik-results.parquet"
export REQUIRE_RANKINGS=1
python3 scripts/build_h2h.py
```
