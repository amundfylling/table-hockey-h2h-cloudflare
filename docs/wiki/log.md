# Wiki history

[Task index](index.md) · [Maintenance guide](AGENTS.md)

## [2026-12-20] ingest | Initial repository map

Read the project guidance, build, application, Functions, workflow and tests at
`5b5cbdf` on the Wrapped branch. Mapped source files to [articles](index.md) and
documented where [game populations](articles/counts.md) and [previews](articles/routing.md)
differ. The docs describe this checkout, including [Wrapped](articles/wrapped.md).
Deployment of a particular branch is a separate question.

## [2026-12-20] ingest | Documentation maintenance

Linked the wiki from the root instructions and README. Added the documentation check to
the fast CI job. [Source links](sources.md) identify affected articles and the
[coverage rules](coverage.toml) extend review to project and public documentation.

## [2026-12-20] lint | Initial links and review workflow

Checked 20 articles, 12 shared tags and 143 cited files. Connected an orphaned overview
and added missing source references. Exercised the documentation gate in a temporary Git
repository, including edits to shared code, an old review, a new file and broken navigation.
The workflow and Python checker passed lint. The JavaScript suite passed.

The existing local build lacked the leaderboard and disagreed with cached game counts.
The fixture's H2H hash also differed from the snapshot on an untouched export of
`5b5cbdf` with the same Python environment. Documented the [diagnostic steps](articles/verification.md).
Left the fixture, expected stats and generated dataset intact.

## [2026-12-20] ingest | Shared coding agent instructions

Connected Claude Code and Gemini CLI to the root project instructions, added a Copilot
entry point and included uncommitted handoffs in the documentation rule. Added a
[regression test](test_check.py) for the instruction files. CI still checks the diff
when a tool skips repository instructions.

## [2026-12-20] query | Career start dates

Traced the player heading to the eligible match list. Added an explanation of how
[the profile date and rating history](articles/counts.md) can differ.

## [2026-12-20] ingest | Giant killers and Most Unexpected Rivalries

Traced the [leaderboard and matchup](articles/unexpected.md) to the same pre-game pair totals.
Added a worked example, eligibility boundaries, profile grouping, filter scope and checks.
The fixture now covers the new table. Reconstructing actual scores in half-points removes
a platform-sensitive negative zero from the player files. The readable player stats are unchanged.

## [2026-12-22] ingest | Round of reproducible bug fixes

Clicked through every page and control on desktop and phone against a full local build, then fixed
what did something other than it said. Clicks are covered by the
[interaction check](../../scripts/interaction-check.mjs), names, wording and search by the
[regression tests](../../tests-js/regressions.test.mjs). Each of them failed on `6541fa4`.

The most serious one had no visible cause in the code. The live site sends scripts with
`max-age=14400` despite `_headers`. Loading `/wrapped` from `be36040` and then a matchup from
`6541fa4` with that cache reproduced a page that never starts. Scripts are now
[versioned at deploy](articles/deployment.md), and hand-written `?v=` values are gone.

- Reviewed `DESIGN.md`, `PRODUCT.md` — No tokens, layout or priorities change; the fixes restore the keyboard access and clear player identity they already ask for.
- Reviewed `docs/wiki/AGENTS.md` — The documentation check and its CI job are unchanged; the workflow only gained deploy steps.
- Reviewed `docs/wiki/articles/counts.md`, `docs/wiki/articles/ratings.md`, `docs/wiki/articles/unexpected.md` — No count, rating or ranking rule changes, only how counts and names are worded.
- Reviewed `docs/wiki/articles/identity.md` — Alias groups behave the same; only the import address in its cited test changed.
- Reviewed `docs/wiki/articles/ingestion.md`, `docs/wiki/articles/overview.md`, `docs/wiki/articles/loading.md` — Sources, build inputs, file loading and the path of a game are the same.
- Reviewed `public/guide.html` — The pictured players have different surnames and settled ratings, so screenshots, captions and markers still match.
- Reviewed `public/llms.txt` — Addresses, parameters and page content it describes are unchanged.
