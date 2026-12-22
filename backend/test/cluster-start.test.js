'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveWorkerCount } = require('../src/start.js');

test('cluster stays single-process on Vercel', () => {
  assert.equal(resolveWorkerCount({ VERCEL: '1', NODE_ENV: 'production' }), 1);
});

test('cluster can be disabled explicitly', () => {
  assert.equal(resolveWorkerCount({ OPSC_DISABLE_CLUSTER: 'true', NODE_ENV: 'production' }), 1);
});

test('OPSC_WEB_WORKERS is respected and capped', () => {
  assert.equal(resolveWorkerCount({ OPSC_WEB_WORKERS: '2' }), 2);
  assert.equal(resolveWorkerCount({ OPSC_WEB_WORKERS: '99' }), 32);
  assert.equal(resolveWorkerCount({ OPSC_WEB_WORKERS: '0' }), 1);
});

test('non-production default is single process', () => {
  assert.equal(resolveWorkerCount({ NODE_ENV: 'test' }), 1);
});
