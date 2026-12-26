'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const path = require('node:path');

const backendRoot = path.resolve(__dirname, '..');

test('strict website localization audit covers every page in all 23 approved web locales and all 100 Contact Center locales', () => {
  const generated = cp.spawnSync(process.execPath, ['scripts/generate-i18n-extracted-manifest.js'], {
    cwd: backendRoot, encoding: 'utf8'
  });
  assert.equal(generated.status, 0, generated.stdout + '\\n' + generated.stderr);
  assert.match(generated.stdout, /I18N_EXTRACTED_MANIFEST_GENERATED/);

  const audit = cp.spawnSync(process.execPath, ['scripts/i18n-coverage-audit.js', '--strict'], {
    cwd: backendRoot, encoding: 'utf8'
  });
  assert.equal(audit.status, 0, audit.stdout + '\\n' + audit.stderr);
  assert.match(audit.stdout, /I18N_STRICT_PASSED pages=\\d+ websiteLocales=23 contactCenterLocales=100/);
});
