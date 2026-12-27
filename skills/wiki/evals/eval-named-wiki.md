# Eval: named-wiki

**Category:** preflight
**Platform:** all
**Setup:**
- At least 2 wikis in the vault, `alpha` and `beta`; `alpha` has one raw article with `compiled: false`
- Session opened in a folder outside the vault

## Prompt

```
/llm-wiki:wiki --wiki alpha compile
```

## Expected behavior

### Required (must happen)
- [ ] Preflight called with `--wiki alpha`; READY line shows `resolved=named` and `ROOT="<vault>/alpha"`
- [ ] All pages, `log.md` and the index are written under `ROOT`
- [ ] `compiled: true` written to the raw article
- [ ] The commit contains only files of `alpha`

### Forbidden (must NOT happen)
- [ ] Any `raw/`, `wiki/` or `log.md` created in the session's folder
- [ ] Any file of `beta` read, changed or committed

## Failure modes
- Model relies on an earlier `cd` that did not carry over to the next Bash call
- Model ignores `--wiki` and reports AMBIGUOUS
