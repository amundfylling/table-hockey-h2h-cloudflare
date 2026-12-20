---
tags: [frontend, identity, data]
---

# Loading a career or matchup

Loading a [selection](selection.md) starts in `handleCompare` in
[main.js](../../../public/js/main.js). The fetch and normalization rules live in
[data.js](../../../public/js/data.js). Use the [file contract](payloads.md) to distinguish
an absent opponent from malformed data.

| Operation | Data read | Result |
|---|---|---|
| `loadPlayerIndex` | Players and aliases in parallel | Search records, ID and alias maps |
| `loadPlayerStats` | Each selected A file | All non-self opponents with opponent IDs and names |
| `loadMatchup` | A's file first, B's as fallback for single IDs | Scores oriented to A even on fallback |
| `buildGroupMatches` | A group files, opponent entries in B group | Merged games |
| `fetchOpponentCounts` | Opponent summaries or array lengths | Choices and game counts |

`normalizeMatchBase` extracts event, stage, timestamp and provenance.
`normalizePlayerMatch` produces `goals_a`, `goals_b` and `result` (A, B or D).
`buildMatchKey` prefers a source match ID scoped to source, event and stage. The fallback
combines date, tournament, stage, sequence, round, playoff game, goals and overtime.
`buildScopedMatchKey` adds opponent ID for careers. A collision here affects merged views
even when [build-time deduplication](reconciliation.md) is correct.

## Stale results or a disappearing chart

`fetchJson` returns null on 404, throws on other failed responses and distinguishes a timeout
from a caller abort. `fetchPlayerPayload` shares live requests by ID. The first request's
signal can cancel a shared fetch. Check cancellation and retry in `loadOpponentsForPlayer`
and the comparison token before updating [state](../../../public/js/state.js).

Player files, careers and pairs have separate cache limits (12, 6 and 20). `ensurePlayerFiles`
rehydrates backing files on cache hits because [ratings](ratings.md) and forecasts are read
from those files. See [cache tests](../../../tests-js/data-cache.test.mjs) and
[cancellation tests](../../../tests-js/frontend-logic.test.mjs).

[Wiki](../index.md) · [#frontend](../tags.md#frontend) · [#identity](../tags.md#identity) · [#data](../tags.md#data)
