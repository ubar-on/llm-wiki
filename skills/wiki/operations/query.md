# query

Answer a question using wiki knowledge, with citations.

Syntax: `/llm-wiki:wiki query "<question>"`

---

## Step 0 — Pre-flight (MANDATORY)

```bash
bash "$(ls -d ~/.claude/plugins/cache/llm-wiki/llm-wiki/*/scripts/preflight.sh 2>/dev/null | sort -V | tail -1)"
```
If the user passed `--wiki <name>`, add `--wiki <name>` to the end of the command.
All relative paths below are inside `ROOT` — see SKILL.md § Paths.

Copy the READY line character-for-character into your response — do not paraphrase or summarize. `<DATA>` below is its `DATA=` value. Read `QMD=<bool>` as `QMD_AVAILABLE`.

---

## Steps

### 1. Detect active wiki
Use `ROOT` from the READY line. Read `<ROOT>/CLAUDE.md`.

### 2. Find relevant pages

> ⚠️ **DO NOT use bare `qmd`. DO NOT skip `qmd update` and `qmd embed` before querying.**
> **Why:** Bare `qmd` may run under Bun (if `BUN_INSTALL` is set), which cannot load `sqlite-vec`. Skipping embed returns stale results from pages changed since last embed.
> **Instead:** Run the commands exactly as below when `QMD_AVAILABLE=true`. `update` finds new and changed pages; `embed` only processes what `update` found.

If `QMD_AVAILABLE=true`:
```bash
env -u BUN_INSTALL "<DATA>/node_modules/.bin/qmd" update
env -u BUN_INSTALL "<DATA>/node_modules/.bin/qmd" embed --collection <name>
env -u BUN_INSTALL "<DATA>/node_modules/.bin/qmd" query "$(cat <<'EOF'
vec: <question>
lex: <terms>
lex: <other terms>
EOF
)" --collection <name> --no-rerank -n 10
```
- `vec:` finds pages by meaning. Put the user's question here, on one line. Keep it first: the first line counts double. Remove any hyphen that starts a word; qmd rejects it.
- `lex:` finds pages by exact words; a page must contain all words on the line. Write one or two lines of 1–3 words each, using the terms the wiki itself is likely to use, not the user's phrasing ("tight hips" → `hip flexor stretch`).
- Keep `--no-rerank` and the typed lines. Without them qmd expands the question and re-reads up to 40 matches with local models. On a computer without a GPU that takes minutes and can exceed the command time limit.

The results are candidates, not a ranking to trust: choose pages by title and snippet. If none fit, search once more with other terms.

If `QMD_AVAILABLE=false` **only**: read `wiki/index.md`, match by title/description. **Do NOT use this fallback when `QMD_AVAILABLE=true`.**

`[llm-wiki:query] step=2 PAGES_FOUND=<N> METHOD=<qmd|index-fallback>`

### 3. Read relevant pages
If any candidate has a `parent-doc` frontmatter field: read `wiki/<parent-doc>.md` first for document context. Then read the candidate pages. Follow one level of `[[wikilinks]]` if targets look relevant.

### 4. Synthesize answer
Format rules:
- **Default:** prose with inline `[[wikilink]]` citations.
- **"table" in question:** markdown table with wikilink citations in cells.
- **"slides" in question:** Marp markdown with `marp: true` frontmatter. Render with:
  ```bash
  "<DATA>/node_modules/.bin/marp" "<file>" -o output.html
  ```

### 5. File the answer (mandatory — no prompt)
Write to `wiki/queries/<slug>.md` using the `query-output` schema. See `references/frontmatter-schemas.md`.

`[llm-wiki:query] step=5 FILED=wiki/queries/<slug>.md`

### 6. Offer promotion
Ask: "Promote this answer to `wiki/<slug>.md` as a concept page? (y/n)"
If yes: move file, update `status` from `filed` to `promoted`, append to `log.md`:
```
## [YYYY-MM-DD] promote | <slug>
Promoted query answer to concept page.
```

### 7. Append to `log.md`
```
## [YYYY-MM-DD] query | <question-slug>
Answered question. Referenced N pages. Filed to queries/<slug>.md.
```

### 8. Git commit
If `GIT=true` from the READY line:
```bash
cd "<ROOT>" && git add -A -- . && git commit -m "query: <slug>" -- .
```

`[llm-wiki:query] DONE`
