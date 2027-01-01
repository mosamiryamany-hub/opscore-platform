'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const { createDurableReplayStore } = require('../src/webhook-replay-store');
const {
  verifyWebhookDelivery,
  verifyWebhookDeliveryAsync,
  createMemoryReplayStore,
  WebhookVerificationError
} = require('../src/webhook-verify');

// Minimal Postgres stand-in honouring the three statements the store issues.
function fakeDb({ nowMs = () => Date.now() } = {}) {
  const rows = new Map();
  return {
    rows,
    async query(sql, params) {
      if (/^INSERT INTO webhook_replay_keys/.test(sql)) {
        const [id, exp] = params;
        if (rows.has(id)) return { rows: [] };
        rows.set(id, Number(exp));
        return { rows: [{ delivery_id: id }] };
      }
      if (/^UPDATE webhook_replay_keys/.test(sql)) {
        const [id, exp] = params;
        if (!rows.has(id)) return { rows: [] };
        if (rows.get(id) > nowMs()) return { rows: [] };
        rows.set(id, Number(exp));
        return { rows: [{ delivery_id: id }] };
      }
      if (/^DELETE FROM webhook_replay_keys/.test(sql)) {
        const removed = [];
        for (const [id, exp] of rows) if (exp <= nowMs()) { rows.delete(id); removed.push({ delivery_id: id }); }
        return { rows: removed };
      }
      throw new Error('UNEXPECTED_SQL: ' + sql);
    }
  };
}

const SECRET = 'replay-store-test-secret';
function signedHeaders({ deliveryId, eventType = 'order.created', body = '{"a":1}', sentAt = Date.now() }) {
  const canonical = sentAt + '.' + eventType + '.' + body;
  const sig = crypto.createHmac('sha256', SECRET).update(canonical, 'utf8').digest('hex');
  return {
    headers: {
      'x-opscore-signature': 'sha256=' + sig,
      'x-opscore-timestamp': String(sentAt),
      'x-opscore-event': eventType,
      'x-opscore-delivery': deliveryId
    },
    rawBody: body
  };
}

test('durable store claims a delivery once and rejects the duplicate', async () => {
  const db = fakeDb();
  const store = createDurableReplayStore({ query: db.query });
  assert.deepEqual(await store.reserve('d-1', Date.now() + 60000), { firstDelivery: true });
  assert.deepEqual(await store.reserve('d-1', Date.now() + 60000), { firstDelivery: false });
  assert.equal(db.rows.size, 1);
});

test('concurrent duplicates resolve to exactly one first delivery', async () => {
  const db = fakeDb();
  const store = createDurableReplayStore({ query: db.query });
  const results = await Promise.all(Array.from({ length: 25 }, () => store.reserve('d-race', Date.now() + 60000)));
  assert.equal(results.filter((r) => r.firstDelivery).length, 1);
});

test('an expired key can be reclaimed, a live key cannot', async () => {
  let clock = 1_000_000;
  const db = fakeDb({ nowMs: () => clock });
  const store = createDurableReplayStore({ query: db.query });
  await store.reserve('d-exp', clock + 1000);
  assert.equal((await store.reserve('d-exp', clock + 5000)).firstDelivery, false);
  clock += 5000;
  assert.equal((await store.reserve('d-exp', clock + 5000)).firstDelivery, true);
});

test('purge removes only expired keys', async () => {
  let clock = 1_000_000;
  const db = fakeDb({ nowMs: () => clock });
  const store = createDurableReplayStore({ query: db.query });
  await store.reserve('short', clock + 10);
  await store.reserve('long', clock + 10_000_000);
  clock += 100;
  assert.deepEqual(await store.purge(), { purged: 1 });
  assert.deepEqual([...db.rows.keys()], ['long']);
});

test('async verifier accepts a valid delivery once, then rejects the replay', async () => {
  const db = fakeDb();
  const store = createDurableReplayStore({ query: db.query });
  const input = { ...signedHeaders({ deliveryId: 'd-async' }), secrets: SECRET, replayStore: store };

  const first = await verifyWebhookDeliveryAsync(input);
  assert.equal(first.ok, true);
  assert.equal(first.deliveryId, 'd-async');

  await assert.rejects(() => verifyWebhookDeliveryAsync(input), (err) => {
    assert.ok(err instanceof WebhookVerificationError);
    assert.equal(err.code, 'WEBHOOK_REPLAY_DETECTED');
    return true;
  });
});

test('a forged delivery never consumes a replay key', async () => {
  const db = fakeDb();
  const store = createDurableReplayStore({ query: db.query });
  const base = signedHeaders({ deliveryId: 'd-forged' });
  const forged = { ...base, headers: { ...base.headers, 'x-opscore-signature': 'sha256=' + 'a'.repeat(64) }, secrets: SECRET, replayStore: store };

  await assert.rejects(() => verifyWebhookDeliveryAsync(forged));
  assert.equal(db.rows.size, 0, 'signature verification must run before the claim');
});

test('the legacy in-memory store still works for single-process receivers', async () => {
  const store = createMemoryReplayStore();
  const input = { ...signedHeaders({ deliveryId: 'd-mem' }), secrets: SECRET, replayStore: store };
  assert.equal(verifyWebhookDelivery(input).ok, true);
  assert.throws(() => verifyWebhookDelivery(input), /WEBHOOK_REPLAY_DETECTED|replay/i);
});
