---
tags: [frontend, playoffs, design]
---

# Scoreboard, charts, story and table

Start with [updateView](../../../public/js/main.js). After [filters](filters.md), it renders the
intro and handles empty results before making room for the story rail and measuring charts.
Check which list a statistic uses before changing arithmetic.

| Symptom | Inspect | What to preserve |
|---|---|---|
| Hero record or scope | [summary.js](../../../public/js/summary.js) | `computeSummary` for games, `computeSeriesSummary` for series |
| [Giant killer](unexpected.md) | `createRivalry` in the summary | All-year points from either player file, independent of filters |
| Last ten or streak | [form.js](../../../public/js/form.js) | `getChronologicalItems` orders results independently of table sort |
| Lead, comeback, season or nation finding | [insights.js](../../../public/js/insights.js) | Reuse pure helpers across charts, story and cards |
| Chart labels, resize or pointer behavior | [charts.js](../../../public/js/charts.js) | `renderCharts` and `bindChartTooltip` plus [design rules](interface.md) |
| Section order or scroll tracking | [story.js](../../../public/js/story.js) | Match `SECTIONS` to `data-story` in [index.html](../../../public/index.html) |
| Wording beside a section | [story-lines.js](../../../public/js/story-lines.js) | Separate `matchupStory` and `playerStory`. A rating without a `peak` is not settled, so it is never a career high |
| Which player a sentence means | [names.js](../../../public/js/names.js) | `shortNames` switches to first names when both share a surname |
| Best and toughest opponent | `opponentExtremes` in insights | `extremesFrom` sets the same minimum for page and story: 40 games or 8 series |
| Event breakdown within one pair | [tournaments.js](../../../public/js/tournaments.js) | Separate from the [standalone event](tournaments.md) |
| Career opponent rows | [opponents.js](../../../public/js/opponents.js) | Own sort and minimum-games control. Links go through `requestView` |

## Inspecting a game

[table.js](../../../public/js/table.js) chooses one of four [column sets](../../../public/js/constants.js)
by career versus matchup and games versus series. Keep desktop headers and phone sorting
aligned. `createGameDetailPanel` sends the unfiltered pair history to
[buildGameContext](../../../public/js/game-context.js), narrowing a career to that opponent first.
The previous meeting can therefore fall outside the selected years.

See [game context tests](../../../tests-js/game-context.test.mjs), [insights](../../../tests-js/insights.test.mjs),
[story](../../../tests-js/story.test.mjs) and [scoreline contrast](../../../tests-js/scoreline-contrast.test.mjs).

[Wiki](../index.md) · [#frontend](../tags.md#frontend) · [#playoffs](../tags.md#playoffs) · [#design](../tags.md#design)
