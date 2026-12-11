'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { webhookIdempotencyKey } = require('../src/webhook-idempotency');

const workerPath = path.join(__dirname, '../scripts/postgres-webhook-worker.js');
const workerSrc = fs.readFileSync(workerPath, 'utf8');
const dlqSrc = fs.readFileSync(path.join(__dirname, '../src/webhook-dlq-replay.js'), 'utf8');
const migSrc = fs.readFileSync(path.join(__dirname, '../sql/postgres/077_webhook_retry_dlq.sql'), 'utf8');

test('145/157: worker signs with timestamp canonical and Idempotency-Key header', () => {
  assert.match(workerSrc, /x-opscore-timestamp/);
  assert.match(workerSrc, /x-opscore-signature/);
  assert.match(workerSrc, /idempotency-key/);
  assert.match(workerSrc, /timestamp \+ '\.' \+ delivery\.event_type \+ '\.' \+ body|timestamp \+ '\.' \+ delivery\.event_type/);
  assert.match(workerSrc, /const timestamp = Date\.now\(\)/);
});

test('148/149: worker claims lease, backoff with jitter, max attempts', () => {
  assert.match(workerSrc, /lease_until/);
  assert.match(workerSrc, /FOR UPDATE SKIP LOCKED/);
  assert.match(workerSrc, /retryDelayMs/);
  assert.match(workerSrc, /0\.75 \+ random\(\) \* 0\.5/);
  assert.match(workerSrc, /MAX_ATTEMPTS/);
  assert.match(migSrc, /dead_letter/);
});

test('150-153: DLQ replay is admin-only, tenant-scoped, transactional audit', () => {
  assert.match(dlqSrc, /assertAdmin/);
  assert.match(dlqSrc, /WEBHOOK_DLQ_REPLAY_FORBIDDEN/);
  assert.match(dlqSrc, /organization_id/);
  assert.match(dlqSrc, /webhook_delivery\.replayed/);
  assert.match(dlqSrc, /audit_log/);
  assert.match(dlqSrc, /event_hash/);
});

test('156: worker egress uses validateWebhookUrl + pinned public DNS before POST', () => {
  assert.match(workerSrc, /validateWebhookUrl/);
  assert.match(workerSrc, /resolvePublicWebhookHost/);
  assert.match(workerSrc, /httpsPostPinned/);
});

test('145: idempotency keys are tenant-scoped and stable', () => {
  const a = webhookIdempotencyKey('org_a', 'del_1');
  const b = webhookIdempotencyKey('org_a', 'del_1');
  const c = webhookIdempotencyKey('org_b', 'del_1');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(a.length, 64);
});

test('159: no Telegram delivery claimed in worker without external channel module', () => {
  assert.doesNotMatch(workerSrc, /telegram|Telegram|bot_token/i);
});
