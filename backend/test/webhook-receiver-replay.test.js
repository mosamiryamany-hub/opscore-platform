'use strict';
/**
 * Item 157 — receiver-side anti-replay contract.
 * Each case drives the exact bytes the sender produces in
 * backend/scripts/postgres-webhook-worker.js: canonical = timestamp.event.body
 * signed with HMAC-SHA-256 and sent as sha256=<hex>.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  verifyWebhookDelivery,
  createMemoryReplayStore,
  WebhookVerificationError
} = require('../src/webhook-verify');

const SECRET = 'whsec_test_secret_value';
const EVENT = 'work_order.created';
const BODY = JSON.stringify({ id: 'wo-1', organizationId: 'org-1', title: 'Fix pump' });

function sign(secret, timestamp, eventType = EVENT, body = BODY) {
  return 'sha256=' + crypto.createHmac('sha256', secret).update(`${timestamp}.${eventType}.${body}`, 'utf8').digest('hex');
}

function headersFor(timestamp, signature, overrides = {}) {
  return {
    'x-opscore-signature': signature,
    'x-opscore-timestamp': String(timestamp),
    'x-opscore-event': EVENT,
    'x-opscore-delivery': 'dlv_1',
    ...overrides
  };
}

test('157: a correctly signed delivery inside the window is accepted', () => {
  const now = 1_800_000_000_000;
  const result = verifyWebhookDelivery({
    headers: headersFor(now, sign(SECRET, now)),
    rawBody: BODY,
    secrets: SECRET,
    nowMs: now + 1_000,
    replayStore: createMemoryReplayStore()
  });
  assert.equal(result.ok, true);
  assert.equal(result.eventType, EVENT);
  assert.equal(result.deliveryId, 'dlv_1');
  assert.equal(result.ageMs, 1_000);
});

test('157: a replayed delivery is rejected on the second accept', () => {
  const now = 1_800_000_000_000;
  const store = createMemoryReplayStore();
  const args = {
    headers: headersFor(now, sign(SECRET, now)),
    rawBody: BODY,
    secrets: SECRET,
    nowMs: now,
    replayStore: store
  };
  assert.equal(verifyWebhookDelivery(args).ok, true);
  assert.throws(() => verifyWebhookDelivery(args), (error) => {
    assert.ok(error instanceof WebhookVerificationError);
    assert.equal(error.code, 'WEBHOOK_REPLAY_DETECTED');
    return true;
  });
});

test('157: a stale timestamp is rejected even with a valid signature', () => {
  const now = 1_800_000_000_000;
  const sentAt = now - 301_000;
  assert.throws(
    () => verifyWebhookDelivery({
      headers: headersFor(sentAt, sign(SECRET, sentAt)),
      rawBody: BODY,
      secrets: SECRET,
      nowMs: now
    }),
    (error) => error.code === 'WEBHOOK_TIMESTAMP_OUT_OF_TOLERANCE'
  );
});

test('157: a timestamp too far in the future is rejected', () => {
  const now = 1_800_000_000_000;
  const sentAt = now + 600_000;
  assert.throws(
    () => verifyWebhookDelivery({
      headers: headersFor(sentAt, sign(SECRET, sentAt)),
      rawBody: BODY,
      secrets: SECRET,
      nowMs: now
    }),
    (error) => error.code === 'WEBHOOK_TIMESTAMP_OUT_OF_TOLERANCE'
  );
});

test('157: a tampered body fails the signature check', () => {
  const now = 1_800_000_000_000;
  const tampered = BODY.replace('Fix pump', 'Fix pump now');
  assert.throws(
    () => verifyWebhookDelivery({
      headers: headersFor(now, sign(SECRET, now)),
      rawBody: tampered,
      secrets: SECRET,
      nowMs: now
    }),
    (error) => error.code === 'WEBHOOK_SIGNATURE_MISMATCH'
  );
});

test('157: a signature made with another secret is rejected', () => {
  const now = 1_800_000_000_000;
  assert.throws(
    () => verifyWebhookDelivery({
      headers: headersFor(now, sign('whsec_attacker', now)),
      rawBody: BODY,
      secrets: SECRET,
      nowMs: now
    }),
    (error) => error.code === 'WEBHOOK_SIGNATURE_MISMATCH'
  );
});

test('157: secret rotation accepts the previous secret during the overlap', () => {
  const now = 1_800_000_000_000;
  const result = verifyWebhookDelivery({
    headers: headersFor(now, sign('whsec_previous', now)),
    rawBody: BODY,
    secrets: [SECRET, 'whsec_previous'],
    nowMs: now
  });
  assert.equal(result.ok, true);
});

test('157: missing headers and malformed timestamps are refused', () => {
  const now = 1_800_000_000_000;
  assert.throws(
    () => verifyWebhookDelivery({ headers: {}, rawBody: BODY, secrets: SECRET, nowMs: now }),
    (error) => error.code === 'WEBHOOK_HEADERS_MISSING'
  );
  assert.throws(
    () => verifyWebhookDelivery({
      headers: headersFor(now, sign(SECRET, now), { 'x-opscore-timestamp': 'not-a-time' }),
      rawBody: BODY,
      secrets: SECRET,
      nowMs: now
    }),
    (error) => error.code === 'WEBHOOK_TIMESTAMP_INVALID'
  );
  assert.throws(
    () => verifyWebhookDelivery({
      headers: headersFor(now, `sha1=${'a'.repeat(40)}`),
      rawBody: BODY,
      secrets: SECRET,
      nowMs: now
    }),
    (error) => error.code === 'WEBHOOK_SIGNATURE_INVALID_FORMAT'
  );
});

test('157: the receiver contract cannot drift from the sender canonical form', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const worker = fs.readFileSync(path.join(__dirname, '../scripts/postgres-webhook-worker.js'), 'utf8');
  assert.match(worker, /const canonical = timestamp \+ '\.' \+ delivery\.event_type \+ '\.' \+ body;/);
  assert.match(worker, /'sha256=' \+ hmacSha256\(secret, canonical\)/);
  assert.match(worker, /'x-opscore-signature': signature/);
  assert.match(worker, /'x-opscore-timestamp': String\(timestamp\)/);
  assert.match(worker, /'x-opscore-event': delivery\.event_type/);
  assert.match(worker, /'x-opscore-delivery': delivery\.id/);
});
