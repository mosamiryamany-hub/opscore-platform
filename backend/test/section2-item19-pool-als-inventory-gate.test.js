'use strict';
/**
 * Item 19 — inventory raw pool query/connect call sites across backend JS.
 * Existing source files retain the reviewed allow-list. On PRs, every changed
 * JS file under backend/src or backend/scripts is compared with the merge base;
 * any added call site is rejected until separately reviewed.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const cp = require('node:child_process');
const { inventoryPoolCallSites } = require('../scripts/lib/pool-usage-inventory');
const { addedSitesSinceBase } = require('../scripts/lib/source-call-inventory');

const BACKEND = path.resolve(__dirname, '..');
const REPO = path.resolve(BACKEND, '..');
const SRC = path.join(BACKEND, 'src');
const ALLOWED_SRC_FILES = new Set([
  'adapters/postgres.js', 'pg-database.js', 'postgres-runtime.js', 'pg-oneshot.js',
  'postgres-live-rls-gate.js', 'postgres-knowledge.js',
  'production-isolation-extended-gate.js', 'apply-postgres-migrations.js',
  'postgres-webhook-worker.js', 'postgres-acceptance-cleanup.js',
  'collect-production-isolation-evidence.js', 'self-hosted-storage-layout.js',
  'backup-postgres-encrypted.js'
]);

test('item19: every raw pool call in backend/src belongs to a reviewed file', () => {
  const sites = inventoryPoolCallSites(SRC);
  const unreviewed = [...new Set(sites.map(s => s.file).filter(file => !ALLOWED_SRC_FILES.has(file)))];
  assert.deepEqual(unreviewed, [], 'unreviewed raw pool files: ' + unreviewed.join(', '));
});

test('item19: no changed backend source or script adds an unreviewed pool call site', t => {
  const baseRef = process.env.OPSC_BASE_REF || (process.env.GITHUB_BASE_REF ? 'origin/' + process.env.GITHUB_BASE_REF : '');
  if (!baseRef) {
    if (process.env.CI) assert.fail('OPSC_BASE_REF or GITHUB_BASE_REF is required in CI');
    t.skip('PR merge-base comparison is available in CI');
    return;
  }
  const result = addedSitesSinceBase(REPO, baseRef, ['backend/src', 'backend/scripts'], /\bpool\s*(?:\?\.|\.)\s*(?:query|connect)\s*\(/g);
  assert.deepEqual(result.added, [], 'new raw pool call sites require explicit ALS review: ' + JSON.stringify(result.added));
  console.log('item19: compared ' + result.changedFiles.length + ' changed JS files against ' + result.base);
});

test('NEGATIVE: the inventory detects a newly introduced call site', () => {
  const pattern = /\bpool\s*(?:\?\.|\.)\s*(query|connect)\s*\(/g;
  const { scanText } = require('../scripts/lib/source-call-inventory');
  assert.equal(scanText('rogue.js', 'const x = pool.query("select 1");', pattern).length, 1);
  assert.equal(scanText('rogue.js', 'const x = pool.connect();', pattern).length, 1);
});
