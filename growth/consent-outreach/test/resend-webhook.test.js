'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { chunk, buildMessage, idempotencyKey, RateThrottle, sendBatch, normalizeBatchResponse, retryDelayMs } = require('../lib/resend');
const { verifyWebhook, applyWebhookEvent, computeSignature } = require('../lib/webhook');
const { SuppressionList } = require('../lib/suppression');

const SECRET_BYTES = Buffer.from('0123456789abcdef0123456789abcdef');
const SECRET = `whsec_${SECRET_BYTES.toString('base64')}`;

test('chunk and idempotency key are stable per address', () => {
  assert.deepEqual(chunk([1, 2, 3], 2), [[1, 2], [3]]);
  assert.equal(idempotencyKey('camp', 'A@B.co'), idempotencyKey('camp', 'a@b.co'));
  assert.notEqual(idempotencyKey('camp', 'a@b.co'), idempotencyKey('camp', 'c@b.co'));
});

test('buildMessage always carries both unsubscribe headers', () => {
  const m = buildMessage({ from: 'x@a.co', to: 'b@c.co', subject: 's', html: 'h', text: 't', unsubscribeUrl: 'https://x/u?t=1' });
  assert.equal(m.headers['List-Unsubscribe'], '<https://x/u?t=1>');
  assert.equal(m.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.throws(() => buildMessage({ from: 'x@a.co', to: 'b@c.co', subject: 's', html: 'h', text: 't' }), /UNSUBSCRIBE_URL_REQUIRED/);
});

test('sendBatch refuses more than 100 messages', async () => {
  await assert.rejects(() => sendBatch({ apiKey: 'k', messages: new Array(101).fill({}), fetchImpl: async () => ({}) }), /BATCH_TOO_LARGE/);
});

test('sendBatch posts the array form and maps ids back to addresses', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ data: [{ id: 'id-1' }, { id: 'id-2' }] }) };
  };
  const messages = [{ to: ['a@b.co'] }, { to: ['c@d.co'] }];
  const res = await sendBatch({ apiKey: 'k', messages, idempotencyKey: 'camp:1', fetchImpl });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails/batch');
  assert.equal(calls[0].init.headers['Idempotency-Key'], 'camp:1');
  assert.deepEqual(JSON.parse(calls[0].init.body), messages);
  assert.deepEqual(res.sent, [{ email: 'a@b.co', id: 'id-1' }, { email: 'c@d.co', id: 'id-2' }]);
});

test('sendBatch retries on 429 then succeeds', async () => {
  let n = 0;
  const fetchImpl = async () => {
    n += 1;
    if (n === 1) return { ok: false, status: 429, headers: { get: (k) => (k === 'retry-after' ? '1' : null) }, text: async () => 'quota' };
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify([{ id: 'ok' }]) };
  };
  const waits = [];
  const res = await sendBatch({ apiKey: 'k', messages: [{ to: ['a@b.co'] }], fetchImpl, sleep: async (ms) => { waits.push(ms); } });
  assert.equal(res.sent[0].id, 'ok');
  assert.deepEqual(waits, [1000]);
  assert.equal(retryDelayMs({ headers: { get: () => '2' } }, 1), 2000);
});

test('sendBatch re-shapes a 422 array error into {data:[...]}', async () => {
  const bodies = [];
  const fetchImpl = async (url, init) => {
    bodies.push(JSON.parse(init.body));
    if (bodies.length === 1) return { ok: false, status: 422, headers: { get: () => null }, text: async () => '{"message":"Invalid payload"}' };
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ data: [{ id: 'z' }] }) };
  };
  const res = await sendBatch({ apiKey: 'k', messages: [{ to: ['a@b.co'] }], fetchImpl });
  assert.ok(Array.isArray(bodies[0]));
  assert.ok(Array.isArray(bodies[1].data));
  assert.equal(res.sent[0].id, 'z');
});

test('RateThrottle spaces requests', async () => {
  let t = 0;
  const waits = [];
  const throttle = new RateThrottle({ requestsPerSecond: 10, now: () => t, sleep: async (ms) => { waits.push(ms); t += ms; } });
  await throttle.acquire();
  await throttle.acquire();
  await throttle.acquire();
  assert.equal(waits.length, 2);
});

test('verifyWebhook accepts a valid svix signature and rejects tampering', () => {
  const body = JSON.stringify({ type: 'email.complained', data: { to: ['x@acme.co'], email_id: 'e1' } });
  const id = 'msg_1';
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = computeSignature(SECRET_BYTES, id, ts, body);
  const headers = { 'svix-id': id, 'svix-timestamp': ts, 'svix-signature': `v1,${sig}` };
  const ok = verifyWebhook({ headers, rawBody: body, signingSecret: SECRET });
  assert.equal(ok.ok, true);
  assert.equal(ok.payload.type, 'email.complained');
  assert.equal(verifyWebhook({ headers, rawBody: body.replace('x@', 'y@'), signingSecret: SECRET }).code, 'WEBHOOK_BAD_SIGNATURE');
  assert.equal(verifyWebhook({ headers: {}, rawBody: body, signingSecret: SECRET }).code, 'WEBHOOK_HEADERS_MISSING');
  const oldTs = String(Math.floor(Date.now() / 1000) - 3600);
  const oldSig = computeSignature(SECRET_BYTES, id, oldTs, body);
  assert.equal(verifyWebhook({ headers: { 'svix-id': id, 'svix-timestamp': oldTs, 'svix-signature': `v1,${oldSig}` }, rawBody: body, signingSecret: SECRET }).code, 'WEBHOOK_TIMESTAMP_STALE');
});

test('complaint and bounce events land on the suppression list; delivered is ignored', () => {
  const list = new SuppressionList();
  assert.equal(applyWebhookEvent({ type: 'email.complained', data: { to: ['c@acme.co'] } }, list).applied, true);
  assert.equal(list.get('c@acme.co').reason, 'complaint');
  assert.equal(applyWebhookEvent({ type: 'email.bounced', data: { to: ['b@acme.co'] } }, list).applied, true);
  assert.equal(list.get('b@acme.co').reason, 'bounce');
  assert.equal(applyWebhookEvent({ type: 'email.delivered', data: { to: ['d@acme.co'] } }, list).applied, false);
  assert.equal(list.has('d@acme.co'), false);
});

test('normalizeBatchResponse reports per-item failures', () => {
  const out = normalizeBatchResponse({ data: [{ id: 'a' }, { error: { message: 'invalid' } }] }, [{ to: ['x@a.co'] }, { to: ['y@b.co'] }]);
  assert.equal(out.sent.length, 1);
  assert.equal(out.failed[0].email, 'y@b.co');
});
