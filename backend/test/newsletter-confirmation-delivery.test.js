'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const https = require('node:https');
const routes = require('../src/newsletter-routes');

function request(body) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = 'POST';
  req.headers = { host: 'opscore.example', 'x-forwarded-proto': 'https' };
  req.socket = { remoteAddress: '127.0.0.1' };
  return req;
}

function responseHarness() {
  const res = { statusCode: 0, body: '', headers: {} };
  const io = {
    json(target, status, payload, headers = {}) {
      target.statusCode = status;
      target.body = JSON.stringify(payload);
      target.headers = headers;
      return payload;
    },
    rateLimit() {}
  };
  return { res, io };
}

test('newsletter signup sends a real provider confirmation and one-click unsubscribe headers', async () => {
  const originalRequest = https.request;
  const previous = {
    provider: process.env.OPSC_NOTIFY_EMAIL_PROVIDER,
    key: process.env.OPSC_NOTIFY_EMAIL_API_KEY,
    from: process.env.OPSC_NOTIFY_EMAIL_FROM,
    origin: process.env.OPSC_NEWSLETTER_PUBLIC_ORIGIN
  };
  process.env.OPSC_NOTIFY_EMAIL_PROVIDER = 'resend';
  process.env.OPSC_NOTIFY_EMAIL_API_KEY = 'test-resend-key';
  process.env.OPSC_NOTIFY_EMAIL_FROM = 'OpsCore <newsletter@example.test>';
  process.env.OPSC_NEWSLETTER_PUBLIC_ORIGIN = 'https://opscore.example';
  let requestBody = '';
  let sqlParams;
  https.request = (options, callback) => {
    const req = new EventEmitter();
    req.write = chunk => { requestBody += chunk.toString(); };
    req.end = () => {
      const response = new EventEmitter();
      response.statusCode = 202;
      callback(response);
      process.nextTick(() => {
        response.emit('data', Buffer.from('{"id":"email-confirm-123"}'));
        response.emit('end');
      });
    };
    req.destroy = () => {};
    return req;
  };
  const store = { db: { async query(_sql, params) { sqlParams = params; return { rows: [{ status: 'pending' }] }; } } };
  const { res, io } = responseHarness();
  try {
    await routes.handle(request({ email: 'Buyer@Example.test' }), res,
      new URL('https://opscore.example/api/v1/newsletter/subscribe'), store, io);
    assert.equal(res.statusCode, 202);
    assert.deepEqual(JSON.parse(res.body), { status: 'pending_confirmation' });
    assert.equal(sqlParams[0], 'buyer@example.test');
    assert.match(requestBody, /Confirm your OpsCore newsletter subscription/);
    assert.match(requestBody, /List-Unsubscribe/);
    assert.match(requestBody, /List-Unsubscribe-Post/);
    assert.match(requestBody, /api\/v1\/newsletter\/confirm\?token=/);
    assert.equal(requestBody.includes('buyer@example.test'), true);
  } finally {
    https.request = originalRequest;
    for (const [name, value] of Object.entries({
      OPSC_NOTIFY_EMAIL_PROVIDER: previous.provider,
      OPSC_NOTIFY_EMAIL_API_KEY: previous.key,
      OPSC_NOTIFY_EMAIL_FROM: previous.from,
      OPSC_NEWSLETTER_PUBLIC_ORIGIN: previous.origin
    })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test('newsletter signup fails closed when confirmation delivery is rejected', async () => {
  const originalRequest = https.request;
  const previous = {
    provider: process.env.OPSC_NOTIFY_EMAIL_PROVIDER,
    key: process.env.OPSC_NOTIFY_EMAIL_API_KEY,
    from: process.env.OPSC_NOTIFY_EMAIL_FROM,
    origin: process.env.OPSC_NEWSLETTER_PUBLIC_ORIGIN
  };
  process.env.OPSC_NOTIFY_EMAIL_PROVIDER = 'resend';
  process.env.OPSC_NOTIFY_EMAIL_API_KEY = 'test-resend-key';
  process.env.OPSC_NOTIFY_EMAIL_FROM = 'OpsCore <newsletter@example.test>';
  process.env.OPSC_NEWSLETTER_PUBLIC_ORIGIN = 'https://opscore.example';
  https.request = (_options, callback) => {
    const req = new EventEmitter();
    req.write = () => {};
    req.end = () => {
      const response = new EventEmitter();
      response.statusCode = 403;
      callback(response);
      process.nextTick(() => {
        response.emit('data', Buffer.from('{"error":"sender_not_verified"}'));
        response.emit('end');
      });
    };
    req.destroy = () => {};
    return req;
  };
  const store = { db: { async query() { return { rows: [{ status: 'pending' }] }; } } };
  const { res, io } = responseHarness();
  try {
    await routes.handle(request({ email: 'buyer@example.test' }), res,
      new URL('https://opscore.example/api/v1/newsletter/subscribe'), store, io);
    assert.equal(res.statusCode, 503);
    assert.deepEqual(JSON.parse(res.body), { error: { code: 'NEWSLETTER_CONFIRMATION_DELIVERY_FAILED' } });
  } finally {
    https.request = originalRequest;
    for (const [name, value] of Object.entries({
      OPSC_NOTIFY_EMAIL_PROVIDER: previous.provider,
      OPSC_NOTIFY_EMAIL_API_KEY: previous.key,
      OPSC_NOTIFY_EMAIL_FROM: previous.from,
      OPSC_NEWSLETTER_PUBLIC_ORIGIN: previous.origin
    })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
