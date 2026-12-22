---
tags: [frontend, links, design]
---

# 2026 Wrapped stories and posters

The [player hero](../../../public/js/summary.js) links to `/wrapped?p1=…` with optional `p1g`.
[wrapped.html](../../../public/wrapped.html) and [wrapped.css](../../../public/wrapped.css) define the
campaign. [wrapped-page.js](../../../public/js/wrapped-page.js) reuses the [career loader](loading.md)
and handles search, missing results, poster selection and image export. There is no annual
JSON feed.

## One season, two presentations

- [wrappedSeason](../../../public/js/wrapped.js) filters normalized games to the string `"2026"`,
  orders them chronologically and combines rival aliases. It returns null for no games.
  The peak card shows a win streak of at least two or the busiest day. An existing
  `poster=day` link preserves that choice even if later results create a streak.
- [wrapped-story.js](../../../public/js/wrapped-story.js) builds five chapters and controls playback,
  pause, keyboard navigation, visibility and reduced motion. [drawScene](../../../public/js/wrapped-motion.js)
  paints the animation. Chapter order differs from poster order. Match them by ID.
- [drawPoster](../../../public/js/wrapped-art.js) renders post or story images. `setupPosters`
  prepares a PNG before sharing, discards late generation callbacks and updates `poster`
  and `format=story` in the URL. The season poster splits the name with
  [splitName](../../../public/js/names.js), so "Matoušek ml." stays together. This is separate from [regular share cards](sharing.md).

[functions/wrapped.js](../../../functions/wrapped.js) keeps validated poster parameters in the
social URL while the canonical URL identifies the player. Crawlers see the campaign cover.
If adding a card or changing seasons, check the year in data, copy, filenames, hero link,
Function allowlist, cover, [route exclusions](routing.md) and browser checks together.

Run [Wrapped tests](../../../tests-js/wrapped.test.mjs) and [browser checks](verification.md).

[Wiki](../index.md) · [#frontend](../tags.md#frontend) · [#links](../tags.md#links) · [#design](../tags.md#design)
