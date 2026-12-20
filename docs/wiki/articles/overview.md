---
tags: [architecture, data, frontend]
---

# How a game reaches a page

The unit of storage is a player. The unit of comparison is a pair. A browser can show a
matchup from one player file because every eligible pair appears from both perspectives.

```mermaid
flowchart LR
    S[Public results and rankings] --> B[Python build]
    B --> P[Player files and indexes]
    B --> T[Tournament buckets]
    B --> O[Compact summaries]
    P --> J[Browser modules]
    T --> J
    T --> F[Pages Functions]
    O --> F
    F --> H[HTML with previews]
```

## Follow one game

1. [Ingestion](ingestion.md) maps source columns, checks IDs and orients scores by ID.
   [Reconciliation](reconciliation.md) determines which reported games survive.
2. [The build](../../../scripts/build_h2h.py) splits the clean results into two populations.
   [Ratings](ratings.md) and [tournaments](tournaments.md) can see opponents without pages.
   [Player files](payloads.md) contain only games where both players qualify.
3. [The entry document](../../../public/index.html) loads [main.js](../../../public/js/main.js).
   [Selection](selection.md) chooses one career or two sides. The [loader](loading.md)
   orients the scores to the selected player A. [Filters](filters.md) decide which items
   feed the [scoreboard, charts and table](results.md).
4. A shared address can have two readers. The [browser](selection.md) restores the view.
   [Pages Functions](routing.md) use smaller files to describe it before scripts run.
   Neither path queries a database.

## Where to make a change

A score correction belongs upstream of both populations. A view-specific statistic belongs
after filtering. A new crawler field must reach the compact summary. For a number that differs
across pages, first identify [which games count](counts.md).

[Product goals](../../../PRODUCT.md) prioritize quick comparisons and traceable results on phones.
[Setup and environment settings](../../../README.md) cover local builds.
[Verification](verification.md) separates local checks from deployment checks. The
[workflow](../../../.github/workflows/build.yml) deploys `public/`, leaving this wiki in the repo.

[Wiki](../index.md) · [#architecture](../tags.md#architecture) · [#data](../tags.md#data) · [#frontend](../tags.md#frontend)
