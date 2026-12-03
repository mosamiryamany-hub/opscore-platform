'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const DATABASE_URL = process.env.OPSCORE_POOL_TEST_DATABASE_URL || process.env.DATABASE_URL || '';

test('PgDatabase.withTenant rolls back failed handlers and reuses the same clean backend', async t => {
  if (!DATABASE_URL) {
    t.skip('OPSCORE_POOL_TEST_DATABASE_URL / DATABASE_URL not set — live PostgreSQL required');
    return;
  }

  process.env.OPSC_TENANT_CONTEXT_HMAC_KEY = crypto.randomBytes(32).toString('hex');
  process.env.OPSC_TENANT_CONTEXT_KEY_ID = 'pg-database-exception-test';

  const { createPostgresPool } = require('../src/adapters/postgres');
  const { PgDatabase } = require('../src/pg-database');
  const pool = createPostgresPool({ connectionString: DATABASE_URL, max: 1 });
  const db = new PgDatabase(pool);
  let originalBackendPid;

  try {
    await assert.rejects(
      () => db.withTenant(
        'tenant-pgdb-exception',
        async client => {
          const identity = await client.query('SELECT pg_backend_pid() AS backend_pid');
          originalBackendPid = Number(identity.rows[0].backend_pid);
          await client.query("SELECT set_config('app.tenant_id','tenant-pgdb-exception',false)");
          await client.query('BEGIN');
          // Force PostgreSQL into an aborted transaction before the handler exits.
          await client.query('SELECT 1 / 0');
        },
        { userId: 'user-pgdb', sessionId: 'session-pgdb' }
      ),
      /division by zero/i
    );

    const reused = await pool.connect();
    try {
      const state = await reused.query(
        "SELECT pg_backend_pid() AS backend_pid, NULLIF(current_setting('app.tenant_id', true), '') AS tenant_id, NULLIF(current_setting('app.organization_id', true), '') AS organization_id"
      );
      assert.equal(Number(state.rows[0].backend_pid), originalBackendPid,
        'the same pool backend must be reusable after rollback and cleanup');
      assert.equal(state.rows[0].tenant_id, null, 'tenant GUC must be cleared before pool reuse');
      assert.equal(state.rows[0].organization_id, null, 'organization GUC must be cleared before pool reuse');
    } finally {
      reused.release();
    }
  } finally {
    await pool.end();
  }
});
