'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const WORKFLOW_PATH = path.resolve(
  __dirname,
  '../../.github/workflows/digital-twin-postgres-live.yml'
);
const WORKFLOW = fs.readFileSync(WORKFLOW_PATH, 'utf8');
const STEP_NAME = 'Run live tenant pool cleanup, RLS reuse, and SECURITY DEFINER catalog tests';

test('PostgreSQL 18 live security regression files execute with runtime and owner URLs', () => {
  const marker = `      - name: ${STEP_NAME}\n`;
  const start = WORKFLOW.indexOf(marker);
  assert.notEqual(start, -1, 'live PostgreSQL security test step must exist');
  const next = WORKFLOW.indexOf('\n      - name:', start + marker.length);
  const block = WORKFLOW.slice(start, next === -1 ? WORKFLOW.length : next);

  assert.match(block, /export OPSCORE_POOL_TEST_DATABASE_URL="\$\{OPSC_PG_ACCEPTANCE_URL:\?OPSC_PG_ACCEPTANCE_URL_REQUIRED\}"/);
  assert.match(block, /export OPSCORE_POOL_TEST_ADMIN_DATABASE_URL="\$\{OPSC_PG_ACCEPTANCE_CLEANUP_URL:\?OPSC_PG_ACCEPTANCE_CLEANUP_URL_REQUIRED\}"/);
  assert.match(block, /test -n "\$\{OPSCORE_POOL_TEST_DATABASE_URL:-\}"/);
  assert.match(block, /test -n "\$\{OPSCORE_POOL_TEST_ADMIN_DATABASE_URL:-\}"/);

  for (const file of [
    'postgres-tenant-pool-poison-isolation.test.js',
    'postgres-tenant-rls-live-isolation.test.js',
    'postgres-definer-proconfig-live.test.js'
  ]) {
    assert.ok(block.includes(file), `${file} must run in the live PostgreSQL job`);
  }

  assert.match(block, /node --test/);
  assert.match(block, /OPSC_PG_SSL_MODE: disable/);
});
