# llm-wiki

A Claude Code plugin that builds persistent, compounding knowledge bases inside Obsidian using the Karpathy LLM Wiki pattern. Ingest sources, query synthesized knowledge, lint for gaps — all from your Claude Code session.

## Installation

```bash
claude plugin install /path/to/llm-wiki
```

### Prerequisites

- **Node.js 18+** — for automatic qmd and Marp installation
- **Git** — for auto-committing wiki changes. Set `LLM_WIKI_GIT=false` to disable if your vault is managed by a cloud sync service
- **Obsidian vault** — defaults to `~/ObsidianVault/`. Set `LLM_WIKI_VAULT=/your/path` to use a different location (see [Configuration](#configuration))

Dependencies (`qmd`, `marp-cli`) are installed automatically on first session start.

## Configuration

Two environment variables control where wikis are stored:

| Variable | Default | Purpose |
|----------|---------|---------|
| `LLM_WIKI_VAULT` | `~/ObsidianVault` | Obsidian vault root |
| `LLM_WIKI_SUBDIR` | `03-Resources` | Subdirectory within the vault where wikis live |

Wikis are created at `$LLM_WIKI_VAULT/$LLM_WIKI_SUBDIR/<name>/`.

```bash
export LLM_WIKI_VAULT=/path/to/your/vault
export LLM_WIKI_SUBDIR=Knowledge          # optional; default is 03-Resources
```

Add these to your shell profile (`.bashrc`, `.zshrc`, etc.) to make them permanent.

### Optional: large-document toolchain

For ingesting large PDFs, Word documents, EPUB files, and PowerPoint decks, install:

| Tool | Unlocks | Install |
|------|---------|---------|
| **Poppler** (`pdftotext`, `pdfimages`, `pdftoppm`) | PDF chapter-splitting, image extraction, diagram rendering | `winget install -e --id oschwartz10612.Poppler` (Windows) · `brew install poppler` (macOS) · `apt install poppler-utils` (Linux) |
| **pandoc** | Word (.docx), EPUB, PowerPoint (.pptx) processing | `winget install -e --id JohnMacFarlane.Pandoc` (Windows) · `brew install pandoc` (macOS) · `apt install pandoc` (Linux) |

Without these tools, large documents are still ingested as a single summary file. The plugin degrades gracefully and tells you exactly what was skipped.

## Usage

Commands act on the wiki that contains the current folder. From anywhere else, name the wiki:

```
/llm-wiki:wiki --wiki my-topic query "What is X?"
```

### Initialize a new wiki

```
/llm-wiki:wiki init my-topic
```

Creates `$LLM_WIKI_VAULT/$LLM_WIKI_SUBDIR/my-topic/` with the full wiki structure: `raw/`, `wiki/`, `CLAUDE.md` schema, indexes, and git tracking.

### Ingest a source

```
/llm-wiki:wiki ingest $LLM_WIKI_VAULT/$LLM_WIKI_SUBDIR/my-topic/raw/article.md
/llm-wiki:wiki ingest https://example.com/interesting-article
/llm-wiki:wiki ingest ~/ObsidianVault/03-Resources/my-topic/raw/attachments/report.pdf
```

Saves the source to `raw/articles/`. Does not create wiki pages — use `compile` for that.

Large documents (PDFs, Word files, EPUB, PowerPoint) above the size threshold are automatically split into per-chapter article files, each sized to fit within one LLM context window.

### Split an already-ingested document into chapters

```
/llm-wiki:wiki split ~/ObsidianVault/03-Resources/my-topic/raw/articles/2026-05-09-report.md
/llm-wiki:wiki split my-report
```

Retroactively applies chapter-splitting to a document that was ingested as a single file.

### Update to a new edition

```
/llm-wiki:wiki update my-report
```

Re-ingests a revised document edition. Only chapters with changed revision dates are re-processed; unchanged chapters are left as-is.

### Compile raw sources into wiki

```
/llm-wiki:wiki compile
/llm-wiki:wiki compile $LLM_WIKI_VAULT/$LLM_WIKI_SUBDIR/my-topic/raw/articles/2026-04-05-article.md
```

Reads uncompiled raw sources, creates/updates wiki pages (source summary, concept pages, person pages), updates the index, marks each source `compiled: true`, and commits. To recompile a source, set it back to `compiled: false`.

### Query the wiki

```
/llm-wiki:wiki query "What is the relationship between X and Y?"
```

Searches the wiki (via qmd if available, otherwise index.md), reads relevant pages, and synthesizes an answer with `[[wikilink]]` citations. Offers to file the answer back into the wiki.

### Lint the wiki

```
/llm-wiki:wiki lint
```

Checks for dead links, missing images, orphan pages, missing sections, contradictions, stale pages, and index drift. Fixes what it safely can, and asks before creating pages for dead links.

### Remove a wiki

```
/llm-wiki:wiki remove my-topic
```

Deletes the wiki directory, removes the qmd collection, and commits the deletion.

## Wiki Structure

```
$LLM_WIKI_VAULT/$LLM_WIKI_SUBDIR/<wiki-name>/
├── raw/                  ← immutable source drops (never edited by LLM)
│   ├── articles/         ← text source documents
│   └── attachments/      ← images
├── wiki/                 ← LLM-owned pages
│   ├── index.md          ← catalog (read first)
│   ├── queries/          ← filed query answers
│   └── <concept>.md      ← entity/concept pages
├── outputs/
│   └── reports/          ← dated lint reports
├── CLAUDE.md             ← wiki schema and conventions
├── log.md                ← append-only operation log
├── .gitignore
└── qmd.yml               ← qmd collection config
```

## Obsidian Integration

- **Graph view**: wiki pages use `[[wikilinks]]` — Obsidian graph shows link topology for free
- **Dataview**: standardized frontmatter enables dynamic tables
- **Web Clipper**: save articles directly to `raw/`, then run ingest

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `LLM_WIKI_VAULT` | `~/ObsidianVault` | Path to your Obsidian vault root |
| `LLM_WIKI_SUBDIR` | `03-Resources` | Subdirectory within the vault where wikis are stored |
| `LLM_WIKI_GIT` | `true` | Set to `false` to disable git commits (e.g. cloud-synced vaults) |
| `LLM_WIKI_SPLIT_THRESHOLD` | `204800` | Size in bytes of extracted text above which large-document mode activates (default: 200 KB) |
| `LLM_WIKI_DISABLE_GUARDS` | `false` | Set to `true` to disable PreToolUse hooks that block Read on binary files and Write into `raw/`. Useful for debugging or one-off operations that legitimately need these paths. |

## qmd Integration

qmd provides hybrid search (BM25 + vector) over the wiki. Claude writes the search terms and judges the results itself, so `query` skips qmd's own query expansion and reranking, which can take minutes without a GPU. It's optional — the plugin falls back to reading `index.md` for small wikis. qmd is installed automatically via the SessionStart hook.

## Uninstall

```bash
claude plugin uninstall llm-wiki
```

This removes the plugin and its dependency cache. Your wiki data in `${LLM_WIKI_VAULT:-~/ObsidianVault}/` is preserved.

## License

MIT
