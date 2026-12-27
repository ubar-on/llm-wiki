# remove

Delete a wiki and all its contents.

Syntax: `/llm-wiki:wiki remove <name>`

---

## Step 0 — Pre-flight (MANDATORY)

```bash
bash "$(ls -d ~/.claude/plugins/cache/llm-wiki/llm-wiki/*/scripts/preflight.sh 2>/dev/null | sort -V | tail -1)" --wiki <name>
```
All relative paths below are inside `ROOT` — see SKILL.md § Paths.

Copy the READY line character-for-character into your response — do not paraphrase or summarize. Read `QMD=<bool>` as `QMD_AVAILABLE`.

---

## Steps

### 1. Resolve wiki path
`ROOT` from the READY line. Check that its last folder is `<name>`; if not, stop.

### 2. Verify it exists
Preflight fails with `wiki=NOT_FOUND` if it does not. Abort: "Wiki '<name>' does not exist."

### 3. Confirm with user
List directory contents and ask:
> "This will permanently delete the '<name>' wiki and all its contents. Proceed? (y/n)"

Do NOT proceed until the user confirms with `y`.

`[llm-wiki:remove] step=3 CONFIRMED=<bool>`

### 4. Remove qmd collection
If `QMD_AVAILABLE=true`:
```bash
env -u BUN_INSTALL "<DATA>/node_modules/.bin/qmd" collection remove <name>
```

### 5. Remove from filesystem
If `GIT=true` from the READY line:
```bash
cd "<ROOT>/.." && git rm -rfq -- "<name>" && rm -rf -- "<name>" && git commit -m "remove: <name> wiki" -- "<name>"
```
`rm` deletes what git does not track. If git fails, stop and report it: files that were never committed cannot be recovered.

If `GIT=false`:
```bash
rm -rf -- "<ROOT>"
```

### 6. Confirm
Print: "Wiki '<name>' has been removed."

`[llm-wiki:remove] DONE`
