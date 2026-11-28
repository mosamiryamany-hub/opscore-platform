'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const policy = require('../scripts/postgres-webhook-worker');

test('HTTP response classification retries only transient status classes', () => {
  for (const code of [200, 201, 299]) assert.equal(policy.classifyResponse(code), 'delivered');
  for (const code of [408, 425, 429, 500, 502, 599]) assert.equal(policy.classifyResponse(code), 'retry');
  for (const code of [301, 400, 401, 403, 404, 422]) assert.equal(policy.classifyResponse(code), 'dead_letter');
});

test('retry delay is bounded exponential with jitter', () => {
  assert.equal(policy.retryDelayMs(1, () => 0), 1500);
  assert.equal(policy.retryDelayMs(1, () => 1), 2500);
  assert.equal(policy.retryDelayMs(2, () => 0), 3000);
  assert.ok(policy.retryDelayMs(100, () => 1) <= 3600000);
});

test('worker configuration fails closed without tenant and credentials', () => {
  assert.throws(() => policy.validateConfig({}), /WEBHOOK_WORKER_ORGANIZATION_REQUIRED/);
});

test('worker configuration rejects malformed tenant identifiers', () => {
  assert.throws(() => policy.validateConfig({ OPSC_WEBHOOK_WORKER_ORGANIZATION_ID: 'bad\norg' }), /WEBHOOK_WORKER_ORGANIZATION_REQUIRED/);
});
