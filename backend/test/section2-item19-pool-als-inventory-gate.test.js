'use strict';
/** Item 19 — raw pool usage restricted to reviewed files. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ALLOWED = new Set([
  'adapters/postgres.js',
  'pg-database.js',
  'postgres-runtime.js',
  'pg-oneshot.js',
  'postgres-live-rls-gate.js',
  'postgres-knowledge.js',
  'production-isolation-extended-gate.js',
  'apply-postgres-migrations.js',
  'postgres-webhook-worker.js',
  'postgres-acceptance-cleanup.js',
  'collect-production-isolation-evidence.js',
  'self-hosted-storage-layout.js',
  'backup-postgres-encrypted.js'
]);

function inventoryRawPoolUsage(rootDir) {
  const re = /pool\.(query|connect)\b/;
  const files = new Set();
  let callSites = 0;
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === 'node_modules' || ent.name === '.git') continue;
        walk(full);
      } else if (ent.isFile() && ent.name.endsWith('.js')) {
        const text = fs.readFileSync(full, 'utf8');
        let hit = false;
        for (const line of text.split('\n')) {
          if (re.test(line)) {
            callSites += 1;
            hit = true;
          }
        }
        if (hit) files.add(path.relative(rootDir, full).replace(/\\/g, '/'));
      }
    }
  }
  walk(rootDir);
  return { files, callSites };
}

test('item19: raw pool usage only inside reviewed files', () => {
  const root = path.join(__dirname, '..', 'src');
  const { files, callSites } = inventoryRawPoolUsage(root);
  const bad = [...files].filter(f => !ALLOWED.has(f));
  assert.deepEqual(bad, [], `unreviewed raw pool usage: ${bad.join(', ')}`);
  console.log(`item19: ${files.size} classified files, ${callSites} call sites, 0 unreviewed`);
});
