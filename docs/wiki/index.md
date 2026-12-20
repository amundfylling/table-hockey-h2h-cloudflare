# Table Hockey H2H wiki

Start with the question closest to yours. Read one article, then follow its source and test
links. If you have a filename, use the [source index](sources.md). For related articles,
browse [tags](tags.md). Each article also has clickable tags and YAML metadata.

## Understand a number

| I need to know… | Start here |
|---|---|
| How does the site work end to end? | [Architecture](articles/overview.md) traces one game from import to browser and crawler. |
| Why do the player, rating and tournament totals differ? | [Counting rules](articles/counts.md) works through a 60-game example. |
| Who beats the odds against a particular opponent? | [Giant killers](articles/unexpected.md) traces extra points from pre-game ratings to the leaderboard. |
| Where do rankings, peaks and predictions come from? | [Ratings](articles/ratings.md) separates Glicko-2, world rank, Elo and playoff odds. |
| Why is the winner different from the bracket? | [ITHF links](articles/ithf.md) explains calendar matching and official results. |

## Fix data or change a contract

- [Sources and validation](articles/ingestion.md) maps each input to its settings and checks.
- [Duplicate games](articles/reconciliation.md) explains precedence, walkovers and corrections.
- [Player identity](articles/identity.md) covers ID ranges, names, aliases and ranking joins.
- [Generated files](articles/payloads.md) maps JSON writers to consumers and score orientation.
- [Tournaments](articles/tournaments.md) covers buckets, brackets, standings and moved pages.

## Change a view

- [Search and history](articles/selection.md) follows selection, grouped URLs and browser Back.
- [Loading](articles/loading.md) covers fetches, cancellations, cache lifetimes and match keys.
- [Filters and series](articles/filters.md) explains grouping order and how to add a filter.
- [Results](articles/results.md) maps a visible panel or table issue to its renderer.
- [Home and browse](articles/browse.md) explains records, rivalries, ranks and tournament lists.
- [Sharing](articles/sharing.md) distinguishes copied links, generated images and social previews.
- [2026 Wrapped](articles/wrapped.md) connects season calculations, chapters and poster links.
- [Interface and public docs](articles/interface.md) covers design, accessibility, guide and math.

## Verify or ship

- [Routes and search](articles/routing.md) covers Cloudflare Functions, caching and sitemaps.
- [Local verification](articles/verification.md) separates fixture, full-data and browser checks.
- [Deployment](articles/deployment.md) explains scheduled skips, CI, drift and publication.

## Keep the wiki current

[Maintenance guide](AGENTS.md) · [Change log](log.md) · [Project instructions](../../AGENTS.md)

From the repository root run `python3 docs/wiki/check.py --base HEAD` to see which
documents a working-tree change affects. Use the base commit for the whole branch when
reviewing several commits. Search the small article set with
`rg -n 'forecast|vs_rating' docs/wiki/articles`. Leave generated player files out of searches.
