---
tags: [frontend, tournaments, ratings]
---

# Home records, leaderboard and tournament list

## Home

[home.js](../../../public/js/home.js) renders the featured rivalry, ranked players and record cards.
[build_records and build_rivalries](../../../scripts/build_h2h.py) have different inputs.
Records start with the full clean set, filter names without letters and skip undated games
for order-dependent records. Rivalries come from eligible player files. `most_played` lists
each pair once, lower ID first. Its leading pair carries a result string for the mini chart.
`top_ranked` puts the better world-ranked player first. See [counts](counts.md).

## Browse tables

[rowsFromTable](../../../public/js/browse.js) zips `fields` with each positional row. A new column
must keep writer and row order in sync. These pages keep their own URL filters. Read all of
them before the data loads, or a quick search rewrites the address without the rest.
`showMore` keeps keyboard focus in the list when the last page is shown.

- [Leaderboard](../../../public/leaderboard.html) reads `leaderboard.json`. `build_leaderboard`
  lists rated profiles once per [alias group](identity.md). Change uses the last rating
  at or before the 90-day cutoff, or null. In [visiblePlayers](../../../public/js/leaderboard-page.js)
  activity (365 days from the build's `as_of`) and minimum games precede `withWorldRankGap`.
  The gap is world rank minus rating place among world-ranked players. Nation then affects
  displayed rank. Name search preserves that place. See [ratings](ratings.md).
- [Most Unexpected Rivalries](unexpected.md) uses the same page with `?view=rivalries`.
  It reads `unexpected.json` and keeps the all-time rank under every filter.
- [Tournaments](../../../public/tournaments.html) reads `tournament-list.json`.
  [build_tournament_list](../../../scripts/tournaments.py) omits fragments and hidden team IDs.
  Finalist IDs resolve through `players` to a name and link flag.
  [visibleTournaments](../../../public/js/tournaments-page.js) filters by query, year, country and
  level. [Tournament details](tournaments.md) load only on the individual page.

Verify [records](../../../tests/test_records.py), [rivalries](../../../tests/test_rivalries.py),
[table encoding](../../../tests/test_browse_pages.py) and [view logic](../../../tests-js/browse-pages.test.mjs).

[Wiki](../index.md) · [#frontend](../tags.md#frontend) · [#tournaments](../tags.md#tournaments) · [#ratings](../tags.md#ratings)
