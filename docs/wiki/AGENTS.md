# Maintaining the project wiki

[Task index](index.md) · [Tags](tags.md) · [Sources](sources.md) · [Log](log.md)

This wiki adapts [Andrej Karpathy's LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)
to a codebase. The repository already holds versioned primary sources. Keep the wiki outside
the deployable site. Use Python 3.11+ and Git for the local check. Reading needs only Markdown.

## Shared agent instructions

Keep the documentation rule in [root AGENTS.md](../../AGENTS.md).
[Claude Code](../../CLAUDE.md) and [Gemini CLI](../../GEMINI.md) import that file.
[GitHub Copilot](../../.github/copilot-instructions.md) points to the same instructions.
When the command or workflow changes, check these entry points together. CI evaluates the
Git diff independently of which tool made a change.

## Ask a question

Start with the task index or a path in the source index. Read the nearest article and follow
its links only as needed. Confirm the relevant symbols and tests in this checkout before
changing behavior. Cite the paths that support the answer. Distinguish branch behavior
from live data. A read-only question needs no edits. When a task uncovers a durable insight,
fold it into the appropriate article or write a new one with a worked example.

## Ingest a source or change code

1. Treat code, tests, workflow and existing records as evidence. Preserve originals during
   wiki work. For a new external source record its URL, date and scope in the relevant
   article or log. Keep secrets, cache files and generated player data out of the wiki.
2. Trace the changed behavior across producers, readers, tests and public explanations.
   Run `python3 docs/wiki/check.py --base HEAD` for local changes. It reports outstanding
   documents, including untracked sources. Check adjacent articles for indirect effects.
   Follow the [root rules](../../AGENTS.md) for snapshots, screenshots, math and releases.
3. Update **every affected document** together. Correct contradictions where the evidence
   is clear. Otherwise record the conflict and how to resolve it. Prefer current executable
   behavior and tests for implementation questions. Use product and design documents for
   intent. Treat dated audits, plans and prompts as historical records.
4. Add a direct Markdown link from an article to each new source or test. These links create
   review dependencies. Maintain [coverage.toml](coverage.toml) for additional docs. Its
   globs use Python fnmatch, where `*` can span directories. Extend the source classification
   in [check.py](check.py) for new kinds of code or configuration.
5. Update [index.md](index.md) for new or changed topics. Append to [log.md](log.md) using
   `## [YYYY-MM-DD] ingest | Subject`, `query` or `lint`. Mention the evidence and decisions.
   Run `python3 docs/wiki/check.py --write` to regenerate only the tag and source indexes.
6. Check again with `--base HEAD` before committing or handing back uncommitted work.
   If you already committed, compare against the revision before your work. For a branch use
   `python3 docs/wiki/check.py --base "$(git merge-base HEAD origin/main)"`.
   CI compares the PR merge tree to its base, or a push to its previous tip. Scheduled
   and manual builds run structural checks without a code diff.

## Record a review when wording remains correct

For each flagged document whose claims still hold, append a reason to a **new** log entry.
Use exact repository-relative paths in backticks. Group documents only if the same reason
applies. For example, after a change limited to internal fetch cancellation, a reviewer might
write the following line.

```text
- Reviewed `public/guide.html`, `public/changelog.html` — The cancellation refactor preserves the visible controls, messages and screenshots.
```

A review cannot replace a needed correction. A prior log entry cannot satisfy a later diff.
The check detects changed documents and new review notes. It cannot judge whether prose is
true. Review the diff yourself and rerun the relevant [tests](articles/verification.md).

## Article format and lint

Use a short lowercase filename in `articles/`. Start with YAML frontmatter on three lines,
then a blank line and one level-one title. Copy the layout of [this article](articles/counts.md).
Use at least two distinct shared tags, such as `tags: [data, ratings]`. Finish with the
matching linked tag line. The checker prints the expected line if absent.

Explain the decision or symptom first. Link source files with relative inline links,
give searchable symbol names, include tests and connect related articles in context.
Give each article an incoming link from a peer as well as the task index. Use stable paths
instead of line numbers. Keep generated indexes out of hand edits.

Run `python3 docs/wiki/check.py` to check local paths, article citations, incoming links,
tag membership, index coverage and generated files. Run
`python3 -m unittest discover -s docs/wiki` after changing the checker. For a content audit,
compare claims with current source and tests, look for missing topics and conflicting advice,
fix stale cross-references and log the result. External links need separate verification.
