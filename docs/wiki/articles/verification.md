---
tags: [verification, build, deployment]
---

# Local checks and pipeline snapshots

Use Python 3.11 and Node 22 to match [CI](../../../.github/workflows/build.yml). From the repo root
create a virtual environment and install [build](../../../requirements.txt),
[development](../../../requirements-dev.txt) and [Node](../../../package.json) dependencies as needed.
Use the committed [lockfile](../../../package-lock.json) for reproducible Node installs.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt -r requirements-dev.txt
npm ci
```

## Without a full build

```bash
python3 docs/wiki/check.py --base HEAD
actionlint
ruff check
npm run lint -- --ignore-pattern '.venv/**'
node scripts/render-math.mjs --check
node --test tests-js/*.test.mjs
python -m unittest discover -s tests -p 'test_[!h]*.py' -v
```

The [wiki check](../check.py) uses article citations and [review rules](../coverage.toml).
Run its [regression tests](../test_check.py) with `python3 -m unittest discover -s docs/wiki`.
These also check that [Claude Code](../../../CLAUDE.md) and [Gemini CLI](../../../GEMINI.md)
import the root instructions and [Copilot](../../../.github/copilot-instructions.md)
points to the same workflow. See [agent guidance](../AGENTS.md) for review steps.

[Python lint](../../../ruff.toml) and [ESLint](../../../eslint.config.mjs) check for bugs.
The local exclusion keeps ESLint out of the Python Playwright package's bundled JavaScript.
CI installs Python dependencies outside the checkout and runs lint without this flag.
[The fixture test](../../../tests/test_pipeline_snapshot.py) uses a temporary `H2H_WORK_DIR`,
fixed `BUILD_DATE`, `MIN_MATCHES=5` and cached inputs. See
[fixture creation](../../../tests/fixtures/pipeline/make_fixture.py) for provenance.
If a numerical change is intentional, run
`UPDATE_SNAPSHOTS=1 python -m unittest tests.test_pipeline_snapshot` and review the
[snapshot](../../../tests/snapshots/pipeline.json) diff. Explain each changed result.
For an unexpected hash-only difference, run the same test against the base revision with
the same interpreter and dependencies before deciding whether the change caused it.

## With full data

```bash
python3 scripts/build_h2h.py
python -m unittest discover -s tests -v
npx playwright install --only-shell chromium
npm run smoke
npm run interactions
npm run a11y
```

A build downloads inputs and replaces generated output. With a complete cache,
`SKIP_DOWNLOADS=1` reuses source files. Use [full counts](../../../tests/test_h2h_counts.py)
and [integrity tests](../../../tests/test_h2h_integrity.py) for [generated files](payloads.md).
If counts disagree with the cache or a required index is missing, check whether the local
dataset came from the same revision and inputs. Rebuild before attributing a difference
to code. Bare unittest invocation can miss the suite.

[Smoke](../../../scripts/smoke-check.mjs) exercises desktop and phone views and the comparison flow.
It follows a [giant killer](unexpected.md) to the matchup and checks the extra points.
[Interactions](../../../scripts/interaction-check.mjs) repeats clicks and key presses that once
did the wrong thing, such as a skip link that reset the view. It rewrites data files on the way
to the browser to stage failures, namesakes and single games, so it does not depend on particular
players. Add a check there for a bug that takes a click to see. Wording, name and search bugs go
in the [regression tests](../../../tests-js/regressions.test.mjs), which need no data. Run a new
check against the code before the fix to see it fail.
[Accessibility](../../../scripts/a11y-check.mjs) runs axe in Chromium. All three use a
[static server](../../../scripts/static-server.mjs). For manual checks run
`python3 -m http.server --directory public 8000` and use explicit `.html` file paths.
Use [Function tests](routing.md) for request handling and [drift checks](deployment.md)
for changes against live data.

[Wiki](../index.md) · [#verification](../tags.md#verification) · [#build](../tags.md#build) · [#deployment](../tags.md#deployment)
