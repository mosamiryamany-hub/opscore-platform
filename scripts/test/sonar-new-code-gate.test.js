'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..', '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('acceptance workflows install dependencies without running lifecycle scripts', () => {
  for (const wf of ['.github/workflows/client-delivery-acceptance.yml', '.github/workflows/dispatcher-map-browser-acceptance.yml']) {
    const yml = read(wf);
    assert.ok(yml.includes('run: npm ci --ignore-scripts'), wf);
    assert.ok(!/run: npm ci\s*$/m.test(yml), wf);
  }
  const dispatcher = read('.github/workflows/dispatcher-map-browser-acceptance.yml');
  assert.ok(dispatcher.includes('./node_modules/.bin/playwright install --with-deps chromium'));
  assert.ok(!dispatcher.includes('npx playwright'));
});

test('dispatcher map browser acceptance sanitizes static paths and closes its promise chain', () => {
  const source = read('backend/scripts/dispatcher-map-browser-acceptance.js');
  assert.ok(source.includes('function resolveStaticFile(pathname)'));
  assert.ok(source.includes('STATIC_PATH_PATTERN'));
  assert.ok(source.includes('})().catch('));
});

test('client delivery ZIP builder rejects unvalidated output paths and resolves its tools absolutely', () => {
  const source = read('scripts/create-client-delivery-zip.js');
  assert.ok(source.includes('resolveOutputPath'));
  assert.ok(source.includes('CLIENT_ZIP_OUTPUT_PATH_INVALID'));
  assert.ok(source.includes('CLIENT_ZIP_OUTPUT_OUTSIDE_TEMPORARY_DIRECTORY'));
  assert.ok(source.includes('OPSC_CLIENT_ZIP_OUTPUT_DIR'));
  assert.ok(!source.includes('os.tmpdir(), process.env.RUNNER_TEMP'));
  assert.ok(source.includes('FIXED_TOOL_DIRS'));
  assert.ok(source.includes("resolveTool('zip')"));
});

test('the duplicate PR-497 evidence copy exists only at its canonical evidence path', () => {
  assert.equal(fs.existsSync(path.join(root, 'docs/pr497-backup-postgres-encrypted.js')), false);
  assert.equal(fs.existsSync(path.join(root, 'docs/closure/team-1/blocked-50-81/raw/recon/pr497-backup-postgres-encrypted.js')), true);
});
