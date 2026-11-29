#!/usr/bin/env node
// Self-check for guards.mjs:  node scripts/guards.test.mjs
// Builds a throwaway wiki fixture and asserts each guard blocks/allows correctly.

import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const GUARDS = join(dirname(fileURLToPath(import.meta.url)), 'guards.mjs');
const root = mkdtempSync(join(tmpdir(), 'llm-wiki-test-'));

for (const d of ['raw', 'raw/articles', 'raw/attachments', 'wiki', 'scripts']) mkdirSync(join(root, d));
writeFileSync(join(root, 'CLAUDE.md'), '');
writeFileSync(join(root, 'scripts', 'preflight.sh'), '');

// Runs the guard; returns its exit code (2 = blocked).
function run(mode, filePath, payload = (p) => ({ tool_input: { file_path: p } })) {
  try {
    execFileSync('node', [GUARDS, mode], {
      input: JSON.stringify(payload(filePath)),
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return 0;
  } catch (e) {
    return e.status;
  }
}

// Same call, but returns what the agent actually receives on a block.
function blockText(mode, filePath) {
  try {
    execFileSync('node', [GUARDS, mode], {
      input: JSON.stringify({ tool_input: { file_path: filePath } }),
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    return '';
  } catch (e) {
    return String(e.stderr);
  }
}

const p = (...s) => join(root, ...s);
const setStamp = (secondsAgo) =>
  writeFileSync(join(root, '.preflight-ok'), String(Math.floor(Date.now() / 1000) - secondsAgo));

// ── write: raw/ is immutable ──────────────────────────────────────────────────
assert.equal(run('write', p('raw', 'a.md')), 2, 'write to raw/ root must block');
assert.equal(run('write', p('raw', 'deep', 'a.md')), 2, 'nested raw/ must block');
assert.equal(run('write', p('raw', 'attachments', 'a.pdf')), 2, 'original documents must block');
assert.equal(run('write', p('raw', 'attachments', 'a.md')), 2, 'any file in attachments/ must block');

// raw/articles/ takes ingested markdown only. ingest saves sources here and
// compile flips their compiled: flag; blocking it (as 3.13.0 did) broke ingest.
assert.equal(run('write', p('raw', 'articles', 'a.md')), 0, 'ingest article must allow');
assert.equal(run('write', p('raw', 'articles', 'fcom', 'ch1.md')), 0, 'per-document subfolder must allow');
assert.equal(run('write', p('raw', 'articles', 'extract.py')), 2, 'helper script in articles/ must block');
assert.equal(run('write', p('raw', 'articles', 'meta.json')), 2, 'non-markdown in articles/ must block');

// The bug this file exists for: the old guards took a python3 branch that failed
// silently on Windows, so every payload fell through as "allow".
assert.equal(
  run('write', p('raw', 'a.md'), (f) => ({ file_path: f })), 2,
  'flat payload must block too',
);

// ── write: wiki/ needs a fresh preflight sentinel ─────────────────────────────
assert.equal(run('write', p('wiki', 'a.md')), 2, 'no sentinel must block');
setStamp(999999);
assert.equal(run('write', p('wiki', 'a.md')), 2, 'stale sentinel must block');
setStamp(10);
assert.equal(run('write', p('wiki', 'a.md')), 0, 'fresh sentinel must allow');

// ── read: binary docs in raw/ only ────────────────────────────────────────────
assert.equal(run('read', p('raw', 'a.pdf')), 2, 'pdf in raw/ must block');
assert.equal(run('read', p('raw', 'a.PDF')), 2, 'extension check is case-insensitive');
assert.equal(run('read', p('raw', 'a.md')), 0, 'text in raw/ must allow');
assert.equal(run('read', p('wiki', 'a.pdf')), 0, 'pdf outside raw/ must allow');

// ── a block must reach the agent, not just stop the call ──────────────────────
// Exit 2 alone is not enough: Claude Code only relays stderr back to the model,
// so guidance written to stdout is dropped and the block reads as an empty error.
assert.match(blockText('write', p('raw', 'a.md')), /immutable/, 'raw/ block must explain itself');
assert.match(blockText('write', p('raw', 'articles', 'x.py')), /wiki root/, 'script block must say where helpers go');
assert.match(blockText('read', p('raw', 'a.pdf')), /pdftotext/, 'read block must name the tool to use');

// ── never guard outside a wiki ────────────────────────────────────────────────
assert.equal(run('write', join(tmpdir(), 'raw', 'a.md')), 0, 'raw/ outside a wiki must allow');
assert.equal(run('write', p('wiki', 'a.md'), () => ({})), 0, 'payload with no path must allow');

rmSync(root, { recursive: true, force: true });
console.log('ok — all guard checks passed');
