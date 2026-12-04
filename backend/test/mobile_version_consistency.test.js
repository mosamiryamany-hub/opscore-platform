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
const lock = JSON.parse(fs.readFileSync(path.join(mobile, 'package-lock.json'), 'utf8'));

function apiVersion(source) {
  const m = source.match(/export const MOBILE_VERSION = '([^']+)';/);
  assert.ok(m, 'mobile/src/api.js must export MOBILE_VERSION as a single-quoted string literal');
  return m[1];
}

test('mobile app.json, package.json and src/api.js declare one identical version', () => {
  const versions = {
    'app.json': appJson.expo.version,
    'ios.buildNumber': appJson.expo.ios?.buildNumber,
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

test('the source-level mobile verifier derives and cross-checks the current version', () => {
  const verify = fs.readFileSync(path.join(mobile, 'scripts', 'verify-mobile.js'), 'utf8');
  assert.ok(verify.includes('cfg.expo.version===pkg.version'),
    'verify-mobile.js must compare app.json with package.json without pinning a release number');
  assert.ok(verify.includes('cfg.expo.ios?.buildNumber===pkg.version'),
    'verify-mobile.js must compare iOS CFBundleVersion with package.json');
  assert.ok(verify.includes('apiVersionMatch[1]===pkg.version'),
    'verify-mobile.js must compare the API contract version with package.json');
});

test('the lockfile carries the same mobile version, so npm ci stays reproducible', () => {
  const shipped = appJson.expo.version;
  assert.equal(lock.version, shipped,
    `package-lock.json version ${lock.version} drifted from app.json ${shipped}`);
  assert.equal(lock.packages && lock.packages[''] && lock.packages[''].version, shipped,
    `package-lock.json packages[""].version drifted from app.json ${shipped}`);
});

test('a single-file bump is rejected by every surface that carries the version', () => {
  const shipped = appJson.expo.version;
  const surfaces = {
    'app.json': appJson.expo.version,
    'package.json': pkg.version,
    'src/api.js': apiVersion(apiSource),
    'package-lock.json': lock.version,
    'package-lock.json#packages[""]': lock.packages[''].version
  };
  for (const [name, value] of Object.entries(surfaces)) {
    assert.equal(value, shipped, `${name} carries ${value} while the shipped version is ${shipped}`);
  }
});
