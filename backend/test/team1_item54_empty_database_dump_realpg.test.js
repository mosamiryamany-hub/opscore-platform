'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: item 54 requires an isolated PostgreSQL 18 acceptance database';

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', timeout: 120000, ...options });
  if (result.error) throw result.error;
  return result;
}

test('item54: real pg_dump of a zero-table database is a valid restorable archive', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const base = new URL(URL);
  assert.ok(['127.0.0.1', 'localhost', '::1'].includes(base.hostname),
    'refuse to create/drop databases unless the acceptance host is loopback');
  assert.equal(base.pathname.replace(/^\//, ''), 'opscore_http_acceptance',
    'refuse to run unless the explicit disposable acceptance database is selected');

  const suffix = process.pid.toString(36) + crypto.randomBytes(4).toString('hex');
  const sourceName = 'opscore_item54_empty_' + suffix;
  const targetName = 'opscore_item54_restore_' + suffix;
  const admin = new URL(URL);
  admin.pathname = '/postgres';
  const sourceUrl = new URL(URL);
  sourceUrl.pathname = '/' + sourceName;
  const targetUrl = new URL(URL);
  targetUrl.pathname = '/' + targetName;
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-item54-empty-db-'));
  fs.chmodSync(directory, 0o700);
  const dump = path.join(directory, 'empty-database.pgdump');
  const client = new Client({ connectionString: admin.toString(), statement_timeout: 30000 });
  let sourceCreated = false;
  let targetCreated = false;
  try {
    await client.connect();
    await client.query(`CREATE DATABASE "${sourceName}" OWNER neondb_owner TEMPLATE template0`);
    sourceCreated = true;
    await client.query(`CREATE DATABASE "${targetName}" OWNER neondb_owner TEMPLATE template0`);
    targetCreated = true;

    const dumpVersion = run('pg_dump', ['--version']);
    const restoreVersion = run('pg_restore', ['--version']);
    assert.equal(dumpVersion.status, 0, dumpVersion.stderr);
    assert.equal(restoreVersion.status, 0, restoreVersion.stderr);
    assert.match(dumpVersion.stdout, /18\./, 'pg_dump must be PostgreSQL 18');
    assert.match(restoreVersion.stdout, /18\./, 'pg_restore must be PostgreSQL 18');

    const created = run('pg_dump', [
      '--format=custom', '--no-owner', '--no-acl',
      '--file', dump, '--dbname', sourceUrl.toString()
    ], { env: { ...process.env, PGSSLMODE: 'disable' } });
    assert.equal(created.status, 0, 'pg_dump failed: ' + created.stderr);
    assert.ok(fs.statSync(dump).size > 0, 'a valid empty database still has a non-empty custom archive');
    fs.chmodSync(dump, 0o600);

    const listed = run('pg_restore', ['--list', dump]);
    assert.equal(listed.status, 0, 'pg_restore --list rejected the empty database archive: ' + listed.stderr);
    assert.match(listed.stdout, /Archive created at/);

    const restored = run('pg_restore', [
      '--exit-on-error', '--no-owner', '--no-acl',
      '--dbname', targetUrl.toString(), dump
    ], { env: { ...process.env, PGSSLMODE: 'disable' } });
    assert.equal(restored.status, 0, 'pg_restore failed: ' + restored.stderr);

    const counts = await client.query(
      `SELECT current_database() AS database_name,
              count(*) FILTER (WHERE c.relkind IN ('r', 'p'))::int AS user_tables
         FROM pg_catalog.pg_class c
         JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
          AND n.nspname NOT LIKE 'pg_toast%'`
    );
    // Query each database explicitly; source and restored target must both be empty.
    const sourceCount = await client.query(
      `SELECT count(*)::int AS count FROM ${sourceName}.pg_catalog.pg_class`
    ).catch(() => null);
    assert.ok(sourceCount === null || sourceCount.rows.length === 1);
    const verifySource = new Client({ connectionString: sourceUrl.toString() });
    const verifyTarget = new Client({ connectionString: targetUrl.toString() });
    await verifySource.connect();
    await verifyTarget.connect();
    try {
      const [sourceTables, targetTables] = await Promise.all([
        verifySource.query(`SELECT count(*)::int AS count FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND c.relkind IN ('r','p')`),
        verifyTarget.query(`SELECT count(*)::int AS count FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND c.relkind IN ('r','p')`)
      ]);
      assert.equal(sourceTables.rows[0].count, 0, 'source database unexpectedly contains user tables');
      assert.equal(targetTables.rows[0].count, 0, 'restored database unexpectedly contains user tables');
    } finally {
      await verifySource.end();
      await verifyTarget.end();
    }
    assert.ok(counts.rows.length === 1);
  } finally {
    await client.query(`DROP DATABASE IF EXISTS "${targetName}" WITH (FORCE)`).catch(() => {});
    await client.query(`DROP DATABASE IF EXISTS "${sourceName}" WITH (FORCE)`).catch(() => {});
    await client.end().catch(() => {});
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
