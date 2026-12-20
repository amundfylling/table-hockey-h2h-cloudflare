---
tags: [data, identity, ratings, tournaments]
---

# Why two pages can show different totals

Suppose A has 60 clean games, including 12 against B. B has only 12 games in total.
If all A's other opponents qualify, A meets the default 50-game threshold but has 48
games in H2H files. A's rating can still include all 60. B can appear in a tournament
without having a player page. This example assumes distinct people and no aliases.

| Question | Population | First place to check |
|---|---|---|
| Does A qualify? | Counts across both player columns before opponent filtering, minus placeholder accounts | `eligible_ids` in [main](../../../scripts/build_h2h.py) |
| Does A vs B appear? | Both IDs qualify, then the browser applies selection and filters | [Player files](payloads.md) and [filters](filters.md) |
| Why is the career rating longer? | Clean results including below-threshold opponents, with alias histories combined | [Ratings](ratings.md) |
| Why is a name in the bracket unlinked? | Tournament entrants come from the full results, links use eligible IDs | [Tournaments](tournaments.md) |
| Why is a home record missing from rivalries? | Records start before eligibility and have their own rules. Rivalries use eligible pairs | [Discovery](browse.md) |
| Why is the last-ten count short? | `finish_group` counts all games in totals but only dated games in `last_10` | [Player files](payloads.md) |

## What does “Playing since” mean?

[createPlayerHero](../../../public/js/summary.js) takes the earliest game in
`state.baseMatches`, before view filters but after opponent eligibility. In the example
above, if A played B first, A's [rating history](ratings.md) can start earlier than the
profile date. The label is evidence of the first listed meeting, not a verified debut.

## Trace a disputed result

First reproduce it with individual IDs, overall stage and no filters. Check the date, event,
source link and player orientation. If it vanishes only when grouped, inspect
[alias merging and match keys](loading.md). If it never appears, check [validation](ingestion.md),
[overlap and walkovers](reconciliation.md), then eligibility. Compare the same build date.

Use [source counts](../../../tests/test_h2h_counts.py) and [cross-file invariants](../../../tests/test_h2h_integrity.py)
for the full build. Never enumerate the player directory to reconstruct a total.

[Wiki](../index.md) · [#data](../tags.md#data) · [#identity](../tags.md#identity) · [#ratings](../tags.md#ratings) · [#tournaments](../tags.md#tournaments)
