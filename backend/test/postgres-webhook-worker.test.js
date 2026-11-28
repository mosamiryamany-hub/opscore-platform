'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const policy = require('../scripts/postgres-webhook-worker');
const fs = require('node:fs');
const path = require('node:path');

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

test('permanent webhook target and secret failures are not retried', () => {
  for (const code of ['WEBHOOK_TARGET_FORBIDDEN', 'WEBHOOK_URL_INVALID', 'SECRET_CIPHERTEXT_INVALID']) {
    assert.equal(policy.classifyError({ code }), 'dead_letter');
  }
  for (const code of ['ETIMEDOUT', 'ECONNRESET', 'EAI_AGAIN', 'NETWORK_ERROR']) {
    assert.equal(policy.classifyError({ code }), 'retry');
  }
});

test('claim query uses a bounded row lock and the worker revalidates endpoint URLs', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../scripts/postgres-webhook-worker.js'), 'utf8');
  assert.match(source, /LIMIT 1\s+FOR UPDATE SKIP LOCKED/);
  assert.match(source, /validateWebhookUrl\(delivery\.endpoint\.url\)/);
});

test('migration declares durable retry state, claim locking and dead-letter indexes', () => {
  const sql = fs.readFileSync(path.resolve(__dirname, '../sql/postgres/077_webhook_retry_dlq.sql'), 'utf8');
  for (const token of ['next_attempt_at', 'max_attempts', 'lease_until', 'last_attempt_at', 'dead_lettered_at', 'dead_letter']) {
    assert.ok(sql.includes(token), 'migration missing ' + token);
  }
});

test('worker configuration fails closed without tenant and credentials', () => {
  assert.throws(() => policy.validateConfig({}), /WEBHOOK_WORKER_ORGANIZATION_REQUIRED/);
});

test('worker validates the signed RLS key before starting', () => {
  const valid = {
    OPSC_WEBHOOK_WORKER_ORGANIZATION_ID: 'org_test',
    DATABASE_URL: 'postgres://localhost/opscore',
    OPSC_WEBHOOK_ENCRYPTION_KEY: 'unit-test-encryption-key',
    OPSC_TENANT_CONTEXT_HMAC_KEY: 'a'.repeat(64),
    OPSC_TENANT_CONTEXT_KEY_ID: 'unit-test-key'
  };
  assert.doesNotThrow(() => policy.validateConfig(valid));
  assert.throws(() => policy.validateConfig({ ...valid, OPSC_TENANT_CONTEXT_HMAC_KEY: 'bad' }), /TENANT_CONTEXT_SIGNING_KEY_REQUIRED/);
});

test('worker configuration rejects malformed tenant identifiers', () => {
  assert.throws(() => policy.validateConfig({ OPSC_WEBHOOK_WORKER_ORGANIZATION_ID: 'bad\norg' }), /WEBHOOK_WORKER_ORGANIZATION_REQUIRED/);
});

test('actual worker sends the stable tenant-scoped idempotency header', () => {
  const { webhookIdempotencyKey } = require('../src/webhook-idempotency');
  const source = fs.readFileSync(path.resolve(__dirname, '../scripts/postgres-webhook-worker.js'), 'utf8');
  assert.match(source, /'idempotency-key': webhookIdempotencyKey\(ORG, delivery\.id\)/);
  const first = webhookIdempotencyKey('org_alpha', 'whd_ci_worker_dlq');
  const retry = webhookIdempotencyKey('org_alpha', 'whd_ci_worker_dlq');
  const otherTenant = webhookIdempotencyKey('org_beta', 'whd_ci_worker_dlq');
  assert.equal(first, retry);
  assert.notEqual(first, otherTenant);
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.throws(() => webhookIdempotencyKey('org_alpha', 'bad\\nkey'), /WEBHOOK_IDEMPOTENCY_INPUT_INVALID/);
});
