# Project wiki

Start with [the task index](docs/wiki/index.md) and the article closest to the question.
Follow its links to the relevant functions and tests. For a known file, use the
[source index](docs/wiki/sources.md). Verify behavior against the current checkout.

Documentation is part of every code change. Update all affected wiki, project and public
docs without waiting for a reminder. Before committing or handing back uncommitted edits,
run `python3 docs/wiki/check.py --base HEAD` from the repository root. Resolve each finding
and rerun the check. Follow [the maintenance guide](docs/wiki/AGENTS.md) for the full branch
check, recording why unchanged text remains accurate and adding new sources.

# Project Overview

Table Hockey H2H is a static, zero-runtime head-to-head statistics and matchup comparison dashboard
for competitive table hockey players and fans. The project adopts a build-time data-slicing
architecture, where raw Parquet and CSV tournament datasets are ingested, cleaned, and compiled
into highly optimized, static JSON files at CI/CD build time, which are then deployed to Cloudflare
Pages. This design enables a lightning-fast, serverless, and mobile-friendly frontend matchup
exploration interface with zero runtime database queries.

## Repository Structure

* `.github/` - Houses GitHub Action workflows for daily automated and push-triggered builds.
* `.cache/` - Local cache directory used by build scripts to store downloaded source files.
* `design-system/` - Contains design resource directories and specifications.
* `functions/` - Cloudflare Pages Functions: `index.js` fills in the page head (title,
  description, canonical, OG tags) for `/?p1=…&p2=…` views and writes a plain HTML summary with
  JSON-LD for crawlers that do not run scripts (hidden in browsers; `main.js` removes it on
  start), reading only the small `data/og/{id}.json` files; `tournament.js` does the same head
  work for tournament pages, `wrapped.js` sets campaign previews, `h2h/` serves legacy share
  links and `_middleware.js` redirects legacy hosts and IDs.
* Search: the build writes `public/sitemap.xml` as an index of `public/sitemaps/*.xml` (site
  pages, every player, tournament and pair, at most 50,000 links per file). `public/llms.txt`
  describes the site for AI tools. After each deploy, `scripts/indexnow.py` submits pages whose
  lastmod is in the last week to IndexNow (Bing); its key file is `public/<key>.txt`.
* `prompts/` - Historical feature prompts kept as project records.
* `public/` - The static web root containing the HTML, CSS, and vanilla JS frontend application.
* `public/js/` - Frontend ES modules (see "Frontend Module Map" below).
* `scripts/` - Ingestion, caching, and processing Python scripts used to build the static dataset.
  `ithf_match.py` matches tournament pages to the ITHF world ranking calendar. The CI build
  (`ITHF_LINK_NEW=1`) starts from the links the live site publishes in
  `data/ithf-tournaments.json` plus the committed `data/ithf-tournaments.json`, looks up only
  tournaments of the last 60 days that have no link yet (`link_new`), and publishes all links
  again. meta.json's `ithf_pending` lists the unlinked ITHF tournaments near those pages, and a
  scheduled run with unchanged sources still builds when a new one appears (`pending_ids`). Running the script by hand after a build redoes every link into the committed file.
  The links let the ITHF final table settle the champion when the page's own games name
  someone else (`apply_ithf`).
  `tournaments.py` builds the per-tournament files (standings, brackets, champion, upsets by a
  pre-game Elo rating). Team events also read the Scorpion scraper's `team_matches.parquet`
  (every team match with its team score, also when no games were entered) and
  `tournament_final_standings.csv` (places 1 and 2 name the winning and runner-up team); both
  are optional, and without them team pages fall back to what the games show.
  `ratings.py` computes each player's Glicko-2 rating (with goal difference) game by game;
  the history is stored as `rating` in `data/h2h/{id}.json` and drawn on player pages, and each
  opponent entry gets a `forecast` ([win, draw, loss] if they met today, ratings plus how the
  pair has done against them) shown on matchup pages. The rating also carries `nations`: the
  player's results against each opponent nation next to the ratings' pre-game expectation, drawn
  as "Against each nation" on player pages (`nationEdges` in `insights.js` names the clear gaps).
