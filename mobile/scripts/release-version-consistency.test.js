'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const expo = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const { androidVersionCodeFor } = require('./android-versioning');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

test('iOS CFBundleVersion is explicit and aligned with the shipped app version', () => {
  assert.equal(typeof expo.ios?.buildNumber, 'string', 'app.json must set ios.buildNumber');
  assert.match(expo.ios.buildNumber, /^\d+\.\d+\.\d+$/, 'iOS build number must be a numeric dotted version');
  assert.equal(expo.ios.buildNumber, pkg.version);
  assert.equal(expo.android.versionCode, androidVersionCodeFor(pkg.version));
  assert.equal(expo.ios.buildNumber, expo.version);
});

test('mobile README release identity matches package, Android and iOS metadata', () => {
  const versionCode = expo.android.versionCode;
  assert.ok(readme.includes(`# OpsCore Mobile v${pkg.version}`));
  assert.ok(readme.includes(`- Mobile source version: **${pkg.version}**`));
  assert.ok(readme.includes(`- Android version code: **${versionCode}**`));
});
