'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const script = path.join(__dirname, 'dependency-upgrade-gate.js');

test('mobile dependency gate validates the current SDK 58 / React Native lockfile', () => {
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, 'PASS');
  assert.equal(report.current.expo, '58.1.3');
  assert.equal(report.current.reactNative, '0.88.1');
  assert.equal(report.current.react, '19.3.1');
  assert.equal(report.current.reactDom, '19.3.1');
  assert.deepEqual(report.current.nodeForge, ['1.6.0']);
  assert.deepEqual(report.current.plist, ['5.1.2']);
  assert.deepEqual(report.current.glob, []);
  assert.deepEqual(report.current.minimatch, ['11.0.31']);
  assert.deepEqual(report.current.nonrecursiveGlobMatch, ['1.1.14']);
  assert.deepEqual(report.current.uaParserJs, ['1.0.42']);
  assert.deepEqual(report.current.braceExpansion, ['5.1.6']);
  assert.ok(report.checks.every(check => check.status === 'PASS'));
});