* `tests/` - Automated Python integration and validation tests verifying match counts and data sanity.

## Build & Development Commands

```bash
# Setup Virtual Environment (use python3; `python` is not aliased on macOS)
python3 -m venv .venv
source .venv/bin/activate

# Install Dependencies
pip install -r requirements.txt

# Build H2H Static Data (local run)
python3 scripts/build_h2h.py

# Customize Build Threshold
MIN_MATCHES=1000 python3 scripts/build_h2h.py

# Run Local Web Server
python3 -m http.server --directory public 8000

# Run Tests (discovery is required; bare `python -m unittest -v` runs 0 tests)
python -m unittest discover -s tests -v
```

## Code Style & Conventions

* **Python**: Follows PEP 8 coding standards. Imports are sorted. Pandas data operations should
  favor vectorization over slow iterative row loops.
* **Frontend**: Vanilla ES6 JavaScript modules and vanilla CSS. Mobile-first design principles
  using the colour tokens in `public/styles.css`, Schibsted Grotesk (Golos Text for Cyrillic) and
  Barlow Condensed numerals as defined in `DESIGN.md`.
* **Formatting**: Line lengths should be wrapped to approximately 100 characters where possible.
* **Commit-message template**:
  > TODO: A standard commit-message template is not configured in this repository.

## Architecture Notes

```mermaid
graph TD
    subgraph Ingestion
        A[Scorpion-Scraper Parquet] -->|Download| D[scripts/build_h2h.py]
        B[bordshockey.net Parquet] -->|Download| D
        K[table-hockey.eu Parquet] -->|Download| D
        L[table-hockey-scrapers Parquets: Trefik, Finland, escore, galdahokejs] -->|Download| D
        C[ITHF World Rankings TXT] -->|Download| D
    end
    subgraph Build Time Processing
        D -->|1. Normalize Names & Dates| E[Clean & Deduplicate Data]
        E -->|2. Join Rankings & Metadata| F[Generate Static JSON]
    end
    subgraph Deployed Pages Artifacts
        F -->|players.json| G[public/data/]
        F -->|tournaments.json| G
        F -->|meta.json| G
        F -->|h2h/ID.json| G
    end
    subgraph Zero-Runtime Client
        G -->|Fetch JSON via HTTP| H[public/js/main.js]
        I[public/index.html] --> H
        J[public/styles.css] --> H
    end
```

The backend data-generation pipeline downloads raw tournament results, player profiles, and
rankings, normalizes names and date structures, and deduplicates matching results across overlapping
sources. A shared game keeps the later source's row, unless that would split one event over two
pages (one source has the whole event, the other only part): then it stays with the bigger page.
A page left with only a few of an event's games gets `part_of`; a tournament left with none gets a
`moved_to` entry in `data/t/`, which the page and `functions/tournament.js` redirect. It filters players with at least `MIN_MATCHES` (default 50) and groups all head-to-head
records into single player-centric files under `public/data/h2h/{playerId}.json`. The frontend is a
zero-runtime static application served by Cloudflare Pages that dynamically fetches these
pre-computed JSON files from `public/data/` using standard AJAX requests, preventing database
overhead and ensuring instant loading times on mobile and desktop.

## Frontend Module Map

The frontend is vanilla ES modules under `public/js/`, loaded from `index.html` via
`<script type="module" src="js/main.js">`:

* `main.js` - Orchestration: init, compare flow, stage/mode tabs, swap, idle/loading states,
  data-freshness footer, copy link.
* `state.js` - Shared mutable state, the `elements` DOM registry, localStorage helpers, mode helpers.
* `constants.js` - Table column definitions, URL param keys, inline SVGs, country flags.
* `utils.js` - Pure helpers (text/date/stage normalization, HTML escaping, counted words:
  `plural(1, "game")`).
* `names.js` - Short player names: `lastName`, and `shortNames` for the two sides of a matchup,
  which falls back to first names when both share a surname.
