---
tags: [frontend, identity, links]
---

# Search, selection and browser history

The finder can hold text without a confirmed player. [typeahead.js](../../../public/js/typeahead.js)
builds player and opponent suggestions. [players.js](../../../public/js/players.js) keeps selected
IDs separate from the visible label. Treat a typed opponent and a chosen opponent differently.

## Trace a selection

1. [main.js](../../../public/js/main.js) initializes the finder, restores the URL and wires
   `onPlayerASelected`, `viewPlayerA` and `handleCompare`. The first choice can lead to
   a career or a second choice. [Opponent loading](loading.md) constrains the second box.
2. `handleCompare` validates the two sides, rejects overlapping [identities](identity.md),
   records the requested view and starts loading. `resetCurrentResults` invalidates older
   work. [state.js](../../../public/js/state.js) holds shared selection, caches and DOM references.
3. [recent.js](../../../public/js/recent.js) restores recent pairs. [switcher.js](../../../public/js/switcher.js)
   changes a side from the hero. [requestView](../../../public/js/dom.js) dispatches `h2h:open` so
   components can ask `openView` to navigate without importing the entry point.
   [nav.js](../../../public/js/nav.js) handles home anchors and finder visibility. Closing the
   finder returns focus to the search button.

Search compares text through [normalizeText](../../../public/js/utils.js). It drops accents and
spells out letters that Unicode does not split, so "Oystein" finds Øystein. Choosing a first
player clears the results, the address and the saved selection together.

## URL contract

[updateUrl](../../../public/js/url-state.js) writes `p1` for a career and adds `p2` for a pair.
Passing `null` for the opponent clears it. Omitting it can read the input. Groups use
`p1g` and `p2g` with comma-separated IDs. `getUrlSelection` restricts groups to known
aliases, falls back to the primary ID for invalid members and rejects self-comparisons.

`writeUrl` pushes a new selection when enabled and replaces the current entry for
[filters](filters.md). Startup and `restoreFromHistory` suppress pushes. A jump to an anchor,
such as the skip link's `#main`, also fires `popstate`. `urlLeftView` tells it from a real step
back, so the view stays as it is. `parseViewParams`
restores defaults for omitted fields. [pageTitle](../../../public/js/page-title.js) also serves
[edge metadata](routing.md). Test typing an exact name, selecting it, switching sides,
then Back and Forward with [frontend logic](../../../tests-js/frontend-logic.test.mjs) and the
[interaction check](../../../scripts/interaction-check.mjs).

[Wiki](../index.md) · [#frontend](../tags.md#frontend) · [#identity](../tags.md#identity) · [#links](../tags.md#links)
