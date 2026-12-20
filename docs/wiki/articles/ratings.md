---
tags: [ratings, data, frontend]
---

# Ratings, forecasts and expected results

Three numbers answer different questions. ITHF world rank comes from the ranking file
via [load_rankings](../../../scripts/build_h2h.py). [Tournament upsets](tournaments.md) use pre-game
Elo. The career chart and [leaderboard](browse.md) use the site's goal-adjusted Glicko-2.

## Reconstruct a rating

[compute_ratings_and_forecasts](../../../scripts/ratings.py) processes clean games in playing order,
including [opponents below the cutoff](counts.md). Alias IDs share one rating. Initial rating
is 1500 with rating deviation (RD) 350. Time away increases uncertainty. Goal margin enters
a logistic score, so a one-goal win and a large win affect the update differently.

`playing_order_columns` prefers `round_value` to retain fractional playoff rounds.
Both players update after each game. `_payload` saves the final point of each consecutive
event (day fallback) as `[date, rating, rd, tournament name]`. A peak needs RD at most 120.
The history can therefore show a high provisional rating above the reported peak.

## Explain the prediction

- Pre-game win plus half the draw probability gives expected points. Actual points are
  1, ½ or 0. `nations` aggregates by opponent nation. `vs_rating` holds games, points,
  expectation and variance for the pair. [insights.js](../../../public/js/insights.js) interprets gaps.
  [Giant killers](unexpected.md) use this historical comparison. Actual scores are
  restored to exact half-points so a winless, drawless record serializes as positive zero.
- The build combines current ratings and uncertainty with the pair's historical surprise,
  shrunk by `H2H_PRIOR_GAMES`. It stores `[win, draw, loss]` from the file owner's side.
  [forecastFor](../../../public/js/summary.js) can read either orientation. Year filters change the
  record while the prediction still uses all years.
- [viewForecast](../../../public/js/forecast.js) redistributes draws for decisive playoff games,
  then uses independent games for a series. One selected best-of length sets the format.
  Mixed lengths use a labeled best-of-seven example. [Sharing](sharing.md) uses the same result.

Check [Python ratings](../../../tests/test_ratings.py), [format probabilities](../../../tests-js/forecast.test.mjs)
and [the public explanation](../../../public/ratings.html). For formula changes follow
[math rendering](interface.md) and review [snapshot changes](verification.md).

[Wiki](../index.md) · [#ratings](../tags.md#ratings) · [#data](../tags.md#data) · [#frontend](../tags.md#frontend)
