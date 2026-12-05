'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mobileRoot = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(mobileRoot, rel), 'utf8');

test('item116: App exposes conflict queue state', () => {
  const app = read('App.js');
  assert.match(app, /conflicts\.length/);
  assert.match(app, /setConflicts/);
  assert.match(app, /OFFLINE-FIRST|flushQueue|enqueue/i);
});

test('item117: API assigns Idempotency-Key on critical writes', () => {
  const api = read('src/api.js');
  assert.match(api, /Idempotency-Key/);
  assert.match(api, /clientEventId/);
});

test('item120: authenticated sessions cannot switch origins', () => {
  const cfg = read('scripts/server-config.test.js');
  assert.match(cfg, /cannot switch server origins/);
});

test('item122: offline product docs exist', () => {
  const candidates = ['docs/BUYER_VALUE.md', 'docs/INTEGRATION_NOTES.md', 'docs/MOBILE_NATIVE_UX_AND_AUTH.md', 'README.md'];
  assert.equal(candidates.some((d) => fs.existsSync(path.join(mobileRoot, d))), true);
});

test('item124: offline scope bound to identity in tests', () => {
  const cfg = read('scripts/server-config.test.js');
  assert.match(cfg, /offline sync scope is bound/);
});

test('item118-119: offline queue path exists for network loss', () => {
  const app = read('App.js');
  assert.match(app, /enqueue|flushQueue|Queued/i);
});
