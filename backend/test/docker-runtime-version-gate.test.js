'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateDockerRuntimeVersions, parseVersion } = require('../scripts/check-docker-runtime-versions');

test('Docker Engine 24+ and Compose 2+ are accepted at the documented boundary', () => {
  for (const [engine, compose] of [
    ['24.0.0', '2.0.0'],
    ['27.5.1', 'v2.29.7'],
    ['28.0.0-rc.1', '2.40.3']
  ]) {
    const result = evaluateDockerRuntimeVersions(engine, compose);
    assert.equal(result.status, 'PASS', engine + ' / ' + compose);
    assert.equal(result.checks.dockerEngine.pass, true);
    assert.equal(result.checks.dockerCompose.pass, true);
  }
});

test('unsupported or malformed Docker Engine/Compose versions fail closed', () => {
  for (const [engine, compose] of [
    ['23.0.0', '2.29.7'],
    ['24.0.0', '1.29.2'],
    ['', '2.29.7'],
    ['27.5.1', ''],
    ['Docker version 27.5.1', 'Docker Compose version v2.29.7'],
    ['24.0', '2.0.0']
  ]) {
    const result = evaluateDockerRuntimeVersions(engine, compose);
    assert.equal(result.status, 'FAIL', JSON.stringify([engine, compose]));
  }
});

test('version parser rejects incomplete and non-semver values', () => {
  assert.deepEqual(parseVersion('v24.0.0'), [24, 0, 0]);
  assert.deepEqual(parseVersion('28.1.2-rc.1'), [28, 1, 2]);
  for (const value of ['24', '24.0', 'v', 'unknown', '24.0.0 extra']) {
    assert.equal(parseVersion(value), null, value);
  }
});
