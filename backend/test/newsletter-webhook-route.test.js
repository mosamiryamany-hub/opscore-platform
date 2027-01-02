'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const routes = require('../src/newsletter-routes');

function signedRequest(payload, secret, id = 'evt_route_1', now = Date.now()) {
  const raw = Buffer.from(JSON.stringify(payload));
  const timestamp = String(Math.floor(now / 1000));
  const key = Buffer.from(secret.slice(6), 'base64');
  const signature = crypto.createHmac('sha256', key)
    .update(Buffer.concat([Buffer.from(id + '.' + timestamp + '.', 'utf8'), raw]))
    .digest('base64');
  const req = Readable.from([raw]);
  req.method = 'POST';
  req.headers = {
    'svix-id': id,
    'svix-timestamp': timestamp,
    'svix-signature': 'v1,' + signature
  };
  req.socket = { remoteAddress: '127.0.0.1' };
  return req;
}

function responseHarness() {
  const res = { statusCode: 0, headers: {}, body: '' };
  const io = {
    json(target, status, payload, headers = {}) {
      target.statusCode = status;
      target.headers = headers;
      target.body = JSON.stringify(payload);
      return target;
    },
    html(target, status, html, headers = {}) {
      target.statusCode = status;
      target.headers = headers;
      target.body = html;
      return target;
    },
    rateLimit() {}
  };
  return { res, io };
}

test('signed Resend complaint webhook suppresses each recipient through the idempotent DB function', async () => {
  const previous = process.env.OPSC_NOTIFY_RESEND_WEBHOOK_SECRET;
  const secret = 'whsec_' + Buffer.from('route-test-webhook-secret').toString('base64');
  process.env.OPSC_NOTIFY_RESEND_WEBHOOK_SECRET = secret;
  const calls = [];
  const store = { db: { query: async (sql, params) => {
    calls.push({ sql, params });
    return { rows: [{ status: 'processed' }] };
  } } };
  const req = signedRequest({
    type: 'email.complained',
    data: { to: ['Buyer@One.test', 'buyer@two.test'] }
  }, secret);
  const { res, io } = responseHarness();
  try {
    assert.equal(routes.isPublicNewsletterPath('/api/v1/newsletter/webhooks/resend'), true);
    await routes.handle(req, res, new URL('https://opscore.example/api/v1/newsletter/webhooks/resend'), store, io);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(JSON.parse(res.body), { status: 'processed' });
    assert.equal(calls.length, 2);
    assert.deepEqual(calls.map(x => x.params), [
      ['resend', 'evt_route_1', 'complained', 'buyer@one.test'],
      ['resend', 'evt_route_1', 'complained', 'buyer@two.test']
    ]);
    assert.ok(calls.every(x => x.sql.includes('opscore_newsletter_process_provider_event')));
  } finally {
    if (previous === undefined) delete process.env.OPSC_NOTIFY_RESEND_WEBHOOK_SECRET;
    else process.env.OPSC_NOTIFY_RESEND_WEBHOOK_SECRET = previous;
  }
});

test('unsigned Resend webhook is rejected before database access', async () => {
  const previous = process.env.OPSC_NOTIFY_RESEND_WEBHOOK_SECRET;
  process.env.OPSC_NOTIFY_RESEND_WEBHOOK_SECRET = 'whsec_' + Buffer.from('route-test-webhook-secret').toString('base64');
  let calls = 0;
  const store = { db: { query: async () => { calls++; return { rows: [] }; } } };
  const req = Readable.from([Buffer.from(JSON.stringify({ type: 'email.bounced', data: { to: ['buyer@example.test'] } }))]);
  req.method = 'POST';
  req.headers = {};
  req.socket = { remoteAddress: '127.0.0.1' };
  const { res, io } = responseHarness();
  try {
    await routes.handle(req, res, new URL('https://opscore.example/api/v1/newsletter/webhooks/resend'), store, io);
    assert.equal(res.statusCode, 401);
    assert.equal(calls, 0);
  } finally {
    if (previous === undefined) delete process.env.OPSC_NOTIFY_RESEND_WEBHOOK_SECRET;
    else process.env.OPSC_NOTIFY_RESEND_WEBHOOK_SECRET = previous;
  }
});
