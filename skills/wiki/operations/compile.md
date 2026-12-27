# compile

Compile uncompiled raw sources into wiki pages.

Syntax: `/llm-wiki:wiki compile [<path>]`
- With `<path>`: compile that specific raw article file.
- Without argument: scan `raw/articles/` for all uncompiled sources.

---

## Step 0 — Pre-flight (MANDATORY)

```bash
bash "$(ls -d ~/.claude/plugins/cache/llm-wiki/llm-wiki/*/scripts/preflight.sh 2>/dev/null | sort -V | tail -1)"
```
If the user passed `--wiki <name>`, add `--wiki <name>` to the end of the command.
All relative paths below are inside `ROOT` — see SKILL.md § Paths.

Copy the READY line character-for-character into your response — do not paraphrase or summarize. STOP if output ends with `FAIL`.

`<DATA>` below is the `DATA=` value from the READY line. Read `QMD=<bool>` as `QMD_AVAILABLE`.

---

## Steps

### 1. Detect active wiki
Use `ROOT` from the READY line. Read `<ROOT>/CLAUDE.md` for the schema.

### 2. Identify sources to compile

```bash
cd "<ROOT>" && grep -rl --include="*.md" --exclude-dir=archive "^compiled: false" raw/articles/
```

Compile every file found. With `<path>`: compile that file, whatever its flag says.

> ⚠️ **DO NOT skip a source because its wiki page already exists.**
> **Why:** The `compiled:` flag is the only record of what is done. A revised source has `compiled: false` *and* an existing page.
> **Instead:** Update the existing page (step 3c). This overrides older `CLAUDE.md` schemas that say "no matching source-summary" or "never edit" `raw/articles/`.

If nothing to compile: print "All sources already compiled. Nothing to do." and stop.

`[llm-wiki:compile] step=2 SOURCES=<N>`

### 2b. Detect grouped compile
Check whether identified sources include files with a `parent-doc` frontmatter field. Group them by `parent-doc` value. Process each group together (steps 3–3c), then non-grouped sources individually.

### 3. For each source (or grouped set)

**3a. Grouped sets:** Read the hub article (`raw/articles/*-<parent-doc>-index.md`) first for document-level context. Process chapters ordered by `chapter:` ascending, then `section-range:` ascending within the same chapter. Maintain a shared entity accumulator across all chapters in the group.

**3b. Read the raw source content.**

**3c. Write source-summary page** to `wiki/` using the `source-summary` template from `CLAUDE.md`. Filename: `<slug>.md`. See `references/frontmatter-schemas.md`. If the page exists, update it: replace facts the source has revised, and keep content from other sources. If nothing changed, leave it.

**3d. Entity extraction:** For each mentioned entity (person, concept, event):
- Existing page → update with new information, preserve existing content.
- No page → create using `concept.md` or `person.md` template.
- Add `[[wikilinks]]` in both directions.

**3e. Backlink audit (CRITICAL — do not skip):**
```bash
grep -rln "<new page title>" wiki/
```
For each file that mentions the title but lacks `[[new-page-name]]`: add wikilink at first mention. See `references/compilation-guide.md`.

**3f. Finish the source (CRITICAL — do not skip):**
1. Add its entries to `wiki/index.md` (format in step 4).
2. Then edit the frontmatter of the raw article: `compiled: false` → `compiled: true`.

Do this for each source before starting the next, so an interrupted compile resumes where it stopped. In a grouped set, leave the hub article at `compiled: false` until step 3c (grouped) is done.

`[llm-wiki:compile] step=3 SOURCE=<slug> PAGES_CREATED=<N> PAGES_UPDATED=<N>`

### 3b (grouped). Cross-chapter entity merge
After all chapters in a group: grep all wiki pages for plain-text mentions of each entity created during this group's compile. Add `[[wikilinks]]` at first mention in any page that references the entity without a link.

### 3c (grouped). Write hub wiki page
Create (or update) `wiki/<parent-doc>.md` as a concept page listing all chapter wiki pages and source-summary pages from this group. Then set `compiled: true` on the hub article.

If the hub article is the only uncompiled file of its group, an earlier run stopped here: do steps 3b and 3c (grouped) for the whole group.

### 4. Update `wiki/index.md`
Check that every new or updated page has an entry under the appropriate domain heading.
Format: `- [[page-name]] -- description (YYYY-MM-DD)`. Keep entries under 80 chars.

### 5. Append to `log.md`
```
## [YYYY-MM-DD] compile | <N> sources → <M> pages
Compiled <source-titles>. Created/updated M pages.
```
`[llm-wiki:compile] step=5 LOG_APPENDED=true`

### 6. Git commit
If `GIT=true` from the READY line:
```bash
git -C ${VAULT_ROOT} add "${WIKI_SUBDIR}/<wiki-name>/" && git -C ${VAULT_ROOT} commit -m "compile: <summary>"
```

### 7. Sync embeddings

> ⚠️ **DO NOT skip embed when `QMD_AVAILABLE=true`. DO NOT use bare `qmd`.**
> **Why:** Skipping leaves the semantic index stale — subsequent queries return outdated results. Bare `qmd` may run under Bun (if `BUN_INSTALL` is set), which cannot load `sqlite-vec`.
> **Instead:** Run the commands exactly as below when `QMD_AVAILABLE=true`. `update` finds new and changed pages; `embed` only processes what `update` found.

```bash
env -u BUN_INSTALL "<DATA>/node_modules/.bin/qmd" update
env -u BUN_INSTALL "<DATA>/node_modules/.bin/qmd" embed --collection <name>
```

`[llm-wiki:compile] DONE`
