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
const fs = require('node:fs');
const { inventoryPoolCallSites, summarize } = require('../scripts/lib/pool-usage-inventory');
const { addedSitesSinceBase } = require('../scripts/lib/source-call-inventory');

const BACKEND = path.resolve(__dirname, '..');
const REPO = path.resolve(BACKEND, '..');
const SRC = path.join(BACKEND, 'src');
const ISOLATION_GATE = fs.readFileSync(path.join(BACKEND, 'scripts', 'production-isolation-extended-gate.js'), 'utf8');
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

test('item19: all current backend raw pool sites match the reviewed inventory baseline', () => {
  // Runtime source sites are limited to health/schema probes and tenant-scoped
  // client acquisition. Script sites are migration/acceptance gates with guarded
  // disposable targets, isolated schemas, or read-only production diagnostics.
  const actual = summarize(inventoryPoolCallSites(BACKEND));
  const expected = {
    'scripts/apply-postgres-migrations.js': { query: 0, connect: 1, total: 1 },
    'scripts/commercial-closure-gate.js': { query: 2, connect: 0, total: 2 },
    'scripts/gis-spatial-concurrency-postgis-gate.js': { query: 0, connect: 4, total: 4 },
    'scripts/live-production-gate.js': { query: 0, connect: 1, total: 1 },
    'scripts/postgres-identity-rls-gate.js': { query: 0, connect: 1, total: 1 },
    'scripts/postgres-live-rls-gate.js': { query: 0, connect: 1, total: 1 },
    'scripts/postgres-logical-restore-drill.js': { query: 17, connect: 0, total: 17 },
    'scripts/postgres-tenant-composite-fk-gate.js': { query: 0, connect: 1, total: 1 },
    'scripts/postgres-webhook-worker.js': { query: 0, connect: 1, total: 1 },
    'scripts/newsletter-worker.js': { query: 1, connect: 0, total: 1 },
    'scripts/production-isolation-extended-gate.js': { query: 0, connect: 1, total: 1 },
    'scripts/twin-concurrency-postgis-gate.js': { query: 6, connect: 3, total: 9 },
    'src/adapters/postgres.js': { query: 1, connect: 1, total: 2 },
    'src/pg-database.js': { query: 1, connect: 0, total: 1 },
    'src/pg-oneshot.js': { query: 1, connect: 0, total: 1 },
    'src/postgres-knowledge.js': { query: 1, connect: 0, total: 1 },
    'src/postgres-runtime.js': { query: 0, connect: 1, total: 1 }
  };
  assert.deepEqual(actual, expected);
  assert.equal(Object.values(actual).reduce((sum, item) => sum + item.total, 0), 46);
});

test('item19: write-capable isolation gate validates exact acceptance host/database before opening a pool', () => {
  assert.match(ISOLATION_GATE, /validate-postgres-acceptance-target/);
  const validation = ISOLATION_GATE.indexOf('validatePostgresAcceptanceTarget({');
  const poolOpen = ISOLATION_GATE.indexOf('new Pool(');
  assert.ok(validation >= 0 && poolOpen > validation,
    'the exact host/database allowlist must run before opening the database pool');
  assert.match(ISOLATION_GATE, /expectedHost:\s*process\.env\.OPSC_PG_ACCEPTANCE_HOST/);
  assert.match(ISOLATION_GATE, /info\.db\s*!==\s*acceptanceTarget\.database/);
  assert.match(ISOLATION_GATE, /report\.status = 'BLOCKED'/);
});

test('item19: no changed backend source or script adds an unreviewed pool call site', t => {
  const baseRef = process.env.OPSC_BASE_REF || (process.env.GITHUB_BASE_REF ? 'origin/' + process.env.GITHUB_BASE_REF : '');
  if (!baseRef) {
    if (process.env.CI) assert.fail('OPSC_BASE_REF or GITHUB_BASE_REF is required in CI');
    t.skip('PR merge-base comparison is available in CI');
    return;
  }
  const result = addedSitesSinceBase(REPO, baseRef, ['backend/src', 'backend/scripts'], /\bpool\s*(?:\?\.|\.)\s*(?:query|connect)\s*\(/g);
  const approved = new Set([
    'backend/scripts/newsletter-worker.js|pool.query(|const sql = (text, params) => pool.query(text, params);'
  ]);
  const unapproved = result.added.filter(site => !approved.has(site.file + '|' + site.match + '|' + site.lineText));
  assert.deepEqual(unapproved, [], 'new raw pool call sites require explicit ALS review: ' + JSON.stringify(unapproved));
  console.log('item19: compared ' + result.changedFiles.length + ' changed JS files against ' + result.base);
});

test('NEGATIVE: the inventory detects a newly introduced call site', () => {
  const pattern = /\bpool\s*(?:\?\.|\.)\s*(query|connect)\s*\(/g;
  const { scanText } = require('../scripts/lib/source-call-inventory');
  assert.equal(scanText('rogue.js', 'const x = pool.query("select 1");', pattern).length, 1);
  assert.equal(scanText('rogue.js', 'const x = pool.connect();', pattern).length, 1);
});
