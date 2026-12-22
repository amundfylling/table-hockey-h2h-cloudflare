---
tags: [architecture, deployment, links]
---

# Cloudflare routes, previews and search

[wrangler.toml](../../../wrangler.toml) points Pages at `public/`. [_routes.json](../../../public/_routes.json)
includes all paths then excludes static assets, including data, JS, fonts, guide images and
named stylesheets. Check [_headers](../../../public/_headers) for CSP and cache rules.
Data gets 300 seconds. JS asks to revalidate, but browsers get 4 hours, so scripts are
[versioned at deploy](deployment.md). The [manifest](../../../public/manifest.webmanifest)
defines the standalone launch URL and icons. Local static servers cannot reproduce Functions.

| Request | Handler | Behavior |
|---|---|---|
| Old host or player ID | [_middleware.js](../../../functions/_middleware.js) | 301 from the exact legacy host or for IDs 1,000,000 through 1,999,999 in player and group parameters or legacy pair paths |
| `/?p1=A&p2=B` | [index.js](../../../functions/index.js) | Reads `og/`, fills the head, preloads data and can inject HTML and JSON-LD |
| `/h2h/A/B` | [legacy handler](../../../functions/h2h/%5B%5Bpath%5D%5D.js) | Valid pair gets preview HTML and refresh, invalid pair redirects home or to A |
| `/tournament?id=T` | [tournament.js](../../../functions/tournament.js) | Reads the [bucket](tournaments.md), honors `moved_to`, fills the head |
| `/wrapped?p1=A` | [wrapped.js](../../../functions/wrapped.js) | Player-specific title with [campaign cover](wrapped.md) |

## Why a preview differs

`buildMetaFromData` preserves the shared pair order for Open Graph and sorts IDs for the
canonical URL. These records describe the whole pair. Comma-separated alias groups suppress
numbers and the crawler summary because one [compact file](payloads.md) is insufficient.
`removeServerSummary` in [main.js](../../../public/js/main.js) removes the fallback on startup.
Check `edgeCache` for stale HTML. [Share images](sharing.md) are drawn separately.

[build_sitemaps](../../../scripts/build_h2h.py) writes a sitemap index and parts of up to 50,000
URLs. Each pair appears once, lower ID first. Its date uses the later player's latest
activity. Keep [robots.txt](../../../public/robots.txt) and [llms.txt](../../../public/llms.txt) aligned.
The crawler rules restrict pair URLs for selected bots and block a separate group entirely.
Check the user-agent group before diagnosing missing pages.
[Deployment](deployment.md) handles IndexNow.

Test [routes](../../../tests-js/routes.test.mjs), [middleware](../../../tests-js/redirect-middleware.test.mjs),
[metadata](../../../tests-js/page-meta-function.test.mjs), [legacy paths](../../../tests-js/h2h-function.test.mjs),
[legacy assets](../../../tests/test_h2h_redirects.py) and [sitemaps](../../../tests/test_sitemap.py).

[Wiki](../index.md) · [#architecture](../tags.md#architecture) · [#deployment](../tags.md#deployment) · [#links](../tags.md#links)
