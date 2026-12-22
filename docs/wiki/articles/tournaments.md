---
tags: [tournaments, data, ratings]
---

# Tournament pages, brackets and redirects

For `/tournament?id=12345`, [tournamentDataPath](../../../public/js/date-range.js) gives
`data/t/345.json`. Read the entry keyed `"12345"`. Python's `tournament_bucket` and the
JS BigInt remainder must agree. The [HTML](../../../public/tournament.html),
[renderer](../../../public/js/tournament-page.js) and [head function](../../../functions/tournament.js)
all depend on this contract.

## How the winner is selected

1. [tournaments.py](../../../scripts/tournaments.py) builds pages from clean results before the
   player cutoff. `classify_stage` respects explicit types, then considers team and playoff
   terms. Keep it aligned with [normalizeStageType](../../../public/js/utils.js).
2. `build_standings` groups connected players, awards two points for a win and one for a
   draw, then breaks ties by goal difference, goals scored and ID.
3. `build_brackets` assembles playoff series. After `promote_main_bracket`, the first
   non-secondary bracket supplies the podium. Without one, a single group in the last
   round-robin stage can supply it. Browser [H2H series](filters.md) are computed separately.
4. `mark_partial_pages` clears winners on fragments. [ITHF resolution](ithf.md) can then
   promote a different bracket or settle a main page from the official final table.

Upsets use `compute_pre_game_ratings`, a separate Elo history. Both players need at least
30 prior games and the winner must have trailed by at least 100 points. Up to five are shown.

## Team events

For `team_event`, look for `team_champion` and `team_runner_up` in the team table.
Individual podium fields stay empty and ITHF player corrections skip these pages.
`load_source_team_results` reads [optional team inputs](ingestion.md). Sportscorpion
team scores can include matches without individual games. A unique official first place
takes precedence over the reconstructed result. Without those files the page uses games
where teams are known, leaving the champion blank if it cannot establish a team winner.

## A tournament disappeared

After [deduplication](reconciliation.md), a page that gave more games to a surviving page
than it retained can carry `part_of`. It stays readable. If no games remain, `moved_pages`
can emit an `id` and `moved_to` stub. The browser follows it and the Function returns 301.
A 404 or a missing entry reads "Tournament not found". Any other failed response says the page
could not be loaded, since the tournament may well exist.
[Browse](browse.md) omits fragments and team events. A missing browse row alone is
insufficient evidence of data loss.

Test [standings and redirects](../../../tests/test_tournament_pages.py) and
[head and redirect behavior](../../../tests-js/tournament-function.test.mjs).

[Wiki](../index.md) · [#tournaments](../tags.md#tournaments) · [#data](../tags.md#data) · [#ratings](../tags.md#ratings)
