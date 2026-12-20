---
tags: [ratings, data, frontend]
---

# Giant killers and Most Unexpected Rivalries

A player can trail on wins and still beat expectations. In 40 games, 18 points against an
expectation of 8.75 means **+9.25**. A win counts as one point and a draw as half a point.
That player was the underdog overall because the ratings expected less than 20 points.
If the gap also passes the checks below, the matchup calls them a **giant killer**.

## Follow the number

1. [The rating pass](../../../scripts/ratings.py) adds the win chance and half the draw chance
   **before each game**, without the matchup adjustment. It records games, actual points,
   expected points and summed variance. [Linked profiles](identity.md) share these totals.
   See [ratings](ratings.md) for how the forecast for the next game differs.
2. [build_unexpected_rivalries](../../../scripts/build_h2h.py) keeps pairs with 10 or more
   games, positive variance, a gap of at least 3 percentage points and at least 1.645
   standard deviations. Compare the absolute surplus in hundredths with three times
   the game count. This keeps the boundary consistent with [rivalryEdge](../../../public/js/insights.js).
3. [The compact table](payloads.md) lists the player above expectation first. A favorite can
   qualify for the table. Only an underdog qualifies for the badge. Each pair appears once.
   Total extra points decide rank, then more games, then IDs. Long rivalries have more
   opportunities to accumulate a lead. Some gaps across many comparisons will occur by chance.
4. [The leaderboard](../../../public/leaderboard.html) at `?view=rivalries` loads
   `data/unexpected.json` separately. [rivalries.js](../../../public/js/rivalries.js) keeps
   global ranks when filtering by names (`q`), minimum games (`min`) or underdogs (`giants=1`).
   The link includes grouped IDs where applicable. See [browse controls](browse.md).
5. [rivalryFor](../../../public/js/summary.js) reads one cached copy of `vs_rating` and
   reverses points and expectation if necessary. Never sum duplicate alias entries.
   [Matchup cards](results.md) always use all years, even with a year or stage filter.
   Ranked cards prefill the leaderboard search with both display names, taken from each
   group's lowest eligible ID. Smaller samples show the comparison without earning a badge.

Check [build examples](../../../tests/test_rivalries.py), [swaps and filters](../../../tests-js/rivalries.test.mjs),
[full-data consistency](../../../tests/test_h2h_integrity.py) and the
[leaderboard-to-matchup flow](../../../scripts/smoke-check.mjs). Keep the
[public method](../../../public/ratings.html#unexpected) and [guide](../../../public/guide.html)
in sync when changing eligibility.

[Wiki](../index.md) · [#ratings](../tags.md#ratings) · [#data](../tags.md#data) · [#frontend](../tags.md#frontend)
