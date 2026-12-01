'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { acquireTenantClient, releaseTenantClient } = require('../src/adapters/postgres');

// The release path is an ordered contract, not a single statement:
//   1. explicit GUC wipe (all tenant GUCs cleared to '')
//   2. RESET ALL
//   3. residual GUC probe (app.tenant_id / app.organization_id must be empty)
//   4. release() to pool only when the probe proves the session is clean
// Any failure in 1-3 destroys the connection instead of recycling it.
const EXPLICIT_GUC_CLEAR_MARKERS = [
  "set_config('app.signed_context_payload','',false)",
  "set_config('app.signed_context_signature','',false)",
  "set_config('app.signed_context_request_id','',false)",
  "set_config('app.tenant_id','',false)",
  "set_config('app.current_tenant_id','',false)",
  "set_config('app.organization_id','',false)",
  "set_config('app.user_id','',false)",
  "set_config('app.access_mode','',false)"
];
const RESIDUAL_PROBE_MARKERS = [
  "current_setting('app.tenant_id', true)",
  "current_setting('app.organization_id', true)"
];

test('PostgreSQL tenant client signs a backend-bound field session before returning the connection', async () => {
  const previousKey = process.env.OPSC_TENANT_CONTEXT_HMAC_KEY;
  const previousKeyId = process.env.OPSC_TENANT_CONTEXT_KEY_ID;
  process.env.OPSC_TENANT_CONTEXT_HMAC_KEY = 'cd'.repeat(32);
  process.env.OPSC_TENANT_CONTEXT_KEY_ID = 'adapter-contract-key';
  const calls = [];
  const client = {
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (sql === 'SELECT pg_backend_pid() AS backend_pid') return { rows: [{ backend_pid: 4242 }] };
      return { rows: [] };
    },
    release: () => {}
  };
  const pool = { connect: async () => client };
  try {
    const acquired = await acquireTenantClient(pool, 'org_contract_test', {
      userId: 'user_contract_test',
      sessionId: 'session_contract_test'
    });
    assert.equal(acquired, client);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].sql, 'SELECT pg_backend_pid() AS backend_pid');
    assert.match(calls[1].sql, /set_config\('app\.signed_context_payload',\$1,false\)/);
    assert.match(calls[1].sql, /set_config\('app\.signed_context_signature',\$2,false\)/);
    assert.match(calls[1].sql, /set_config\('app\.signed_context_request_id',\$3,false\)/);
    assert.deepEqual(calls[1].params.slice(3), ['org_contract_test','user_contract_test']);
    assert.match(calls[1].sql, /set_config\('app\.access_mode','field',false\)/);
    const claims = JSON.parse(calls[1].params[0]);
    assert.equal(claims.backend_pid, 4242);
    assert.equal(claims.tenant_id, 'org_contract_test');
    assert.equal(claims.sub, 'user_contract_test');
    assert.equal(claims.session_id, 'session_contract_test');
    assert.equal(claims.purpose, 'field_operation');

    await releaseTenantClient(client);

    // Full ordered sequence: acquire(1) + signed context(1) + clear + RESET ALL + residual probe.
    assert.equal(calls.length, 5, 'release must emit explicit clear, RESET ALL and residual probe');

    const clearCall = calls[2];
    const resetCall = calls[3];
    const residualCall = calls[4];

    for (const marker of EXPLICIT_GUC_CLEAR_MARKERS) {
      assert.ok(clearCall.sql.includes(marker), `explicit GUC clear missing ${marker}`);
    }
    assert.ok(!clearCall.sql.includes('current_setting'), 'explicit clear must not probe residual state');
    assert.ok(!/^\s*RESET\s+ALL\s*$/i.test(clearCall.sql), 'GUC wipe must precede RESET ALL as its own statement');

    assert.equal(resetCall.sql, 'RESET ALL', 'RESET ALL must immediately follow the explicit GUC wipe');

    for (const marker of RESIDUAL_PROBE_MARKERS) {
      assert.ok(residualCall.sql.includes(marker), `residual probe missing ${marker}`);
    }
    assert.ok(residualCall.sql.includes('NULLIF'), 'residual probe must normalise empty strings to NULL');
    assert.ok(/^\s*SELECT\b/i.test(residualCall.sql), 'residual probe must be a read-only SELECT');
  } finally {
    if (previousKey === undefined) delete process.env.OPSC_TENANT_CONTEXT_HMAC_KEY;
    else process.env.OPSC_TENANT_CONTEXT_HMAC_KEY = previousKey;
    if (previousKeyId === undefined) delete process.env.OPSC_TENANT_CONTEXT_KEY_ID;
    else process.env.OPSC_TENANT_CONTEXT_KEY_ID = previousKeyId;
  }
});

