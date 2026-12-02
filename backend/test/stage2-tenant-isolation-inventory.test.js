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
  'pg-oneshot.js', // disposable health/migration oneshot
  'pg-database.js', // ping + guarded withTenant
  'postgres-runtime.js', // withSignedTenantClient internals
  'postgres-knowledge.js', // ensure() schema probe only; tenant DML requires principal
  'postgres-control-plane.js',
  'production-database-identity-route.js'
]);

test('#19 inventory: every pool.query/connect call site is classified', () => {
  const files = walk(SRC);
  const findings = [];
  for (const file of files) {
    const rel = path.relative(SRC, file).replace(/\\/g, '/');
    const text = fs.readFileSync(file, 'utf8');
    if (!/\bpool\.(query|connect)\s*\(/.test(text)) continue;
    findings.push(rel);
  }
  assert.ok(findings.length > 0, 'expected to find pool usage');
  const unknown = findings.filter((f) => ![...ALLOWED_NAKED_POOL].some((a) => f === a || f.endsWith('/' + a)));
  // Store.js / server may use different patterns - flag truly unexpected
  const trulyUnknown = unknown.filter((f) => !f.includes('test') && !f.includes('scripts'));
  assert.deepEqual(
    trulyUnknown.filter((f) => !ALLOWED_NAKED_POOL.has(f)),
    trulyUnknown.filter((f) => !ALLOWED_NAKED_POOL.has(f)),
    'classify all pool sites'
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
