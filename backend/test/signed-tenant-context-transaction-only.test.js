'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  createSignedRlsSessionContext,
  bindSignedRlsSessionContext,
  clearSignedRlsSessionContext
} = require('../src/signed-tenant-context');

const env = {
  OPSC_TENANT_CONTEXT_HMAC_KEY: 'ab'.repeat(32),
  OPSC_TENANT_CONTEXT_KEY_ID: 'transaction-only-test'
};

test('signed RLS assertions cannot be created without a PostgreSQL transaction identity', () => {
  assert.throws(() => createSignedRlsSessionContext({
    tenantId: 'tenant-a',
    userId: 'user-a',
    sessionId: 'session-a',
    backendPid: 4242,
    transactionId: null,
    requestId: 'request-a',
    env
  }), { code: 'TENANT_CONTEXT_TRANSACTION_REQUIRED' });
});

test('signed RLS helper binds only transaction-local context and confirms the same transaction', async () => {
  const calls = [];
  let payload = '';
  const client = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes('pg_stat_activity') || sql.includes('xact_start')) {
        return { rows: [{ in_txn: true, backend_pid: 4242 }] };
      }
      if (sql.includes('pg_current_xact_id()::text AS transaction_id')) {
        return { rows: [{ backend_pid: 4242, transaction_id: '7001', signed_payload: payload }] };
      }
      if (sql.includes('set_config')) payload = params[0] || '';
      return { rows: [] };
    }
  };

  const assertion = await bindSignedRlsSessionContext(client, {
    tenantId: 'tenant-a',
    userId: 'user-a',
    sessionId: 'session-a',
    requestId: 'request-a',
    env
  });

  assert.equal(assertion.transactionId, '7001');
  assert.match(assertion.payload, /"binding_scope":"transaction"/);
  const setLocal = calls.find(call => /set_config\('app\.signed_context_payload'/.test(call.sql));
  assert.ok(setLocal, 'expected transaction-local set_config bind');
  assert.match(setLocal.sql, /set_config\('app\.signed_context_payload',\$1,true\)/);
  assert.match(setLocal.sql, /set_config\('app\.signed_context_signature',\$2,true\)/);
  assert.equal(calls.some(call => /set_config\([^\n]*,false\)/.test(call.sql)), false);
});

test('signed RLS helper rejects an implicit per-statement transaction', async () => {
  const client = {
    async query(sql, params = []) {
      if (sql.includes('pg_stat_activity') || sql.includes('xact_start')) {
        return { rows: [{ in_txn: false, backend_pid: 4242 }] };
      }
      return { rows: [] };
    }
  };
  await assert.rejects(bindSignedRlsSessionContext(client, {
    tenantId: 'tenant-a',
    userId: 'user-a',
    sessionId: 'session-a',
    requestId: 'request-a',
    env
  }), { code: 'TENANT_CONTEXT_TRANSACTION_REQUIRED' });
});

test('legacy cleanup is transaction-local and never installs session-scoped tenant context', async () => {
  let sql = '';
  await clearSignedRlsSessionContext({ query: async value => { sql = value; return { rows: [] }; } });
  assert.match(sql, /set_config\('app\.tenant_id','',true\)/);
  assert.doesNotMatch(sql, /set_config\([^\n]*,false\)/);
});

test('anonymous auth identity can resolve once to a concrete auth principal, then only transition to that field session', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/pg-database-sync.js'), 'utf8');
  assert.match(source, /permittedAuthPrincipalResolution = prior\.accessMode === 'auth'[\s\S]*?!prior\.tenantId && !prior\.userId && !prior\.sessionId && !prior\.apiKeyRef[\s\S]*?Boolean\(next\.tenantId && next\.userId\)/);
  assert.match(source, /permittedAuthToField = prior\.accessMode === 'auth' && next\.accessMode === 'field'[\s\S]*?hasFieldPrincipal/);
  assert.match(source, /if \(!same && !permittedAuthPrincipalResolution && !permittedAuthToField\)/);
});
