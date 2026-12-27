#!/usr/bin/env python3
"""Deterministic wiki lint checks: dead links, missing files, orphans, missing sections."""

import os
import re
import sys

LINK_RE = re.compile(r"\[\[([^\[\]]+)\]\]")
COMMENT_RE = re.compile(r"<!--.*?-->", re.DOTALL)

# Targets with these extensions are files, not pages. Listed rather than guessed,
# because a page name may contain a dot (release-1.2).
FILE_EXTS = {
    ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".bmp", ".pdf",
    ".mp3", ".m4a", ".wav", ".mp4", ".webm", ".mov", ".canvas", ".base",
}


def read(path):
    # Explicit encoding: the platform default is not UTF-8 on Windows.
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def link_target(inner):
    """'page#Heading\\|Label' -> 'page'. Tables escape the pipe as '\\|'."""
    target = inner.replace("\\|", "|").split("|", 1)[0]
    target = target.split("#", 1)[0].strip().replace("\\", "/")
    return target[:-3] if target.lower().endswith(".md") else target


def index_by_path(rel_paths):
    """Map each path, and each trailing part of it, to the files it can mean."""
    index = {}
    for rel in rel_paths:
        parts = rel.replace(os.sep, "/").lower().split("/")
        for i in range(len(parts)):
            index.setdefault("/".join(parts[i:]), set()).add(rel)
    return index


def lint(wiki_dir):
    if not os.path.isdir(wiki_dir):
        print(f"Error: {wiki_dir} is not a directory", file=sys.stderr)
        return 1

    pages, others = [], []
    for root, _, filenames in os.walk(wiki_dir):
        for fn in filenames:
            rel = os.path.relpath(os.path.join(root, fn), wiki_dir)
            (pages if fn.endswith(".md") else others).append(rel)

    page_index = {k[:-3]: v for k, v in index_by_path(pages).items()}
    file_index = index_by_path(others)
    contents = {rel: read(os.path.join(wiki_dir, rel)) for rel in pages}
    issues = set()
    linked = set()

    for rel, content in contents.items():
        for inner in LINK_RE.findall(COMMENT_RE.sub("", content)):
            target = link_target(inner)
            if not target:
                continue  # [[#Heading]] points at its own page
            key = target.lower()
            if os.path.splitext(key)[1] in FILE_EXTS:
                if key not in file_index:
                    issues.add(f"MISSING_FILE: {target} in {rel}")
            elif key in page_index:
                linked |= page_index[key]
            else:
                issues.add(f"DEAD_LINK: [[{target}]] in {rel}")

    for rel, content in contents.items():
        if os.path.basename(rel) in ("index.md", "log.md"):
            continue
        if rel not in linked:
            issues.add(f"ORPHAN: {rel} has no inbound links")
        if "type: concept" in content and "counter-arguments and gaps" not in content.lower():
            issues.add(f"MISSING_SECTION: {rel} lacks 'Counter-Arguments and Gaps'")

    if not issues:
        print("OK: No issues found")
        return 0

    for issue in sorted(issues):
        print(issue)
    print(f"\nTotal: {len(issues)} issue(s)")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(f"Usage: {sys.argv[0]} <wiki-directory>", file=sys.stderr)
        sys.exit(1)
    sys.exit(lint(sys.argv[1]))
