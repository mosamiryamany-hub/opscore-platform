'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const expo = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('iOS CFBundleVersion is explicit and aligned with the shipped app version', () => {
  assert.equal(typeof expo.ios?.buildNumber, 'string', 'app.json must set ios.buildNumber');
  assert.match(expo.ios.buildNumber, /^\d+\.\d+\.\d+$/, 'iOS build number must be a numeric dotted version');
  assert.equal(expo.ios.buildNumber, pkg.version);
  assert.equal(expo.ios.buildNumber, expo.version);
});
