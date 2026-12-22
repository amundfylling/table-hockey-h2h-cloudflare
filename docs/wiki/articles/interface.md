---
tags: [design, frontend, verification]
---

# Design, accessibility and public documentation

Use [PRODUCT.md](../../../PRODUCT.md) for audience and priorities, [DESIGN.md](../../../DESIGN.md)
and [styles.css](../../../public/styles.css) for tokens, and [agent guidance](../../../AGENTS.md) for
project conventions. The [older design export](../../../design-system/table-hockey-h2h/MASTER.md)
describes a different palette. The typography section of DESIGN.md also mentions Manrope
and Fraunces in one legacy rule. Its type definitions, root guidance and CSS agree on
Schibsted Grotesk, Golos Text and Barlow Condensed. For colors, use the CSS token names
and the palette at the top of DESIGN.md where older examples disagree.

## When changing a view

- Keep controls at least 1rem, small orange text on `--accent-dark` and player identity
  clear without color. Check both themes and the 600, 800 and 900px layout changes.
  The [story rail](results.md) changes at 1360px. Bump the stylesheet version in
  [index.html](../../../public/index.html) when shipping shared CSS and check other consumers.
  Scripts get their version [at deploy](deployment.md).
- [theme.js](../../../public/js/theme.js) manages theme and popovers. Every page gets its phone
  menu, with Escape to close it, from [initMenu](../../../public/js/chrome.js). Standalone pages
  call `initChrome` for theme and menu, including
  [404.html](../../../public/404.html) through [not-found-page.js](../../../public/js/not-found-page.js).
  Check keyboard focus, combobox state and touch targets. A control that is redrawn, hidden or
  disabled by its own click drops the focus to the top of the page. Wrap a redraw in `keepFocus`
  from [dom.js](../../../public/js/dom.js) with a `data-key` on the control, or move the focus. Chart tooltips should leave
  the hovered region visible. Run [browser checks](verification.md).
- Write counts with `plural` or `countItems` from [utils.js](../../../public/js/utils.js), so one
  game is never "1 games". Shorten names with [names.js](../../../public/js/names.js): `shortNames`
  for a pair, `lastName` for one player. Both keep a "ml." or "Jr." with the surname.
- For a visible release, add plain-language entries to [changelog.html](../../../public/changelog.html)
  in `new`, `improved`, `fixed` order. [changelog-page.js](../../../public/js/changelog-page.js)
  reads `data-type`. Group same-day changes and omit invisible maintenance.
- Edit captions in [guide.html](../../../public/guide.html) and markers in
  [guide-screenshots.mjs](../../../scripts/guide-screenshots.mjs). When a pictured view changes,
  set `GUIDE_BASE_URL` to the updated site and run `node scripts/guide-screenshots.mjs`.
  Inspect desktop and phone captures in both themes. [guide-page.js](../../../public/js/guide-page.js)
  builds the phone tour from those same notes.

## When changing formulas

Edit `data-tex` in [ratings.html](../../../public/ratings.html). Preserve the math comment markers.
Run `node scripts/render-math.mjs` and inspect the generated markup.
[The renderer](../../../scripts/render-math.mjs) vendors KaTeX styles and fonts at authoring time.
[ratings-page.js](../../../public/js/ratings-page.js) wires the header.
[The freshness test](../../../tests-js/ratings-math.test.mjs) checks rendering, while
[model tests](ratings.md) check the calculation.

[Wiki](../index.md) · [#design](../tags.md#design) · [#frontend](../tags.md#frontend) · [#verification](../tags.md#verification)
