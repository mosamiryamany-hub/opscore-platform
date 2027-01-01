'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const nl = require('../src/newsletter');
const routes = require('../src/newsletter-routes');

const rawSecret = Buffer.from('opscore-resend-webhook-test-secret');
const webhookSecret = 'whsec_' + rawSecret.toString('base64');

function signedHeaders(rawBody, { id = 'msg_webhook_test_001', now = Date.now(), secret = rawSecret } = {}) {
  const timestamp = String(Math.floor(now / 1000));
  const signature = crypto.createHmac('sha256', secret)
    .update(Buffer.concat([Buffer.from(id + '.' + timestamp + '.', 'utf8'), Buffer.from(rawBody)]))
    .digest('base64');
  return {
    'svix-id': id,
    'svix-timestamp': timestamp,
    'svix-signature': 'v1,' + signature
  };
}

function makeRequest(body, headers) {
  const req = Readable.from([Buffer.from(body)]);
  req.method = 'POST';
  req.headers = headers;
  req.socket = { remoteAddress: '127.0.0.1' };
  return req;
}

function makeResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    writeHead(status, headers = {}) { this.statusCode = status; this.headers = headers; },
    end(body = '') { this.body = String(body); }
  };
}

async function callWebhook({ body, headers, sqlResult = 'processed', dbAvailable = true }) {
  const calls = [];
  const store = dbAvailable ? {
    db: {
      async query(query, params) {
        calls.push({ query, params });
        return { rows: [{ status: sqlResult }] };
      }
    }
  } : {};
  const req = makeRequest(body, headers);
  const res = makeResponse();
  const oldSecret = process.env.OPSC_NOTIFY_RESEND_WEBHOOK_SECRET;
  process.env.OPSC_NOTIFY_RESEND_WEBHOOK_SECRET = webhookSecret;
  try {
    await routes.handle(req, res, new URL('https://opscore.example/api/v1/newsletter/webhooks/resend'), store, {
      json(response, status, payload, responseHeaders = {}) {
        response.statusCode = status;
        response.headers = responseHeaders;
        response.payload = payload;
        response.end(JSON.stringify(payload));
        return payload;
      },
      html() { throw new Error('unexpected HTML response'); },
      rateLimit() {}
    });
  } finally {
    if (oldSecret === undefined) delete process.env.OPSC_NOTIFY_RESEND_WEBHOOK_SECRET;
    else process.env.OPSC_NOTIFY_RESEND_WEBHOOK_SECRET = oldSecret;
  }
  return { res, calls };
}

test('Resend/Svix verifier accepts the exact raw-body signature and multiple v1 signatures', () => {
  const body = JSON.stringify({ type: 'email.bounced', data: { to: ['buyer@example.test'] } });
  const headers = signedHeaders(body);
  const second = signedHeaders(body, { id: headers['svix-id'], now: Number(headers['svix-timestamp']) * 1000 });
  assert.deepEqual(nl.verifyResendWebhook(Buffer.from(body), headers, webhookSecret, Number(headers['svix-timestamp']) * 1000), {
    ok: true,
    id: headers['svix-id']
  });
  const withMultiple = { ...headers, 'svix-signature': 'v1,invalid v1,' + second['svix-signature'].slice(3) };
  assert.equal(nl.verifyResendWebhook(Buffer.from(body), withMultiple, webhookSecret, Number(headers['svix-timestamp']) * 1000).ok, true);
});

test('Resend/Svix verifier rejects modified bytes, missing headers, stale timestamps and wrong secrets', () => {
  const body = '{"type":"email.bounced","data":{"to":["buyer@example.test"]}}';
  const headers = signedHeaders(body);
  const now = Number(headers['svix-timestamp']) * 1000;
  assert.equal(nl.verifyResendWebhook(Buffer.from(body + ' '), headers, webhookSecret, now).code, 'NEWSLETTER_WEBHOOK_SIGNATURE_INVALID');
  assert.equal(nl.verifyResendWebhook(Buffer.from(body), { 'svix-id': 'x' }, webhookSecret, now).code, 'NEWSLETTER_WEBHOOK_HEADERS_MISSING');
  const stale = signedHeaders(body, { now: now - 10 * 60 * 1000 });
  assert.equal(nl.verifyResendWebhook(Buffer.from(body), stale, webhookSecret, now).code, 'NEWSLETTER_WEBHOOK_TIMESTAMP_STALE');
  assert.equal(nl.verifyResendWebhook(Buffer.from(body), headers, 'whsec_' + Buffer.from('wrong-secret').toString('base64'), now).code, 'NEWSLETTER_WEBHOOK_SIGNATURE_INVALID');
  assert.equal(nl.verifyResendWebhook(Buffer.from(body), headers, '', now).code, 'NEWSLETTER_WEBHOOK_SECRET_MISSING');
});

test('signed bounce webhook suppresses each normalized recipient through the idempotent database function', async () => {
  const body = JSON.stringify({
    type: 'email.bounced',
    data: { to: ['Buyer@Example.test', 'second@example.test', 'Buyer@Example.test'] }
  });
  const headers = signedHeaders(body);
  const { res, calls } = await callWebhook({ body, headers });
  assert.equal(res.statusCode, 200);
  assert.equal(res.payload.status, 'processed');
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map(c => c.params), [
    ['resend', headers['svix-id'], 'bounced', 'buyer@example.test'],
    ['resend', headers['svix-id'], 'bounced', 'second@example.test']
  ]);
  assert.ok(calls.every(c => c.query.includes('opscore_newsletter_process_provider_event')));
});

test('signed complaint webhook is processed, duplicate delivery is acknowledged, and bad signatures never reach SQL', async () => {
  const body = JSON.stringify({ type: 'email.complained', data: { email: 'complaint@example.test' } });
  const headers = signedHeaders(body);
  const first = await callWebhook({ body, headers, sqlResult: 'processed' });
  assert.equal(first.res.statusCode, 200);
  assert.deepEqual(first.calls[0].params, ['resend', headers['svix-id'], 'complained', 'complaint@example.test']);

  const duplicate = await callWebhook({ body, headers, sqlResult: 'duplicate' });
  assert.equal(duplicate.res.statusCode, 200);
  assert.equal(duplicate.res.payload.status, 'duplicate');

  const invalid = await callWebhook({ body, headers: { ...headers, 'svix-signature': 'v1,forged' } });
  assert.equal(invalid.res.statusCode, 401);
  assert.equal(invalid.calls.length, 0);
});

test('webhook processing fails closed when the database is unavailable', async () => {
  const body = JSON.stringify({ type: 'email.bounced', data: { to: ['buyer@example.test'] } });
  const headers = signedHeaders(body);
  const { res, calls } = await callWebhook({ body, headers, dbAvailable: false });
  assert.equal(res.statusCode, 503);
  assert.equal(res.payload.error.code, 'NEWSLETTER_DB_UNAVAILABLE');
  assert.equal(calls.length, 0);
});

test('migration persists provider event idempotency under RLS with no PUBLIC access', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'postgres', '130_newsletter_dispatch_plane.sql'), 'utf8');
  assert.match(sql, /PRIMARY KEY \(provider, event_id, email\)/);
  assert.match(sql, /ON CONFLICT \(provider, event_id, email\) DO NOTHING/);
  assert.match(sql, /IF v_inserted = 0 THEN RETURN 'duplicate'/);
  assert.match(sql, /PERFORM public\.opscore_newsletter_suppress\(v_email, v_reason\)/);
  assert.match(sql, /ALTER TABLE public\.newsletter_provider_events FORCE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.newsletter_provider_events FROM PUBLIC/);
});
