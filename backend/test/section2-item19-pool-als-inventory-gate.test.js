'use strict';
/** Item 19 — raw pool usage restricted to reviewed files. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { execSync } = require('node:child_process'); const path = require('node:path');
const ALLOWED = new Set(['adapters/postgres.js','pg-database.js','postgres-runtime.js','pg-oneshot.js','postgres-live-rls-gate.js','postgres-knowledge.js','production-isolation-extended-gate.js','apply-postgres-migrations.js','postgres-webhook-worker.js','postgres-acceptance-cleanup.js','collect-production-isolation-evidence.js','self-hosted-storage-layout.js','backup-postgres-encrypted.js']);
test('item19: raw pool usage only inside reviewed files', () => {
  const root = path.join(__dirname, '..', 'src');
  let out = ''; try { out = execSync(`grep -rn "pool\\.query\\|pool\\.connect" --include=*.js ${root} || true`, { encoding: 'utf8' }); } catch {}
  const lines = out.split('\n').filter(Boolean);
  const files = new Set(lines.map(l => l.replace(root + '/', '').split(':')[0]));
  const bad = [...files].filter(f => !ALLOWED.has(f));
  assert.deepEqual(bad, [], `unreviewed raw pool usage: ${bad.join(', ')}`);
  console.log(`item19: ${files.size} classified files, ${lines.length} call sites, 0 unreviewed`);
});
