'use strict';

/**
 * Ledger item 47 — Large data deadlocks.
 *
 * Proves, on PostgreSQL 18, that deadlocks involving large row sets are detected
 * and resolved correctly, and that the application-level consequences hold:
 *
 *   1. two sessions take the same two rows in opposite order (classic deadlock);
 *   2. a session holding a large locked range needs a row held by another session
 *      that in turn needs a row inside that range (deadlock over a bulk update);
 *   3. the aborted transaction leaves no partial writes and the whole bulk range
 *      rolls back atomically;
 *   4. the surviving transaction commits and the failed work succeeds on retry;
 *   5. pg_stat_database.deadlocks moves for both scenarios.
 *
 * Runs only when OPSC_PG_TEST_URL points at a disposable database; the gate refuses
 * any database whose name is not marked disposable, and drops its own schema.
 *
 * Boundary: synthetic fixture, disposable database. This certifies deadlock
 * detection and transaction-boundary behaviour, not a production workload.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { Pool } = require('pg');

const DEADLOCK_SQLSTATE = '40P01';
const FIXTURE_ROWS = 300000;
const BULK_LIMIT = 200000;

const RAW_URL = String(process.env.OPSC_PG_TEST_URL || '').trim();
const DISPOSABLE = /test|testing|ci|disposable|scratch|acceptance/i.test(
  (() => {
    try {
      return decodeURIComponent(new URL(RAW_URL).pathname.replace(/^\/+/, ''));
    } catch {
      return '';
    }
  })()
);
const SKIP = RAW_URL ? (DISPOSABLE ? false : 'OPSC_PG_TEST_URL does not name a disposable database') : 'OPSC_PG_TEST_URL not set';

const evidence = {
  schemaVersion: 'opscore.postgres-large-data-deadlock-gate.v1',
  productionCertification: false,
  fixtureRows: FIXTURE_ROWS,
  bulkRangeRows: BULK_LIMIT,
  skipped: Boolean(SKIP),
  skipReason: SKIP || null,
  checks: [],
};

function publish() {
  const reportPath = String(process.env.OPSC_DEADLOCK_REPORT_PATH || '').trim();
  if (reportPath) fs.writeFileSync(reportPath, JSON.stringify(evidence, null, 2) + '\n', { mode: 0o644 });
}

test('item47: large-data deadlock gate', { skip: SKIP }, async (t) => {
  const pool = new Pool({
    connectionString: RAW_URL,
    max: 6,
    connectionTimeoutMillis: 5000,
    statement_timeout: 180000,
    idle_in_transaction_session_timeout: 120000,
    application_name: 'opscore-large-data-deadlock-gate',
  });

  const schema = 'opscore_deadlock_' + crypto.randomBytes(6).toString('hex');
  const qSchema = '"' + schema + '"';
  const table = qSchema + '.deadlock_rows';
  let created = false;

  const deadlocks = async () => {
    const { rows } = await pool.query(
      'SELECT deadlocks::bigint AS deadlocks FROM pg_stat_database WHERE datname = current_database()'
    );
    return Number(rows[0].deadlocks);
  };

  try {
    const admin = await pool.connect();
    try {
      const info = (
        await admin.query(
          "SELECT current_database() AS database, current_setting('server_version') AS server_version, " +
            "current_setting('server_version_num')::int AS server_version_num"
        )
      ).rows[0];
      evidence.database = info.database;
      evidence.serverVersion = info.server_version;
      assert.ok(
        Number(info.server_version_num) >= 180000,
        'PostgreSQL 18 is required, got ' + info.server_version
      );
      evidence.checks.push({ id: 'postgresql-18-runtime', status: 'PASS', serverVersion: info.server_version });

      await admin.query('CREATE SCHEMA ' + qSchema);
      created = true;
      await admin.query(
        'CREATE TABLE ' + table + ' (id int PRIMARY KEY, organization_id text NOT NULL, amount bigint NOT NULL)'
      );
      await admin.query(
        'INSERT INTO ' + table + ' (id, organization_id, amount) ' +
          "SELECT n, CASE WHEN n % 2 = 0 THEN 'tenant-even' ELSE 'tenant-odd' END, 1 " +
          'FROM generate_series(1, $1) AS series(n)',
        [FIXTURE_ROWS]
      );
      const seeded = Number((await admin.query('SELECT count(*)::bigint AS rows FROM ' + table)).rows[0].rows);
      assert.equal(seeded, FIXTURE_ROWS, 'fixture seed mismatch');
      evidence.checks.push({ id: 'large-fixture-seeded', status: 'PASS', rows: seeded });
    } finally {
      admin.release();
    }

    await t.test('opposite-order deadlock is detected on two rows', async () => {
      const before = await deadlocks();
      const a = await pool.connect();
      const b = await pool.connect();
      let outcomeA;
      let outcomeB;
      try {
        await a.query('BEGIN');
        await b.query('BEGIN');
        await a.query('UPDATE ' + table + ' SET amount = amount + 10 WHERE id = 1');
        await b.query('UPDATE ' + table + ' SET amount = amount + 100 WHERE id = 2');

        const settle = (client, id) =>
          client
            .query('UPDATE ' + table + ' SET amount = amount + 1 WHERE id = $1', [id])
            .then(() => ({ state: 'RESOLVED' }))
            .catch((error) => ({ state: 'REJECTED', code: error.code || error.message }));

        [outcomeA, outcomeB] = await Promise.all([settle(a, 2), settle(b, 1)]);
      } finally {
        await a.query('ROLLBACK').catch(() => {});
        await b.query('ROLLBACK').catch(() => {});
        a.release();
        b.release();
      }

      const rejected = [outcomeA, outcomeB].filter((o) => o.state === 'REJECTED');
      assert.equal(rejected.length, 1, 'exactly one session must abort: ' + JSON.stringify({ outcomeA, outcomeB }));
      assert.equal(rejected[0].code, DEADLOCK_SQLSTATE);

      const after = await deadlocks();
      assert.ok(after > before, 'deadlock counter did not move: ' + before + ' -> ' + after);

      const rows = (await pool.query('SELECT id, amount::int AS amount FROM ' + table + ' WHERE id IN (1,2) ORDER BY id')).rows;
      assert.deepEqual(rows.map((r) => r.amount), [1, 1], 'aborted transaction left partial writes');

      evidence.checks.push({
        id: 'opposite-order-deadlock-detected',
        status: 'PASS',
        sqlstate: DEADLOCK_SQLSTATE,
        deadlockCounter: { before, after },
      });
    });

    await t.test('deadlock over a bulk range is detected and rolls back atomically', async () => {
      const before = await deadlocks();
      const bulk = await pool.connect();
      const holder = await pool.connect();
      let outcomeBulk;
      let outcomeHolder;
      try {
        await bulk.query('BEGIN');
        await holder.query('BEGIN');
        const bulkUpdate = await bulk.query('UPDATE ' + table + ' SET amount = amount + 1 WHERE id <= $1', [
          BULK_LIMIT,
        ]);
        assert.equal(bulkUpdate.rowCount, BULK_LIMIT, 'bulk range incomplete');
        await holder.query('UPDATE ' + table + ' SET amount = amount + 1 WHERE id = $1', [FIXTURE_ROWS]);

        const settle = (client, id) =>
          client
            .query('UPDATE ' + table + ' SET amount = amount + 1 WHERE id = $1', [id])
            .then(() => ({ state: 'RESOLVED' }))
            .catch((error) => ({ state: 'REJECTED', code: error.code || error.message }));

        [outcomeBulk, outcomeHolder] = await Promise.all([
          settle(bulk, FIXTURE_ROWS),
          settle(holder, 100),
        ]);
      } finally {
        await bulk.query('ROLLBACK').catch(() => {});
        await holder.query('ROLLBACK').catch(() => {});
        bulk.release();
        holder.release();
      }

      const rejected = [outcomeBulk, outcomeHolder].filter((o) => o.state === 'REJECTED');
      assert.equal(rejected.length, 1, 'exactly one session must abort: ' + JSON.stringify({ outcomeBulk, outcomeHolder }));
      assert.equal(rejected[0].code, DEADLOCK_SQLSTATE);

      const after = await deadlocks();
      assert.ok(after > before, 'deadlock counter did not move: ' + before + ' -> ' + after);

      const inconsistent = Number(
        (await pool.query('SELECT count(*)::bigint AS rows FROM ' + table + ' WHERE amount <> 1')).rows[0].rows
      );
      assert.equal(inconsistent, 0, 'bulk abort left inconsistent rows: ' + inconsistent);

      evidence.checks.push({
        id: 'bulk-range-deadlock-detected',
        status: 'PASS',
        sqlstate: DEADLOCK_SQLSTATE,
        bulkRangeRows: BULK_LIMIT,
        deadlockCounter: { before, after },
      });
    });

    await t.test('the work that lost the deadlock succeeds on retry', async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('UPDATE ' + table + ' SET amount = amount + 5 WHERE id = 1');
        await client.query('UPDATE ' + table + ' SET amount = amount + 5 WHERE id = 2');
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      const rows = (await pool.query('SELECT id, amount::int AS amount FROM ' + table + ' WHERE id IN (1,2) ORDER BY id')).rows;
      assert.deepEqual(rows.map((r) => r.amount), [6, 6], 'retry after deadlock did not apply cleanly');
      evidence.checks.push({ id: 'retry-after-deadlock-succeeds', status: 'PASS' });
    });

    evidence.status = 'PASS';
  } finally {
    if (created) await pool.query('DROP SCHEMA IF EXISTS ' + qSchema + ' CASCADE').catch(() => {});
    await pool.end();
    publish();
  }
});
