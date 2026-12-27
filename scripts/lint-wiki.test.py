#!/usr/bin/env python3
"""Self-check for lint-wiki.py:  python3 scripts/lint-wiki.test.py"""

import os
import subprocess
import sys
import tempfile
import unittest

LINT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "lint-wiki.py")


def lint(files, env=None):
    """Lint a throwaway wiki; return its issue lines."""
    with tempfile.TemporaryDirectory() as wiki:
        for rel, content in files.items():
            path = os.path.join(wiki, rel)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                f.write(content)
        r = subprocess.run([sys.executable, LINT, wiki], capture_output=True,
                           text=True, encoding="utf-8", env={**os.environ, **(env or {})})
    assert r.returncode == 0, r.stderr
    return [l for l in r.stdout.splitlines()
            if l and not l.startswith(("Total:", "OK:"))]


class LintTest(unittest.TestCase):
    def test_links_that_resolve(self):
        for link in ("[[b]]", "[[B]]", "[[b|Title]]", "[[b\\|Title]]", "[[b#Part]]",
                     "[[b#Part|Title]]", "[[b.md]]", "[[sub/c]]", "[[c]]", "![[b]]",
                     "[[#Part of this page]]"):
            with self.subTest(link=link):
                files = {"index.md": "[[a]] [[b]] [[c]]", "a.md": link, "b.md": "", "sub/c.md": ""}
                self.assertEqual(lint(files), [])

    def test_escaped_pipe_link_counts_as_inbound(self):
        self.assertEqual(lint({"index.md": "| [[a\\|A]] |", "a.md": ""}), [])

    def test_dead_links(self):
        self.assertEqual(
            lint({"index.md": "[[gone\\|Gone]] [[other/b]] [[b]]", "b.md": ""}),
            ["DEAD_LINK: [[gone]] in index.md", "DEAD_LINK: [[other/b]] in index.md"],
        )

    def test_embedded_files(self):
        files = {"index.md": "![[media/a/f.png]] ![[f.png|300]] [[doc.pdf]] ![[media/a/gone.png]]",
                 "media/a/f.png": "", "doc.pdf": ""}
        self.assertEqual(lint(files), ["MISSING_FILE: media/a/gone.png in index.md"])

    def test_a_dot_in_a_page_name_is_not_a_file_type(self):
        self.assertEqual(lint({"index.md": "[[release-1.2]]", "release-1.2.md": ""}), [])

    def test_orphans_include_pages_that_share_a_name(self):
        self.assertEqual(
            lint({"index.md": "[[x/a]]", "x/a.md": "", "y/a.md": ""}),
            [f"ORPHAN: {os.path.join('y', 'a.md')} has no inbound links"],
        )

    def test_missing_section_reads_utf8_in_any_locale(self):
        files = {"index.md": "[[a]]", "a.md": "---\ntype: concept\n---\nשלום — é\n"}
        self.assertEqual(
            lint(files, {"LC_ALL": "C", "PYTHONUTF8": "0", "PYTHONCOERCECLOCALE": "0"}),
            ["MISSING_SECTION: a.md lacks 'Counter-Arguments and Gaps'"],
        )


if __name__ == "__main__":
    unittest.main()