* `data.js` - JSON fetching, matchup/player/opponents loaders.
* `players.js` - Player record helpers, input selection state, alias/ID resolution.
* `typeahead.js` - Player search dropdowns (combobox ARIA pattern).
* `url-state.js` - URL <-> app-state sync (query params, restore, clear) and the tab title.
* `page-title.js` - Page title format shared by the browser tab and `functions/index.js`.
* `tournament-page.js` - The tournament page (`tournament.html?id=…`), rendered from
  `data/t/{id % 1000}.json`. `date-range.js` formats its dates and names that file (also used
  by `functions/tournament.js`).
* `leaderboard-page.js` - The ratings leaderboard (`leaderboard.html`), from
  `data/leaderboard.json` (`build_leaderboard` in `build_h2h.py`).
* `rivalries.js` - Most Unexpected Rivalries at `leaderboard.html?view=rivalries`. The build
  writes `data/unexpected.json`. Keep its eligibility rules aligned with `rivalryEdge` in
  `insights.js` and the [matchup comparison](docs/wiki/articles/unexpected.md).
* `tournaments-page.js` - The tournaments browse page (`tournaments.html`), from
  `data/tournament-list.json` (`build_tournament_list` in `tournaments.py`). Both browse pages
  share `browse.js` (compact "fields + rows" JSON, filters kept in the URL).
* `recent.js` - Recent-matchup chips + first-visit suggestions (`initRecent({ onCompare })`).
* `filters.js` - Filter bar, advanced panel, active-filter chips.
* `summary.js` - H2H scoreboard + highlight cards.
* `switcher.js` - Matchup hero name popover: swap one player for another opponent, or open their career.
* `opponents.js` - Single-player opponents table (sortable, min-games slider).
* `charts.js` - SVG charts + the chart tooltip system.
* `story.js` - Story rail on player and matchup pages: a sticky section tracker beside the
  results from 1360px up, a slim top bar with a tap-to-open list below that (it stands in for
  the phone score bug). Sections are marked with `data-story` in `index.html`.
* `story-lines.js` - Pure helpers that write the rail's one-line finding for each section.
* `table.js` - Match table (sorting, pagination, expandable rows, series detail panels).
* `game-context.js` - Pure helpers for the expanded game row (series, H2H record after the game, previous meeting).
* `form.js` - Recent-form chips strip.
* `series.js` - Playoff series aggregation.
* `share.js` - Share image: preview dialog (bottom sheet on phones) with share sheet, copy and
  download, and the data the card shows. `share-card.js` draws the 1080×1350 card from that data.
* `theme.js` - Dark/light theme + info popovers.
* `wrapped-page.js` - [2026 Wrapped](docs/wiki/articles/wrapped.md) uses `wrapped.js` for
  season statistics, `wrapped-story.js` and `wrapped-motion.js` for chapters, and
  `wrapped-art.js` for posters.

## Frontend Conventions

* **Cache busting**: bump the `styles.css?v=` query in `index.html` whenever CSS ships. Script
  addresses carry no version in the repository: browsers keep scripts for 4 hours, so the deploy
  runs `scripts/version-scripts.mjs`, which gives every script and import the same `?v=`. That
  keeps a returning visitor from mixing cached scripts with new ones, which breaks the page.
* **Formulas** (ratings page): write each one as TeX in `data-tex` on a `.math` span or a
  `.doc-formula` div (`data-display`), with `<!--math--><!--/math-->` inside, then run
  `node scripts/render-math.mjs`. It typesets them with KaTeX at authoring time, so the page ships
  no maths JS; the stylesheet and woff2 fonts are vendored to `public/katex/` and
  `public/fonts/katex/`. `npm test` fails when the page is out of date.
* **Changelog**: `public/changelog.html` (served at `/changelog`, linked from every footer) lists
  releases for players and fans in plain words, newest first. When a change people will notice
  ships, add it to a new release or the newest one if it shipped the same day. A big change takes the
  next whole number (`release-major`, 5.0); smaller additions and fixes take the next decimal (4.3).
  Leave out changes nobody sees (build speed, refactors, CI).
  Mark each line `data-type="new"` (something people couldn't do before), `"improved"` (works
  better) or `"fixed"` (was wrong), listed in that order; the page's filter and badges read it.
