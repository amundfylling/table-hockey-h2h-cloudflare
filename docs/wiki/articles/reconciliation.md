---
tags: [build, data, tournaments]
---

# Duplicate games and stage corrections

A repeated score can represent two real games. Preserve multiplicity when fixing duplicates.
The order of operations in [build_h2h.py](../../../scripts/build_h2h.py) matters.

1. `deduplicate_overlapping_source_matches` compares feeds in `DATA_SOURCES` order.
   `match_source_pair` uses tournament evidence, player IDs and normalized names with
   scores attached to the right person. `infer_tournament_crosswalk` helps connect events
   with different IDs. A kept row can replace at most one other row.
2. The later source normally wins. If a feed covers a full event and the other only its
   playoffs, moving shared games can split the event. The `keeps_primary` decision can
   leave them with the fuller event. `merged_into` records where the most games went
   for [partial and moved pages](tournaments.md).
3. `backfill_tournament_levels` and `carry_over_dropped_row_facts` preserve missing levels,
   walkover evidence and matching Sportscorpion IDs. Only then does `drop_walkovers` run.
   Otherwise the unmarked copy could count as a played game.
4. `deduplicate_within_source_copies` handles copies across tournaments within a feed.
   Preference goes to an individual event, then a larger event, then the lower ID.
   `find_id_name_conflicts` records possible [identity problems](identity.md).
5. [stage_fixes.py](../../../scripts/stage_fixes.py) removes results carried into later groups,
   marks team stages and applies date, score and level corrections. The carry-over test
   requires at least ten repeat pairs and a 60% share of repeated scores. Check the
   override tables in [tournaments.py](../../../scripts/tournaments.py) before editing heuristics.

## Regression case

If feed A has two identical games and B has one matching game, two games should survive.
Include another event with the same score to catch overly broad matching. Also assert the
kept tournament ID, level and source links. Use [overlap tests](../../../tests/test_bordshockey_source_fields.py)
and [stage tests](../../../tests/test_stage_fixes.py), then check [counts](counts.md) and
[drift](deployment.md).

[Wiki](../index.md) · [#build](../tags.md#build) · [#data](../tags.md#data) · [#tournaments](../tags.md#tournaments)
