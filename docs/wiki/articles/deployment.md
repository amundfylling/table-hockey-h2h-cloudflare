---
tags: [deployment, verification, build]
---

# CI, freshness and data drift

The [workflow](../../../.github/workflows/build.yml) runs for pull requests targeting main, pushes
to main, manual dispatch and a daily 04:00 UTC schedule. Pull request runs can cancel older
ones. Main runs queue so a skipped daily refresh cannot displace a code deployment.

1. The checks job runs [wiki maintenance](../AGENTS.md), lint, syntax, math freshness,
   Node tests and [Python tests without built data](verification.md).
2. The build job runs [build_h2h.py](../../../scripts/build_h2h.py). Only the scheduled workflow
   sets `SKIP_IF_SOURCES_MATCH_URL`. `sources_unchanged` compares `source_files` and
   requires pending calendar IDs, when supplied, to have been seen already. A new
   [ITHF candidate](ithf.md) can force a rebuild. Unreadable live metadata means rebuild.
3. `changed=false` skips downstream checks and deployment. Otherwise CI runs full-data
   invariants, [data_drift.py](../../../scripts/data_drift.py), then
   [version-scripts.mjs](../../../scripts/version-scripts.mjs) and the smoke, interaction and
   accessibility checks, which see the site exactly as it is deployed.
4. Non-PR changed builds deploy `public/` with Cloudflare secrets. After deployment
   [indexnow.py](../../../scripts/indexnow.py) submits recent [sitemap](routing.md) URLs using
   `--days 7`. A notification failure does not fail the deploy.

## Why every script gets the same version

`_headers` asks browsers to revalidate scripts, but the live site answers with
`max-age=14400`, so a browser keeps each script for 4 hours. Without versions, a visitor who had
opened Wrapped shortly before the giant killer release got the new `summary.js` with the cached
`insights.js`. That one had no `rivalryEdge` to import, so the whole page failed to start.

[version-scripts.mjs](../../../scripts/version-scripts.mjs) hashes all of `public/js/` and adds the
hash as `?v=` to every script address in the pages and every import. A change to one script gives
all of them new addresses. A data-only deploy keeps the old ones. It edits the CI checkout, so
the repository stays free of versions. Modules that the [Functions](routing.md) import must not
import others, because Wrangler bundles them after this step. The
[regression tests](../../../tests-js/regressions.test.mjs) check all of this.

## Diagnose an unexpected drop

Start with the job summary. Compare [source input counts](ingestion.md) before blaming
a change in displayed source totals. Moving games between sources can preserve the record.
Drift compares totals, per-source contributions and sampled historical games. An unreachable
live dataset can skip the comparison. A green check alone cannot confirm live parity.

For a local comparison after a build run `python3 scripts/data_drift.py`. Investigate losses
before using `data-drift-ok` on a PR or `[data-drift-ok]` in a main commit for an intentional
drop. Those switches keep the report. The footer reads `generated_at` from `meta.json`,
so an unchanged scheduled run can leave yesterday's timestamp.

See [skip logic tests](../../../tests/test_skip_unchanged.py) and [drift tests](../../../tests/test_data_drift.py).

[Wiki](../index.md) · [#deployment](../tags.md#deployment) · [#verification](../tags.md#verification) · [#build](../tags.md#build)