* **Guide**: `public/guide.html` (served at `/guide`, linked from every footer) walks through the
  site with annotated screenshots. `node scripts/guide-screenshots.mjs` captures them from the live
  site (or `GUIDE_BASE_URL`) in light/dark at desktop and phone width into `public/guide/`, and
  rewrites each `<!--figure:id-->` block with the images and numbered markers. Captions live in
  the HTML; what each figure shows and where its markers point live in the script. Re-run it when
  a pictured view changes noticeably. On phones (600px and below) `guide-page.js` rebuilds each
  section into a snap-scrolling tour from the same markup (one card per note over a sticky
  screenshot that pans to the marker), so captions and markers still only live in one place.
* **Module wiring**: modules that need a callback into `main.js` use dependency injection
  (`initTable(updateView)`, `initFilters(updateView)`, `initRecent({ onCompare })`) instead of
  importing `main.js` - do not introduce import cycles.
* **Design tokens**: radius scale is 6/8/10/12px (scoreboard family uses 12px); form controls never
  go below `1rem` (iOS Safari zooms on smaller); small orange text uses `--accent-dark` (WCAG AA),
  bright `--accent` is reserved for large text, fills and graphics; breakpoints are 600px (mobile
  card layout), 800px (match-table column fold) and 900px (stacked layout).
* **Chart tooltips**: bound via `bindChartTooltip` (pointer events; touch taps persist ~2.5s).
  Placement must never cover the hovered element - anchored to the hovered region and placed
  side -> above -> below in that preference order.
* **ARIA**: typeaheads use the combobox pattern with `aria-activedescendant`; tab sets use roving
  tabindex with arrow-key navigation.
* **Browser audits**: serve `public/` locally, then drive headless Chrome with Playwright
  (installed in `.venv`) for visual regression checks; screenshots go to `/tmp`.

## Testing Strategy

The testing suite consists of integration and verification tests under `tests/` using Python's
standard `unittest` framework.

* **Local Test Execution**:
  ```bash
  python -m unittest discover -s tests -v
  ```
* **Accessibility check**: after the data build, `npm ci && npm run a11y` loads the home, player,
  matchup, tournament, ratings and changelog views in Chromium and fails on any axe-core WCAG 2.1 A/AA violation
  (`scripts/a11y-check.mjs`). CI runs it before deploying.
* **Lint**: `ruff check` (Python, `ruff.toml`; install with `pip install -r requirements-dev.txt`)
  and `npm run lint` (ESLint, `eslint.config.mjs`). Both look for bugs (undefined or unused
  names, unreachable code), not style.
* **Pipeline snapshot**: `tests/test_pipeline_snapshot.py` builds a small fixture cut from the
  real sources (`tests/fixtures/pipeline/`, made by its `make_fixture.py`) end to end with a fixed
  `BUILD_DATE`, and compares the stats with `tests/snapshots/pipeline.json`. A change that moves
  any computed number fails it; when that is intended, run
  `UPDATE_SNAPSHOTS=1 python -m unittest tests.test_pipeline_snapshot` and commit the snapshot,
  so reviewers see exactly which stats change. `H2H_WORK_DIR` points `build_h2h.py` at another
  folder's `.cache/` and `public/`.
* **Built-data invariants**: `tests/test_h2h_integrity.py` reads the whole build and checks that
  every summary matches its games, both sides of each pair agree, links point at real players and
  tournaments, standings and playoff series add up, and the leaderboard, rivalries and
  tournament list agree with the files they summarize.
* **Drift check**: `python scripts/data_drift.py` compares the build with the live site's data
  and fails when games, players, tournaments, a source or sampled past games are lost. Its report
  goes to the run summary. Label a PR `data-drift-ok` (or put `[data-drift-ok]` in the commit
  message on `main`) when a drop is intended.
