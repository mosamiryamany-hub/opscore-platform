'use strict';
/** Item 17 — transaction-scoped GUC proof and regression guard for session-scoped set_config. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { addedSitesSinceBase, scanText } = require('../scripts/lib/source-call-inventory');
const { inventorySessionScopedSites } = require('../scripts/lib/session-guc-inventory');
const PG_SYNC_WORKER = require('node:fs').readFileSync(path.join(BACKEND, 'src', 'pg-sync-worker.js'), 'utf8');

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

test('item17: the complete session-scoped cleanup inventory is frozen and reviewed', () => {
  const actual = inventorySessionScopedSites(BACKEND)
    .map(site => site.file + '|' + site.guc + '|' + site.call)
    .sort();
  const expected = [
    "adapters/postgres.js|app.signed_context_payload|set_config('app.signed_context_payload','',false)",
    "adapters/postgres.js|app.signed_context_signature|set_config('app.signed_context_signature','',false)",
    "adapters/postgres.js|app.signed_context_request_id|set_config('app.signed_context_request_id','',false)",
    "adapters/postgres.js|app.tenant_id|set_config('app.tenant_id','',false)",
    "adapters/postgres.js|app.current_tenant_id|set_config('app.current_tenant_id','',false)",
    "adapters/postgres.js|app.organization_id|set_config('app.organization_id','',false)",
    "adapters/postgres.js|app.user_id|set_config('app.user_id','',false)",
    "adapters/postgres.js|app.access_mode|set_config('app.access_mode','',false)",
    "postgres-runtime.js|app.tenant_id|set_config('app.tenant_id','',false)",
    "postgres-runtime.js|app.user_id|set_config('app.user_id','',false)",
    "postgres-runtime.js|app.access_mode|set_config('app.access_mode','',false)",
    "postgres-runtime.js|app.signed_context_payload|set_config('app.signed_context_payload','',false)",
    "postgres-runtime.js|app.signed_context_signature|set_config('app.signed_context_signature','',false)",

    "sql/postgres/041_access_mode_guc_hardening.sql|app.access_mode|set_config('app.access_mode', '', false)",
    "sql/postgres/041_access_mode_guc_hardening.sql|app.tenant_id|set_config('app.tenant_id', '', false)",
    "sql/postgres/041_access_mode_guc_hardening.sql|app.current_tenant_id|set_config('app.current_tenant_id', '', false)",
    "sql/postgres/041_access_mode_guc_hardening.sql|app.organization_id|set_config('app.organization_id', '', false)",
    "sql/postgres/041_access_mode_guc_hardening.sql|app.user_id|set_config('app.user_id', '', false)",
  ].sort();
  assert.deepEqual(actual, expected);
});

test('item17: pg-sync-worker binds all signed tenant GUCs transaction-locally', () => {
  const start = PG_SYNC_WORKER.indexOf('const isLocal = true;');
  const end = PG_SYNC_WORKER.indexOf('session.signedSessionRequestId = requestId;', start);
  assert.ok(start >= 0 && end > start, 'signed tenant binding block is present');
  const block = PG_SYNC_WORKER.slice(start, end);
  assert.match(block, /const isLocal = true;/);
  assert.match(block, /set_config\('app\.signed_context_payload',\$1,\$4\)/);
  assert.match(block, /\[payload, signature, requestId, isLocal,/);
  assert.doesNotMatch(block, /const isLocal = false/);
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
  const source = `await db.query("select set_config(
  'app.tenant_id', $1, false)")`;
  assert.equal(scanText('leak.js', source, SESSION_SCOPED).length, 1);
});
