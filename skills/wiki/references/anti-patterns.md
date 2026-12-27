# Anti-patterns — cross-cutting rules

These apply to every operation. Per-operation anti-patterns live inline in each operation's step instructions.

---

## DO NOT skip Pre-flight Setup

**Why it fails:** `preflight.sh` resolves plugin paths, detects the active wiki, sets capability flags, and prints the READY line you must reproduce. Without it, downstream steps reference unset variables and silently produce wrong results.

**Instead:** Run the preflight command from SKILL.md § Pre-flight — reproduce the READY line verbatim, then proceed. If the line ends with `FAIL`, stop and report it to the user.

---

## DO NOT write into `raw/` outside `raw/articles/`

**Why it fails:** `raw/attachments/` holds the original documents, and they are immutable. LLM-generated content written anywhere in `raw/` bypasses the ingest audit trail and corrupts the source record. The PreToolUse guard blocks Write/Edit everywhere in `raw/` except markdown files in `raw/articles/`.

**Instead:** Write all LLM-generated content to `wiki/`. `raw/articles/` is written only by `ingest` (extracted source text) and `compile` (the `compiled:` flag).

---

## DO NOT invoke bare `qmd` or bare `marp`

**Why it fails:** If `BUN_INSTALL` is set in the environment, bare `qmd` runs under Bun, which uses a SQLite build that cannot load `sqlite-vec`. Results are silently wrong or the command errors.

**Instead:** Always use `${QMD}` and `${MARP}` as defined in Pre-flight Setup. Both are set from the `DATA=<path>` value in the READY line.

---

## DO NOT skip the visible checkpoint lines

**Why it fails:** Checkpoint lines are the only real-time signal that a step ran. A missing line means a skipped step, which the user cannot detect until something downstream breaks.

The mandatory checkpoint is the preflight READY line — copy it character-for-character before any tool call. Each `operations/*.md` file specifies additional per-step `[llm-wiki:<op>] step=<N> ...` lines; print each one before moving to the next step.

**Instead:** Always copy the READY line character-for-character before proceeding. Print every checkpoint line specified in the operation file — they are short, machine-readable, and the only real-time signal that a step ran.

---

## DO NOT paraphrase or summarize the preflight READY line

**Why it fails:** Writing "Pre-flight passed, QMD_AVAILABLE=true" looks informative but loses the structured fields the user needs to verify — that the correct wiki was detected, the correct capability flags were set, and the correct plugin version is running. Paraphrasing hides mismatches.

**Instead:** Copy the READY line exactly as printed by `scripts/preflight.sh` — character for character, including all key=value pairs. Do not shorten, reword, or omit any part of it.

---

## DO NOT write scripts or temp files into `raw/articles/`

**Why it fails:** `raw/articles/` is for source documents only. Helper scripts and generated files written there corrupt the source archive, appear as uncompiled articles, and persist silently after the operation ends.

**Instead:** Write any temp or helper scripts to the **wiki root** (e.g. `<wiki-root>/fcom_extract.py`). Delete them immediately after use. Never leave generated artifacts in `raw/`.

---

## DO NOT install new packages or dependencies without explicit user approval

**Why it fails:** `pip install`, `npm install`, or any other package installation modifies the user's system state outside the wiki. Doing this to work around a missing tool is a scope violation — the prescribed toolchain is defined by the preflight READY line.

**Instead:** If a required tool is missing (e.g. `PDFTOTEXT=false`), report it to the user with the install instructions from `references/toolchain-by-os.md` and stop. Do not improvise an alternative toolchain.

---

## DO NOT proceed if Pre-flight returns FAIL or AMBIGUOUS

**Why it fails:** The operation cannot complete correctly without a resolved active wiki and a working toolchain at the required tier.

**Instead:** Report the full FAIL line to the user and stop. The line includes the fix (e.g., `fix="cd into one wiki, OR re-invoke with: /llm-wiki:wiki --wiki <name> <op>"`).