test('PostgreSQL connection is destroyed when RESET ALL cannot prove a clean pooled session', async () => {
  const previousKey = process.env.OPSC_TENANT_CONTEXT_HMAC_KEY;
  const previousKeyId = process.env.OPSC_TENANT_CONTEXT_KEY_ID;
  process.env.OPSC_TENANT_CONTEXT_HMAC_KEY = 'ef'.repeat(32);
  process.env.OPSC_TENANT_CONTEXT_KEY_ID = 'adapter-cleanup-key';
  const calls = [];
  const released = [];
  const client = {
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (sql === 'RESET ALL') throw new Error('injected reset failure');
      if (sql === 'SELECT pg_backend_pid() AS backend_pid') return { rows: [{ backend_pid: 4343 }] };
      return { rows: [] };
    },
    release: argument => released.push(argument === undefined ? 'pooled' : 'destroyed')
  };
  const pool = { connect: async () => client };
  try {
    await acquireTenantClient(pool, 'org_contract_cleanup', { userId: 'user_contract_cleanup', sessionId: 'session_contract_cleanup' });
    await releaseTenantClient(client);
    assert.equal(calls.at(-1).sql, 'RESET ALL', 'release must stop at the failing RESET ALL');
    assert.equal(calls.some(call => call.sql.includes("current_setting('app.tenant_id', true)")), false, 'residual probe must not run after a failed RESET ALL');
    assert.equal(released.includes('destroyed'), true);
    assert.deepEqual(released, ['destroyed'], 'release(true) must be used so the backend is never pooled');
  } finally {
    if (previousKey === undefined) delete process.env.OPSC_TENANT_CONTEXT_HMAC_KEY;
    else process.env.OPSC_TENANT_CONTEXT_HMAC_KEY = previousKey;
    if (previousKeyId === undefined) delete process.env.OPSC_TENANT_CONTEXT_KEY_ID;
    else process.env.OPSC_TENANT_CONTEXT_KEY_ID = previousKeyId;
  }
});

test('PostgreSQL connection is destroyed when a tenant GUC survives RESET ALL', async () => {
  const previousKey = process.env.OPSC_TENANT_CONTEXT_HMAC_KEY;
  const previousKeyId = process.env.OPSC_TENANT_CONTEXT_KEY_ID;
  process.env.OPSC_TENANT_CONTEXT_HMAC_KEY = 'ab'.repeat(32);
  process.env.OPSC_TENANT_CONTEXT_KEY_ID = 'adapter-residual-key';
  const calls = [];
  const released = [];
  const client = {
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (sql === 'SELECT pg_backend_pid() AS backend_pid') return { rows: [{ backend_pid: 4444 }] };
      if (sql.includes("current_setting('app.tenant_id', true)")) {
        return { rows: [{ tenant_id: 'org_residual_leak', organization_id: 'org_residual_leak' }] };
      }
      return { rows: [] };
    },
    release: argument => released.push(argument === undefined ? 'pooled' : 'destroyed')
  };
  const pool = { connect: async () => client };
  try {
    await acquireTenantClient(pool, 'org_contract_residual', { userId: 'user_contract_residual', sessionId: 'session_contract_residual' });
    await releaseTenantClient(client);
    assert.equal(calls.at(-1).sql.includes("current_setting('app.tenant_id', true)"), true, 'residual probe must be the final statement');
    assert.deepEqual(released, ['destroyed'], 'a surviving tenant GUC must destroy the connection');
  } finally {
    if (previousKey === undefined) delete process.env.OPSC_TENANT_CONTEXT_HMAC_KEY;
    else process.env.OPSC_TENANT_CONTEXT_HMAC_KEY = previousKey;
    if (previousKeyId === undefined) delete process.env.OPSC_TENANT_CONTEXT_KEY_ID;
    else process.env.OPSC_TENANT_CONTEXT_KEY_ID = previousKeyId;
  }
});


test('PostgreSQL migration, application adapter and tenant RLS tests use one canonical context key', () => {
  const root = path.join(__dirname, '..');
  const migration = fs.readFileSync(path.join(root, 'sql', 'postgres', '031_digital_twin_chain_hardening.sql'), 'utf8');
  const liveGate = fs.readFileSync(path.join(root, 'scripts', 'live-production-gate.js'), 'utf8');
  const integrationGate = fs.readFileSync(path.join(root, 'scripts', 'postgres-live-rls-gate.js'), 'utf8');
  const terminal = fs.readFileSync(path.join(root, 'sql', 'postgres', '071_signed_rls_context_all_access_modes.sql'), 'utf8');
  assert.match(terminal, /verified_rls_context/);
  assert.match(terminal, /UNSIGNED GUC|raw GUC values are never authorization inputs|raw GUC values/);
  assert.match(liveGate, /set_config\('app\.tenant_id'/);
  assert.match(liveGate, /operational_twin_chain_events/);
  assert.match(liveGate, /POSTGRES_RUNTIME_ROLE_BYPASSES_RLS/);
  assert.match(integrationGate, /NOBYPASSRLS/);
  const purposeGate = fs.readFileSync(path.join(root, 'scripts', 'postgres-signed-rls-purpose-acceptance.js'), 'utf8');
  assert.match(terminal, /api_key_operation/);
  assert.match(terminal, /raw_mode_policy_count <> 0/);
  assert.match(purposeGate, /rawGucForgery/);
  assert.match(purposeGate, /immutableSignedIdentity/);
  assert.match(integrationGate, /TENANT_CROSS_TENANT_INSERT_NOT_DENIED|TENANT_CROSS_INSERT_NOT_DENIED/);
  assert.match(integrationGate, /MISSING_TENANT_CONTEXT_DID_NOT_FAIL_CLOSED/);
});
