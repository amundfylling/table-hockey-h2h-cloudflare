"""Exercise the wiki check in an isolated Git checkout without any player data."""

import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


class AgentInstructionsTest(unittest.TestCase):
    def test_project_instructions_reach_each_agent(self):
        root = Path(__file__).resolve().parents[2]
        for name in ("CLAUDE.md", "GEMINI.md"):
            with self.subTest(name=name):
                self.assertIn("@./AGENTS.md", (root / name).read_text().splitlines())
        copilot = (root / ".github/copilot-instructions.md").read_text()
        self.assertIn("(../AGENTS.md)", copilot)
        for instructions in ((root / "AGENTS.md").read_text(), copilot):
            self.assertIn("python3 docs/wiki/check.py --base HEAD", instructions)
            self.assertIn("docs/wiki/AGENTS.md", instructions)


class WikiCheckTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.wiki = self.root / "docs/wiki"
        self.articles = self.wiki / "articles"
        self.articles.mkdir(parents=True)
        shutil.copy(Path(__file__).with_name("check.py"), self.wiki)
        self.git("init", "-q")
        (self.root / "app.js").write_text("original")
        (self.root / "README.md").write_text("manual")
        (self.wiki / "coverage.toml").write_text(
            '[documents]\n"README.md" = ["*.js"]\n"docs/wiki/AGENTS.md" = ["docs/wiki/check.py"]'
        )
        (self.wiki / "AGENTS.md").write_text("instructions")
        (self.wiki / "index.md").write_text("[A](articles/a.md) [B](articles/b.md)")
        self.log = self.wiki / "log.md"
        self.log.write_text("History\n")
        for name, peer in [("a", "b"), ("b", "a")]:
            (self.articles / f"{name}.md").write_text(
                f"---\ntags: [web, code]\n---\n\n# {name}\n\n[Peer]({peer}.md)\n"
                "[App](../../../app.js) [Tool](../check.py) [Rules](../coverage.toml)\n\n"
                "[Wiki](../index.md) · [#web](../tags.md#web) · [#code](../tags.md#code)\n"
            )
        self.check("--write", initial=True)
        self.commit()

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.root, check=True, capture_output=True)

    def commit(self):
        self.git("add", ".")
        self.git(
            "-c",
            "commit.gpgsign=false",
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.org",
            "commit",
            "-qm",
            "fixture",
        )

    def check(self, *args, fails=False, initial=False):
        diff = [] if initial else ["--base", "HEAD"]
        result = subprocess.run(
            [sys.executable, "docs/wiki/check.py", *diff, *args],
            cwd=self.root,
            capture_output=True,
            text=True,
        )
        self.assertEqual(result.returncode, int(fails), result.stderr)
        return result.stderr

    def test_all_related_docs_need_an_update_or_a_fresh_review(self):
        (self.root / "app.js").write_text("changed")
        errors = self.check(fails=True)
        for doc in ("README.md", "articles/a.md", "articles/b.md"):
            self.assertIn(doc, errors)
        page = self.articles / "a.md"
        page.write_text(page.read_text().replace("# a", "# Updated"))
        self.log.write_text(
            self.log.read_text()
            + "- Reviewed `README.md`, `docs/wiki/articles/b.md` — API unchanged.\n"
        )
        self.check("--write")
        self.commit()
        (self.root / "app.js").write_text("another change")
        self.assertIn("README.md", self.check(fails=True))

    def test_untracked_source_and_broken_link(self):
        (self.root / "new.js").write_text("new")
        (self.root / "app.js").unlink()
        errors = self.check(fails=True)
        self.assertIn("Link new.js", errors)
        self.assertIn("broken link ../../../app.js", errors)

    def test_orphan_stale_index_and_rewritten_history(self):
        page = self.articles / "b.md"
        page.write_text(page.read_text().replace("[Peer](a.md)", "no peer"))
        self.log.write_text("replacement")
        (self.wiki / "tags.md").write_text("stale")
        errors = self.check(fails=True)
        self.assertIn("a.md: needs a link", errors)
        self.assertIn("tags.md is stale", errors)
        self.assertIn("append-only", errors)
