---
tags: [identity, data, frontend]
---

# Player IDs, names and aliases

A profile ID identifies a record. One person may have several records. A ranking ID is a
separate key. Use IDs in joins and URLs, even when the displayed names match.

## At build time

- [load_players](../../../scripts/build_h2h.py) keeps the last duplicate profile ID and joins
  `RankingID` to `ID_Player`. `filter_players` can supply profiles from match data.
  `tidy_players` handles display names and ranking enrichment. `ithf_id_from_player_id`
  subtracts 9,000,000 for IDs in the half-open range [9,000,000, 20,000,000).
  [Legacy redirects](routing.md) have a narrower input range.
- `build_unique_player_name_index` excludes ambiguous normalized names. Accent and word
  order normalization can resolve a missing supplemental ID. A spelling resemblance
  alone is insufficient evidence for an alias.
- [aliases.json](../../../public/aliases.json) is a committed input. `read_alias_group_records`
  requires an object containing `groups` with at least two positive integer IDs per group,
  unique within and across groups. A missing file yields no groups in Python. Malformed
  groups stop the build. The browser requires an alias index.
- [Ratings](ratings.md) share a history across alias IDs. [The leaderboard](browse.md)
  lists the first group member with a page and the group's best world rank. H2H files
  remain keyed by individual ID.

## In the browser

[loadPlayerIndex](../../../public/js/data.js) keeps eligible IDs in the alias map.
[getEffectiveAliasGroup](../../../public/js/players.js) honors an explicit singleton or group,
falling back to curated aliases when no explicit IDs are supplied.
`selectionsShareIdentity` expands both sets to block comparisons against oneself.
Check [selection and grouped URLs](selection.md) and [grouped loads](loading.md)
before changing the meaning of an individual profile.

Exercise [alias validation](../../../tests/test_aliases.py), [identity](../../../tests/test_player_identity.py),
[nation selection](../../../tests/test_player_nation.py) and [browser selections](../../../tests-js/frontend-logic.test.mjs).

[Wiki](../index.md) · [#identity](../tags.md#identity) · [#data](../tags.md#data) · [#frontend](../tags.md#frontend)
