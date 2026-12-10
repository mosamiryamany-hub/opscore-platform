'use strict';
/** Item 17 — transaction-scoped GUC proof and regression guard for session-scoped set_config. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { addedSitesSinceBase, scanText } = require('../scripts/lib/source-call-inventory');

const BACKEND = path.resolve(__dirname, '..');
const REPO = path.resolve(BACKEND, '..');
const SESSION_SCOPED = /set_config\s*\(\s*(['"])([^'"\n]+)\1\s*,\s*([^,]+?)\s*,\s*false\s*\)/gi;

test('item17: SET LOCAL tenant context cannot survive COMMIT or ROLLBACK', async (t) => {
  const D = process.env.OPSCORE_POOL_TEST_DATABASE_URL || process.env.DATABASE_URL || '';
  if (!D) { t.skip('live PostgreSQL required'); return; }
  const { Client } = require('pg');
  const c = new Client({ connectionString: D });
  await c.connect();
  try {
    await c.query('BEGIN');
    await c.query("SELECT set_config('app.tenant_id','org-alpha',true)");
    assert.equal((await c.query("SELECT current_setting('app.tenant_id',true) AS v")).rows[0].v, 'org-alpha');
    await c.query('COMMIT');
    assert.equal((await c.query("SELECT coalesce(current_setting('app.tenant_id',true),'') AS v")).rows[0].v, '');
    await c.query('BEGIN');
    await c.query("SELECT set_config('app.tenant_id','org-beta',true)");
    await c.query('ROLLBACK');
    assert.equal((await c.query("SELECT coalesce(current_setting('app.tenant_id',true),'') AS v")).rows[0].v, '');
  } finally { await c.end(); }
});

test('item17: no changed backend source adds a session-scoped set_config site', t => {
  const baseRef = process.env.OPSC_BASE_REF || (process.env.GITHUB_BASE_REF ? 'origin/' + process.env.GITHUB_BASE_REF : '');
  if (!baseRef) {
    if (process.env.CI) assert.fail('OPSC_BASE_REF or GITHUB_BASE_REF is required in CI');
    t.skip('PR merge-base comparison is available in CI');
    return;
  }
  const result = addedSitesSinceBase(REPO, baseRef, ['backend/src'], SESSION_SCOPED);
  assert.deepEqual(result.added, [], 'new session-scoped set_config sites require security review: ' + JSON.stringify(result.added));
  console.log('item17: compared ' + result.changedFiles.length + ' changed JS files against ' + result.base);
});

test('NEGATIVE: multiline set_config(..., false) is detected', () => {
  const source = [
    'await db.query("select set_config(',
    "  'app.tenant_id', $1, false)");"
  ].join('\n');
  assert.equal(scanText('leak.js', source, SESSION_SCOPED).length, 1);
});
