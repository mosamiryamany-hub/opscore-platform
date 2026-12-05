'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PgDatabase } = require('../src/pg-database');

test('PgDatabase refuses tenant query methods without an active signed tenant client', async () => {
  const calls = [];
  const pool = {
    async query(sql, params) {
      calls.push({ sql, params });
      return { rows: [{ database: 'ops_test', server_version: 'PostgreSQL 18.7' }], rowCount: 1 };
    },
    async end() {}
  };
  const db = new PgDatabase(pool);

  await assert.rejects(db.exec('SELECT 1'), { code: 'TENANT_SIGNED_CONTEXT_REQUIRED' });
  await assert.rejects(db.run('SELECT 1'), { code: 'TENANT_SIGNED_CONTEXT_REQUIRED' });
  await assert.rejects(db.get('SELECT 1'), { code: 'TENANT_SIGNED_CONTEXT_REQUIRED' });
  await assert.rejects(db.all('SELECT 1'), { code: 'TENANT_SIGNED_CONTEXT_REQUIRED' });
  assert.throws(() => db.prepare('SELECT 1').get(), /PG_CLIENT_REQUIRED/);
  assert.equal(calls.length, 0, 'NAKED_TENANT_QUERY_REACHED_POOL');

  const health = await db.ping();
  assert.equal(health.database, 'ops_test');
  assert.equal(calls.length, 1, 'ONLY_EXPLICIT_HEALTH_PROBE_MAY_USE_NAKED_POOL_QUERY');
});

test('legacy one-shot bridge refuses unscoped SQL and exposes only a metadata ping', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/pg-oneshot.js'), 'utf8');
  assert.match(source, /if \(type === 'ping'\)/);
  assert.match(source, /UNSCOPED_QUERY_REJECTED/);
  assert.doesNotMatch(source, /pool\.query\(prepareSql/);
  assert.doesNotMatch(source, /const \{ type, sql, params \}/);
});
