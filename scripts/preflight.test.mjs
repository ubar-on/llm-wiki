#!/usr/bin/env node
// Self-check for preflight.sh:  node scripts/preflight.test.mjs
// Builds a throwaway vault and asserts how each invocation resolves the wiki.

import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN = dirname(dirname(fileURLToPath(import.meta.url)));
const PREFLIGHT = join(PLUGIN, 'scripts', 'preflight.sh');
const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'llm-wiki-test-')));
const vault = join(tmp, 'my vault'); // the space is deliberate
const elsewhere = join(tmp, 'elsewhere');
mkdirSync(elsewhere);

function addWiki(name) {
  const root = join(vault, 'wikis', name);
  mkdirSync(join(root, 'wiki'), { recursive: true });
  writeFileSync(join(root, 'CLAUDE.md'), '');
  return root;
}

function run(cwd, args, env = {}) {
  const r = spawnSync('bash', [PREFLIGHT, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, HOME: tmp, LLM_WIKI_VAULT: vault, LLM_WIKI_SUBDIR: 'wikis', CLAUDE_PLUGIN_ROOT: '', ...env },
  });
  const lines = r.stdout.trim().split('\n');
  assert.equal(lines.length, 1, `exactly one stdout line for ${args}: ${r.stdout}`);
  return { status: r.status, line: lines[0] };
}

function ready(r, ...parts) {
  assert.equal(r.status, 0, r.line);
  assert.match(r.line, / READY$/);
  for (const p of parts) assert.ok(r.line.includes(p), `missing ${p} in: ${r.line}`);
}

function fails(r, ...parts) {
  assert.equal(r.status, 1, r.line);
  assert.match(r.line, / FAIL$/);
  for (const p of parts) assert.ok(r.line.includes(p), `missing ${p} in: ${r.line}`);
}

try {
  // ── first init: no vault, no wiki ──────────────────────────────────────────
  fails(run(elsewhere, []), 'wiki=NONE');
  const fresh = join(vault, 'wikis', 'fresh');
  ready(run(elsewhere, ['--init', 'fresh']), 'wiki=fresh', 'resolved=init', `ROOT="${fresh}"`);
  assert.ok(!existsSync(fresh), '--init must not create anything');

  const alpha = addWiki('alpha');
  const beta = addWiki('beta');
  fails(run(elsewhere, ['--init', 'alpha']), 'wiki=EXISTS');

  // ── walk-up from inside a wiki ─────────────────────────────────────────────
  mkdirSync(join(alpha, 'raw', 'articles'), { recursive: true });
  ready(run(join(alpha, 'raw', 'articles'), []),
    'wiki=alpha', 'resolved=walked-up(2)', `ROOT="${alpha}"`, `PLUGIN="${PLUGIN}"`);

  // ── --wiki from anywhere, and it beats the current folder ──────────────────
  fails(run(elsewhere, []), 'wiki=AMBIGUOUS', 'candidates=[alpha,beta]');
  ready(run(elsewhere, ['--wiki', 'beta']), 'wiki=beta', 'resolved=named', `ROOT="${beta}"`);
  assert.ok(existsSync(join(beta, '.preflight-ok')), '--wiki must satisfy the write guard');
  ready(run(alpha, ['--wiki=beta']), 'wiki=beta', `ROOT="${beta}"`);

  // ── bad arguments ──────────────────────────────────────────────────────────
  fails(run(elsewhere, ['--wiki', 'gamma']), 'wiki=NOT_FOUND', 'candidates=[alpha,beta]');
  for (const flag of ['--wiki', '--init']) {
    fails(run(elsewhere, [flag]), 'wiki=BAD_ARGS');
    for (const bad of ['', '.', '..', '../beta', 'a/b', 'a\\b', '-x']) {
      fails(run(elsewhere, [flag, bad]), 'wiki=BAD_ARGS');
    }
  }
  fails(run(alpha, ['--wikki', 'beta']), 'wiki=BAD_ARGS');

  // ── version comes from this copy of the plugin, whatever the environment ───
  ready(run(alpha, [], { CLAUDE_PLUGIN_ROOT: '/nonexistent' }), `PLUGIN="${PLUGIN}"`);
  assert.ok(!run(alpha, [], { CLAUDE_PLUGIN_ROOT: '/nonexistent' }).line.includes('SKILL_VERSION=unknown'));

  console.log('ok — all preflight checks passed');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
