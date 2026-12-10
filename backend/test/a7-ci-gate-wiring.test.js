'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO = path.resolve(__dirname, '..', '..');
const WORKFLOW = path.join(REPO, '.github', 'workflows', 'a7-security-definer.yml');
const AUDIT = path.join(REPO, 'backend', 'scripts', 'audit-security-definer.js');

test('item25: A7 strict gate runs independently on every pull request and main push', () => {
  const source = fs.readFileSync(WORKFLOW, 'utf8');
  assert.match(source, /^on:\n  pull_request:\s*$/m);
  assert.match(source, /^  push:\n    branches: \[main\]/m);
  assert.match(source, /audit-security-definer\.js --strict --json/);
  assert.match(source, /persist-credentials:\s*false/);
  const start = source.indexOf('  closure-gates:');
  assert.notEqual(start, -1, 'dedicated closure gate job missing');
  const job = source.slice(start);
  assert.doesNotMatch(job, /^    if:/m);
  assert.doesNotMatch(job, /^        continue-on-error:\s*true/m);
});

test('item25: strict audit rejects an empty scan target', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-a7-empty-'));
  try {
    const result = spawnSync(process.execPath, [AUDIT, '--strict', '--json', dir], { cwd: REPO, encoding: 'utf8' });
    assert.equal(result.status, 1, result.stdout + result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.verdict, 'NO_DEFINITIONS_FOUND');
    assert.equal(report.definitions, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('item25: strict audit accepts a pinned SECURITY DEFINER definition', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-a7-pinned-'));
  try {
    fs.writeFileSync(path.join(dir, 'safe.sql'), [
      'CREATE OR REPLACE FUNCTION public.a7_test()', 'RETURNS integer', 'LANGUAGE sql',
      'SECURITY DEFINER', 'SET search_path = pg_catalog, public', 'AS $$ SELECT 1 $$;'
    ].join('\n'));
    const result = spawnSync(process.execPath, [AUDIT, '--strict', '--json', dir], { cwd: REPO, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.definitions, 1);
    assert.equal(report.searchPathPinned, 1);
    assert.equal(report.unpinned, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
