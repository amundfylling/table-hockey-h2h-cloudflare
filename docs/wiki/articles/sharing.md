---
tags: [frontend, links, design]
---

# Share cards, links and previews

There are three separate outputs. Reproduce the issue in the right one first.

| Output | Entry point | What controls it |
|---|---|---|
| Copy link | `handleCopyLink` in [main.js](../../../public/js/main.js) | [Selected IDs and filter URL](selection.md) |
| Share image | `handleShareImage` in [share.js](../../../public/js/share.js) | Current view, card theme, fonts and loaded data |
| Social preview of a URL | [Pages Functions](routing.md) | Compact summaries, canonical address and static cover |

[Wrapped posters](wrapped.md) use a separate renderer and share flow.

## Wrong number or wrong drawing?

`collectShareData` collects scope, results, recent form and findings from the active view.
It uses [summary.js](../../../public/js/summary.js) for the same [forecast](ratings.md) as the page.
Names come from the same [shortNames](../../../public/js/names.js) as the page.
Check `scopeFromState` when adding a [filter](filters.md). Inspect the data before
adjusting [drawShareCard](../../../public/js/share-card.js), which paints the 1080 × 1350 canvas.
Check long names, Cyrillic glyphs, both themes and the single-player layout.

## Stale preview or missing action

The dialog opens before metadata and ratings finish. `generate` tracks a session token
and guards late responses. Closing invalidates the token, clears the image and revokes
the object URL. Check rapid close, new selection, reopen and theme switches during rendering.
A capability check can hide native sharing or clipboard actions. Test download separately.
The [historical plan](../../../plans/003-share-dialog-never-shows-previous-card.md) suggests a
reproduction sequence. Verify the current code before inferring an open bug from its status.

Run [share tests](../../../tests-js/share.test.mjs) and [frontend logic](../../../tests-js/frontend-logic.test.mjs).

[Wiki](../index.md) · [#frontend](../tags.md#frontend) · [#links](../tags.md#links) · [#design](../tags.md#design)
