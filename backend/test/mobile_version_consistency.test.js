'use strict';
// P0-03: the mobile app version drifted across three files (app.json 0.1.16,
// package.json 0.1.16, src/api.js 0.1.17). A build would then report a version
// the backend contract does not accept, because clientContract() compares the
// requested mobile version against a single expected value and fails closed.
// This test makes any future single-file bump fail in CI instead of shipping.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const mobile = path.resolve(__dirname, '..', '..', 'mobile');
const appJson = JSON.parse(fs.readFileSync(path.join(mobile, 'app.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(mobile, 'package.json'), 'utf8'));
const apiSource = fs.readFileSync(path.join(mobile, 'src', 'api.js'), 'utf8');

function apiVersion(source) {
  const m = source.match(/export const MOBILE_VERSION = '([^']+)';/);
  assert.ok(m, 'mobile/src/api.js must export MOBILE_VERSION as a single-quoted string literal');
  return m[1];
}

test('mobile app.json, package.json and src/api.js declare one identical version', () => {
  const versions = {
    'app.json': appJson.expo.version,
    'package.json': pkg.version,
    'src/api.js': apiVersion(apiSource)
  };
  const unique = [...new Set(Object.values(versions))];
  assert.equal(unique.length, 1, `mobile version drift detected: ${JSON.stringify(versions)}`);
});

test('the mobile version the backend contract accepts equals the shipped app version', () => {
  const storeSource = fs.readFileSync(path.resolve(__dirname, '..', 'src', 'store.js'), 'utf8');
  const m = storeSource.match(/mobileVersion = '([^']+)'/);
  assert.ok(m, 'backend/src/store.js must declare mobileVersion in clientContract()');
  assert.equal(m[1], appJson.expo.version,
    `backend contract version ${m[1]} does not match shipped mobile version ${appJson.expo.version}`);
});

test('the source-level mobile verifier asserts the same version it finds', () => {
  const verify = fs.readFileSync(path.join(mobile, 'scripts', 'verify-mobile.js'), 'utf8');
  assert.ok(/pkg\.version===?/.test(verify) || verify.includes('apiVersion'),
    'mobile/scripts/verify-mobile.js must assert the package version');
  assert.equal(verify.includes("pkg.version==='0.1.16'"), true,
    'verify-mobile.js pins a literal version that must be bumped together with app.json/package.json/api.js');
});
