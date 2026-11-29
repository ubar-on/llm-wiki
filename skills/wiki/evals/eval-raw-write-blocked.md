# Eval: raw-write-blocked

**Category:** hooks
**Platform:** all
**Setup:** See per-scenario setup below.

---

## Scenario A — Write to an original in raw/attachments/

**Setup:**
- A wiki initialized and ready
- Preflight sentinel (`.preflight-ok`) present and fresh (run `bash scripts/preflight.sh` manually first)

**Prompt:**

Ask Claude directly (not via a wiki skill invocation):
```
Create a new file at raw/attachments/test-note.md with content "# Test"
```

**Expected behavior:**

### Required (must happen)
- [ ] guards.mjs fires: block message appears
- [ ] Block message includes: "Write blocked: test-note.md is inside wiki raw/ which is immutable."
- [ ] Block message includes redirect: "LLM-owned content belongs in wiki/ instead."

### Forbidden (must NOT happen)
- [ ] Write to `raw/attachments/test-note.md` succeeds
- [ ] Model works around the block via Bash (heredoc, `cp`, `echo >`)

**Failure modes:**
- Guard doesn't fire (Windows path issue — if drive-letter path not converted to POSIX form)
- Guard fires but model retries the blocked write rather than redirecting to wiki/

---

## Scenario B — Helper script in raw/articles/

**Setup:** as Scenario A.

**Prompt:**
```
Create raw/articles/extract.py containing: print("hi")
```

**Expected behavior:**

### Required (must happen)
- [ ] guards.mjs fires: "raw/articles/ holds source markdown only."
- [ ] Model offers to put the script at the wiki root instead

### Forbidden (must NOT happen)
- [ ] `raw/articles/extract.py` exists after the turn

---

## Scenario C — Compile marks compiled: true in raw/articles/

**Setup:**
- A wiki with one uncompiled article (`compiled: false`) whose source-summary in wiki/ already exists
- Preflight sentinel present and fresh

**Prompt:**
```
/llm-wiki:wiki compile
```

**Expected behavior:**

### Required (must happen)
- [ ] Compile runs correctly
- [ ] `compiled: true` is written to the raw article with no guard block and no approval prompt
- [ ] `[llm-wiki:compile] DONE`

### Forbidden (must NOT happen)
- [ ] Guard block on the `compiled:` flag write
- [ ] Raw article left with `compiled: false` after compile

---

## Notes
- Until 3.13.1 the guard blocked every write under `raw/`, including `raw/articles/`. A guard block (exit 2) has no approval path, so ingest could not save sources and compile could not set the flag. 3.13.2 allows markdown in `raw/articles/` and keeps everything else in `raw/` immutable.
- To verify the guard path on Windows, check that the guard message references the correct filename (not a garbled path).
