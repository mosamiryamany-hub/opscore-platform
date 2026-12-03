'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { androidVersionCodeFor, compareReleaseVersions } = require('./android-versioning');

test('current mobile SemVer maps deterministically to Android versionCode', () => {
  assert.equal(androidVersionCodeFor('0.1.16'), 10_016);
});

test('versionCode increases across patch, minor and major version bumps', () => {
  assert.ok(androidVersionCodeFor('0.1.17') > androidVersionCodeFor('0.1.16'));
  assert.ok(androidVersionCodeFor('0.2.0') > androidVersionCodeFor('0.1.9999'));
  assert.ok(androidVersionCodeFor('1.0.0') > androidVersionCodeFor('0.99.9999'));
  assert.equal(compareReleaseVersions('0.2.0', '0.1.9999'), 1);
  assert.equal(compareReleaseVersions('0.1.15', '0.1.16'), -1);
});

test('rejects non-stable SemVer, leading zeros and values outside the code scheme', () => {
  for (const version of ['0.1', 'v0.1.16', '0.1.16-beta.1', '0.01.2', '0.100.0', '0.1.10000', '0.0.0']) {
    assert.throws(() => androidVersionCodeFor(version));
  }
});

test('rejects version codes above the Android Play limit', () => {
  assert.throws(() => androidVersionCodeFor('2100.1.0'), /ANDROID_VERSION_CODE_OUT_OF_RANGE/);
});