* **Smoke check**: after the data build, `npm run smoke` loads every page on desktop and phone,
  checks each shows the names and counts the data says it should, with no script errors, console
  errors or failed requests, and runs the search-and-compare flow (`scripts/smoke-check.mjs`).
* **Interaction check**: after the data build, `npm run interactions` repeats the clicks and key
  presses that once did the wrong thing (`scripts/interaction-check.mjs`). When you fix a bug that
  takes a click to see, add a check there; names, wording and search bugs go in
  `tests-js/regressions.test.mjs`. Make sure the new check fails without the fix.
* **CI Pipeline Execution**:
  On every pull request and push to `main`, the `build` workflow first runs the `Lint and tests`
  job (documentation checks, actionlint, ruff, ESLint, JS syntax, the KaTeX freshness check,
  Node tests, and Python tests that need no built data, including the pipeline snapshot),
  so code problems show up in
  about a minute. The data build waits for it, then runs `test_h2h_*.py` against the built data
  (`Validate H2H data`), the drift check, the smoke check, the interaction check and the
  accessibility check before deploying (the daily cron run skips them when the sources match the
  live site's `meta.json`).
  Python test files named `test_h*.py` read the built data; every other name must run without it.

## Security & Compliance

* **Secrets Handling**: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and
  `CLOUDFLARE_PROJECT_NAME` are stored as encrypted GitHub Repository Secrets and never checked
  into source control.
* **Dependency Scanning**:
  > TODO: Automated dependency vulnerability scanning (e.g. Dependabot) is not explicitly configured.
* **License Notes**:
  > TODO: A LICENSE file is not present in this repository.

## Agent Guardrails

* **Boundaries for Automated Agents**:
  * Agents should not modify raw source data cache files directly under `.cache/`.
  * Static JSON files under `public/data/` must never be edited manually; they are generated
    dynamically by `scripts/build_h2h.py`.
  * Large visual design system components or color variables must conform strictly to the tokens
    defined in `DESIGN.md`.
* **Token & Context Efficiency Rules**:
  * **DO NOT** perform directory listings, recursive searches, or wide greps over the
    `public/data/h2h/` directory, as it contains thousands of generated player files which will
    quickly exhaust the LLM's context window.
  * To understand the structure of the head-to-head datasets, inspect a single sample player file
    (e.g., `public/data/h2h/1000.json`) rather than reading multiple files.
  * Avoid reading raw `.cache/` data files directly. If you need to inspect or verify caching
    formats, load only a small preview (e.g., the first 5 rows of a Parquet or CSV file) using a
    custom script, rather than reading the entire file.
  * Always use the existing test suites (`python -m unittest discover -s tests -v`, and
    `node --test tests-js/*.test.mjs` for the frontend and Pages Functions) to verify data builds
    and sanity instead of checking files manually.
* **Required Reviews**:
  > TODO: Pull Request review requirements are not explicitly configured.
* **Rate Limits**:
  > TODO: API rate limit policies for the backend or scraper download calls are not defined.

## Extensibility Hooks

* **Environment Variables**:
  * `MIN_MATCHES`: Sets the minimum matching games threshold for a player to be included in the
    build (default: 50).
  * `MATCHES_PARQUET_URL`: Overrides the source URL for scraped matches Parquet.
  * `PLAYERS_CSV_URL`: Overrides the source URL for player CSV.
  * `TOURNAMENTS_CSV_URL`: Overrides the source URL for tournament metadata.
  * `TOURNAMENT_METADATA_CSV_URL`: Overrides the source URL for tournament level classification.
  * `RANKING_TXT_URL`: Overrides the source URL for the ITHF world ranking text file.
* **Feature Flags**:
  * > TODO: Frontend feature flags are not defined in the application.

## Further Reading

* [DESIGN.md](DESIGN.md) - High-level layout rules, color definitions, and UI design principles.
* [PRODUCT.md](PRODUCT.md) - User persona descriptions, success criteria, and product requirements.
* [README.md](README.md) - Local setup, environment variable configs, and deployment guidance.
