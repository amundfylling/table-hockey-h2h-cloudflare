---
tags: [frontend, playoffs, links]
---

# Filters and playoff series

A playoff series is assembled **before** the user's filters run. A one-goal filter can
therefore retain an entire series even when only one of its games was close.

[updateView](../../../public/js/main.js) moves through three arrays in [state.js](../../../public/js/state.js).

1. `baseMatches` holds the [loaded](loading.md) selection. `applyStageTab` narrows this
   by stage type. Entering playoffs normally selects series.
2. `stageMatches` holds the output of `getActiveItems`. Playoff series mode runs
   `buildPlayoffSeries`. Playoff games mode annotates games with `series_best_of`.
3. `filteredMatches` contains sorted `applyFilters` results. Pagination limits the table.
   [Other panels](results.md) still receive the full filtered set.

[series.js](../../../public/js/series.js) prefers tournament ID, then source tournament identity,
then name key and year. Its group key adds stage identifiers, sequence, label, round and
opponent. `createSeriesFromMatches` compares game wins. The absolute difference on a
series counts wins, so a one-goal check must inspect its games. `best_of` is inferred
from wins and observed length, which can be ambiguous for incomplete series.

If a view opened from an address fails to load, "Try again" restores its settings from there.

## Adding a shareable filter

- Add the control to [index.html](../../../public/index.html) and its reference and default to state.
  In [filters.js](../../../public/js/filters.js), wire events, options, predicate, active count,
  removable chips and reset. Reset the page on changes. Decide how a series qualifies.
- Add the key to [URL_PARAM_KEYS](../../../public/js/constants.js) and update `updateUrl`,
  `parseViewParams` and restoration in [url-state.js](../../../public/js/url-state.js).
  `stage` selects the tab, `stageDetail` the stage label. `levels` and `bestOf` are lists.
- Check [share scope](sharing.md), empty results, Back and Forward, single-player mode and
  best-of selection. Extend [frontend tests](../../../tests-js/frontend-logic.test.mjs).
  [Tournament brackets](tournaments.md) have a separate grouping implementation.

[Wiki](../index.md) · [#frontend](../tags.md#frontend) · [#playoffs](../tags.md#playoffs) · [#links](../tags.md#links)
