---
tags: [build, tournaments, deployment]
---

# ITHF calendar links and official results

ITHF has two roles. [Player world rankings](identity.md) come from ranking text.
Tournament links connect local event IDs with calendar entries and final tables.

## Which file wins?

[load_ithf_links](../../../scripts/build_h2h.py) reads the configured live `ITHF_LINKS_URL` first,
then overlays the [committed mapping](../../../data/ithf-tournaments.json). A live lookup failure
leaves the committed entries available. The generated `public/data/ithf-tournaments.json`
carries links forward to the next build. Keep corrections in the committed mapping under
the repository's top-level `data/` directory.

[ithf_match.py](../../../scripts/ithf_match.py) supplies `candidates`, `match`, `choose_main_pages`
and `link_entries`. CI enables `ITHF_LINK_NEW=1` to try recent unlinked events within
60 days. `pending_ids` lets a new calendar entry trigger a [scheduled build](deployment.md)
even when result files have identical hashes. A failed incremental lookup can leave older
links in use. Look for a warning in the build log.

## Why the podium changed

[apply_ithf](../../../scripts/tournaments.py) attaches the link. Only a main, non-fragment page can
have its result settled. When the mapped winner differs, it first looks for a non-secondary
bracket that winner won. If found, the bracket moves first. Otherwise the official placings
supply the podium and `result_source` becomes `"ithf"`. Individual game scores are untouched.

Running `python3 scripts/ithf_match.py` after a build rematches the full dataset and writes
the committed mapping. Reserve this for an intentional refresh and review the diff.
Use [matching tests](../../../tests/test_ithf_match.py), [page tests](../../../tests/test_tournament_pages.py)
and [skip tests](../../../tests/test_skip_unchanged.py) for routine work. See [tournaments](tournaments.md).

[Wiki](../index.md) · [#build](../tags.md#build) · [#tournaments](../tags.md#tournaments) · [#deployment](../tags.md#deployment)
