'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const WF = path.join(ROOT, '.github', 'workflows');

const SENSITIVE = [
  'vercel-deploy.yml',
  'opscore-ci.yml',
  'protect-production-neon-branch.yml',
  'ops-set-production-hold.yml',
  'neon-prune-ephemeral-branches.yml',
  'apply-preview-migrations.yml',
  'enable-preview-proof-flag.yml',
  'ops-delete-named-neon-branches.yml',
  'diagnose-production-acceptance.yml'
];

function load(name) {
  const p = path.join(WF, name);
  if (!fs.existsSync(p)) return null;
  return fs.readFileSync(p, 'utf8');
}

test('item216 matrix: sensitive workflows exist and avoid permissions: write-all', () => {
  let seen = 0;
  for (const name of SENSITIVE) {
    const body = load(name);
    if (!body) continue;
    seen += 1;
    assert.doesNotMatch(body, /permissions:\s*write-all/);
    assert.doesNotMatch(body, /permissions:\s*\n\s*contents:\s*write\s*\n\s*actions:\s*write\s*\n\s*packages:\s*write/);
  }
  assert.ok(seen >= 5, `expected multiple sensitive workflows, saw ${seen}`);
});

test('item217 matrix: production mutation workflows pin GitHub Environment', () => {
  const protect = load('protect-production-neon-branch.yml');
  assert.ok(protect);
  assert.match(protect, /environment:\s*production-neon/);
  const hold = load('ops-set-production-hold.yml');
  if (hold) {
    // Hold changes are main-only workflow_dispatch with explicit authorization string.
    assert.match(hold, /I_AUTHORIZE_PRODUCTION_HOLD_CHANGE/);
    assert.match(hold, /workflow_dispatch/);
  }
  const del = load('ops-delete-named-neon-branches.yml');
  if (del) {
    assert.match(del, /environment:\s*admin-cleanup/);
  }
});

test('item214 matrix: preview migration workflow must not use production-neon environment', () => {
  const apply = load('apply-preview-migrations.yml');
  if (!apply) return;
  assert.doesNotMatch(apply, /environment:\s*production-neon/);
});
