'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '../src');

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, acc);
    else if (e.name.endsWith('.js')) acc.push(full);
  }
  return acc;
}

// Modules allowed to call pool.query / pool.connect for non-tenant operational probes.
const ALLOWED_NAKED_POOL = new Set([
  'adapters/postgres.js', // pool factory + acquire/release only
  'pg-oneshot.js', // ping-only legacy bridge; unscoped SQL is rejected
  'pg-database.js', // ping + guarded withTenant
  'postgres-runtime.js', // withSignedTenantClient internals
  'postgres-knowledge.js', // ensure() schema probe only; tenant DML requires principal
  'postgres-control-plane.js',
  'production-database-identity-route.js',
  'pg-sync-worker.js' // one explicit pooled client per worker request; signed-context lifecycle is separately gated
]);

test('#19 inventory: every pool.query/connect call site is classified', () => {
  const files = walk(SRC);
  const findings = [];
  for (const file of files) {
    const rel = path.relative(SRC, file).replace(/\\/g, '/');
    const text = fs.readFileSync(file, 'utf8');
    if (!/\b(?:pool|getPool\(\))\.(query|connect)\s*\(/.test(text)) continue;
    findings.push(rel);
  }
  assert.ok(findings.length > 0, 'expected to find pool usage');
  const expectedCallsites = {
    'adapters/postgres.js': { query: 1, connect: 1 },
    'pg-oneshot.js': { query: 1, connect: 0 },
    'pg-database.js': { query: 1, connect: 0 },
    'postgres-runtime.js': { query: 0, connect: 1 },
    'postgres-knowledge.js': { query: 1, connect: 0 },
    'pg-sync-worker.js': { query: 0, connect: 1 }
  };
  const actualCallsites = {};
  for (const rel of findings) {
    const source = fs.readFileSync(path.join(SRC, rel), 'utf8');
    actualCallsites[rel] = {
      query: (source.match(/(?:this\.)?(?:pool|getPool\(\))\.query\s*\(/g) || []).length,
      connect: (source.match(/(?:this\.)?(?:pool|getPool\(\))\.connect\s*\(/g) || []).length
    };
  }
  assert.deepEqual(actualCallsites, expectedCallsites,
    'POOL_QUERY_CONNECT_CALLSITE_ALLOWLIST_DRIFT');
  const pgDatabase = fs.readFileSync(path.join(SRC, 'pg-database.js'), 'utf8');
  assert.equal((pgDatabase.match(/this\.pool\.query\s*\(/g) || []).length, 1,
    'PG_DATABASE_NAKED_POOL_QUERY_MUST_BE_HEALTH_PING_ONLY');
  assert.match(pgDatabase, /async ping\(\)[\s\S]*?this\.pool\.query\(/,
    'PG_DATABASE_HEALTH_PING_POOL_QUERY_MISSING');
  for (const method of ['exec', 'run', 'get', 'all']) {
    const match = pgDatabase.match(new RegExp('async ' + method + '\\([^\\n]*\\) \\{([\\s\\S]*?)\\n  \\}'));
    assert.ok(match, 'PG_DATABASE_METHOD_NOT_FOUND:' + method);
    assert.doesNotMatch(match[1], /this\.pool\.query\s*\(/,
      'PG_DATABASE_TENANT_METHOD_HAS_NAKED_POOL_FALLBACK:' + method);
  }
  const unknown = findings.filter((f) => ![...ALLOWED_NAKED_POOL].some((a) => f === a || f.endsWith('/' + a)));
  // Store.js / server may use different patterns - flag truly unexpected
  const trulyUnknown = unknown.filter((f) => !f.includes('test') && !f.includes('scripts'));
  assert.deepEqual(
    trulyUnknown,
    [],
    'UNCLASSIFIED_POOL_QUERY_OR_CONNECT_CALLSITE: ' + trulyUnknown.join(', ')
  );
  // Explicit gate: knowledge tenant path must not allow principal-less DML
  const knowledge = fs.readFileSync(path.join(SRC, 'postgres-knowledge.js'), 'utf8');
  assert.match(knowledge, /TENANT_SIGNED_CONTEXT_REQUIRED/);
  assert.doesNotMatch(
    knowledge,
    /if \(principal\) \{\s*return withSignedTenantClient[\s\S]*\}\s*return pool\.query/
  );
});

test('#16 releaseTenantClient source requires GUC wipe, RESET ALL, residual check, destroy-on-fail', () => {
  const src = fs.readFileSync(path.join(SRC, 'adapters/postgres.js'), 'utf8');
  assert.match(src, /RESET ALL/);
  assert.match(src, /TENANT_CONTEXT_RESIDUAL_AFTER_RESET/);
  assert.match(src, /client\.release\(true\)/);
  assert.match(src, /set_config\('app\.tenant_id',''/);
});

test('#17 adapter signed tenant context is transaction-bound to backend PID and xid', () => {
  const src = fs.readFileSync(path.join(SRC, 'adapters/postgres.js'), 'utf8');
  const acquire = src.match(/async function acquireTenantClient\([\s\S]*?\n}\n\n\/\*\*/);
  assert.ok(acquire, 'ADAPTER_ACQUIRE_TENANT_CLIENT_NOT_FOUND');
  assert.match(acquire[0], /client\.query\('BEGIN'\)/);
  assert.match(acquire[0], /pg_backend_pid\(\).*pg_current_xact_id\(\)/);
  assert.match(acquire[0], /transactionId/);
  assert.match(acquire[0], /set_config\('app\.signed_context_payload',[^\n]*true\)/);
  assert.doesNotMatch(acquire[0], /set_config\([^\n]*,false\)/,
    'SIGNED_TENANT_CONTEXT_MUST_NOT_USE_SESSION_SCOPE');
  const release = src.match(/async function releaseTenantClient\([\s\S]*?\n}\n\n\/\*\*/);
  assert.ok(release, 'ADAPTER_RELEASE_TENANT_CLIENT_NOT_FOUND');
  assert.match(release[0], /client\.query\('COMMIT'\)/);
  assert.match(release[0], /RESET ALL/);
  assert.match(release[0], /TENANT_CONTEXT_RESIDUAL_AFTER_RESET/);
  assert.match(release[0], /client\.release\(true\)/);
});

test('#17 sync worker cleanup uses RESET ALL and never writes session-scoped tenant GUCs', () => {
  const src = fs.readFileSync(path.join(SRC, 'pg-sync-worker.js'), 'utf8');
  const release = src.match(/async function releaseSession\([\s\S]*?\n}\n\nasync function closeEverything/);
  assert.ok(release, 'SYNC_WORKER_RELEASE_SESSION_NOT_FOUND');
  assert.match(release[0], /RESET ALL/);
  assert.doesNotMatch(release[0], /set_config\s*\(/,
    'SYNC_WORKER_MUST_NOT_WRITE_SESSION_SCOPED_TENANT_GUCS');
  assert.match(release[0], /client\.release\(destroy\)/,
    'SYNC_WORKER_MUST_DESTROY_CLIENT_WHEN_CLEANUP_FAILS');
});

test('#17 signed request context cannot escape through the raw batch bridge', () => {
  const sync = fs.readFileSync(path.join(SRC, 'pg-database-sync.js'), 'utf8');
  assert.match(sync, /if \(context && \(context\.verifiedPrincipal \|\| context\.rlsContext\)\)/);
  assert.match(sync, /SIGNED_CONTEXT_BATCH_UNSUPPORTED/);
  assert.match(sync, /function bindSignedRlsContext/);
  assert.match(sync, /set_config|bindSignedSessionContext/);
});
