'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const WF = path.join(ROOT, '.github', 'workflows');

function allWorkflows() {
  return fs.readdirSync(WF).filter((n) => n.endsWith('.yml') || n.endsWith('.yaml')).sort();
}

function load(name) {
  return fs.readFileSync(path.join(WF, name), 'utf8');
}

test('item216 full matrix: every workflow avoids permissions: write-all', () => {
  const names = allWorkflows();
  assert.ok(names.length >= 10, `expected many workflows, got ${names.length}`);
  for (const name of names) {
    const body = load(name);
    assert.doesNotMatch(body, /permissions:\s*write-all/, name);
  }
});

test('item216 full matrix: no workflow grants contents+actions+packages write together at top level', () => {
  for (const name of allWorkflows()) {
    const body = load(name);
    assert.doesNotMatch(
      body,
      /(?<!#.*)permissions:\s*\n\s*contents:\s*write\s*\n\s*actions:\s*write\s*\n\s*packages:\s*write/,
      name
    );
  }
});

test('item217: production-neon / admin-cleanup pinned on mutation workflows when present', () => {
  const protect = load('protect-production-neon-branch.yml');
  assert.match(protect, /environment:\s*production-neon/);
  const del = load('ops-delete-named-neon-branches.yml');
  assert.match(del, /environment:\s*admin-cleanup/);
});

test('item214: apply-preview-migrations must not use production-neon environment', () => {
  const apply = load('apply-preview-migrations.yml');
  assert.doesNotMatch(apply, /environment:\s*production-neon/);
});
