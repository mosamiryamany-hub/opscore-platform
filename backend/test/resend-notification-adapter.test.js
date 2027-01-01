'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const https = require('node:https');
const { sendEmail, providerStatus } = require('../src/adapters/notifications');

test('Resend adapter sends the owner approval email and reports provider configuration', async () => {
  const originalRequest = https.request;
  const previous = {
    provider: process.env.OPSC_NOTIFY_EMAIL_PROVIDER,
    key: process.env.OPSC_NOTIFY_EMAIL_API_KEY,
    from: process.env.OPSC_NOTIFY_EMAIL_FROM
  };
  let requestOptions;
  let requestBody = '';
  process.env.OPSC_NOTIFY_EMAIL_PROVIDER = 'resend';
  process.env.OPSC_NOTIFY_EMAIL_API_KEY = 'test-resend-key';
  process.env.OPSC_NOTIFY_EMAIL_FROM = 'OpsCore <auth@example.test>';

  https.request = (options, callback) => {
    requestOptions = options;
    const req = new EventEmitter();
    req.write = chunk => { requestBody += chunk.toString(); };
    req.end = () => {
      const response = new EventEmitter();
      response.statusCode = 202;
      callback(response);
      process.nextTick(() => {
        response.emit('data', Buffer.from('{"id":"email_test_123"}'));
        response.emit('end');
      });
    };
    req.destroy = () => {};
    return req;
  };

  try {
    const result = await sendEmail({
      to: 'owner@example.test',
      subject: 'OpsCore sign-in approval required',
      text: 'Approve this sign-in request.'
    });
    assert.deepEqual(result, { provider: 'resend', status: 'accepted', statusCode: 202, id: 'email_test_123' });
    assert.equal(requestOptions.hostname, 'api.resend.com');
    assert.equal(requestOptions.path, '/emails');
    assert.equal(requestOptions.headers.authorization, 'Bearer test-resend-key');
    assert.deepEqual(JSON.parse(requestBody), {
      from: 'OpsCore <auth@example.test>',
      to: ['owner@example.test'],
      subject: 'OpsCore sign-in approval required',
      text: 'Approve this sign-in request.'
    });
    const status = providerStatus();
    assert.equal(status.email.provider, 'resend');
    assert.equal(status.email.configured, true);
    assert.equal(status.email.readiness, 'credentials_present_connectivity_unverified');
  } finally {
    https.request = originalRequest;
    for (const [key, name] of [
      ['provider', 'OPSC_NOTIFY_EMAIL_PROVIDER'],
      ['key', 'OPSC_NOTIFY_EMAIL_API_KEY'],
      ['from', 'OPSC_NOTIFY_EMAIL_FROM']
    ]) {
      if (previous[key] === undefined) delete process.env[name];
      else process.env[name] = previous[key];
    }
  }
});

test('owner approval email readiness fails closed when API key or verified sender is missing', () => {
  const previous = {
    provider: process.env.OPSC_NOTIFY_EMAIL_PROVIDER,
    key: process.env.OPSC_NOTIFY_EMAIL_API_KEY,
    from: process.env.OPSC_NOTIFY_EMAIL_FROM
  };
  try {
    process.env.OPSC_NOTIFY_EMAIL_PROVIDER = 'resend';
    process.env.OPSC_NOTIFY_EMAIL_API_KEY = 'test-resend-key';
    delete process.env.OPSC_NOTIFY_EMAIL_FROM;
    let status = providerStatus();
    assert.equal(status.email.configured, false);
    assert.equal(status.email.readiness, 'credentials_missing');

    delete process.env.OPSC_NOTIFY_EMAIL_API_KEY;
    process.env.OPSC_NOTIFY_EMAIL_FROM = 'OpsCore <auth@example.test>';
    status = providerStatus();
    assert.equal(status.email.configured, false);
    assert.equal(status.email.readiness, 'credentials_missing');
  } finally {
    for (const [key, name] of [
      ['provider', 'OPSC_NOTIFY_EMAIL_PROVIDER'],
      ['key', 'OPSC_NOTIFY_EMAIL_API_KEY'],
      ['from', 'OPSC_NOTIFY_EMAIL_FROM']
    ]) {
      if (previous[key] === undefined) delete process.env[name];
      else process.env[name] = previous[key];
    }
  }
});


test('Resend adapter preserves the RESEND_API_KEY alias for independent notifications', async () => {
  const originalRequest = https.request;
  const previous = {
    provider: process.env.OPSC_NOTIFY_EMAIL_PROVIDER,
    key: process.env.OPSC_NOTIFY_EMAIL_API_KEY,
    resendKey: process.env.RESEND_API_KEY,
    from: process.env.OPSC_NOTIFY_EMAIL_FROM
  };
  let requestOptions;
  process.env.OPSC_NOTIFY_EMAIL_PROVIDER = 'resend';
  delete process.env.OPSC_NOTIFY_EMAIL_API_KEY;
  process.env.RESEND_API_KEY = 'test-resend-fallback-key';
  process.env.OPSC_NOTIFY_EMAIL_FROM = 'OpsCore <notify@example.test>';
  https.request = (options, callback) => {
    requestOptions = options;
    const req = new EventEmitter();
    req.write = () => {};
    req.end = () => {
      const response = new EventEmitter();
      response.statusCode = 202;
      callback(response);
      process.nextTick(() => response.emit('end'));
    };
    req.destroy = () => {};
    return req;
  };
  try {
    const result = await sendEmail({ to: 'owner@example.test', subject: 'Notification', text: 'Independent notification.' });
    assert.equal(result.status, 'accepted');
    assert.equal(requestOptions.headers.authorization, 'Bearer test-resend-fallback-key');
    assert.equal(providerStatus().email.configured, true);
  } finally {
    https.request = originalRequest;
    for (const [name, value] of Object.entries({
      OPSC_NOTIFY_EMAIL_PROVIDER: previous.provider,
      OPSC_NOTIFY_EMAIL_API_KEY: previous.key,
      RESEND_API_KEY: previous.resendKey,
      OPSC_NOTIFY_EMAIL_FROM: previous.from
    })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});


test('Gmail adapter forwards List-Unsubscribe headers into the RFC 5322 message', async () => {
  const originalRequest = https.request;
  const requests = [];
  https.request = (options, callback) => {
    const request = { options, body: '' };
    requests.push(request);
    const req = new EventEmitter();
    req.write = chunk => { request.body += chunk.toString(); };
    req.end = () => {
      const response = new EventEmitter();
      response.statusCode = 200;
      callback(response);
      process.nextTick(() => {
        response.emit('data', Buffer.from(requests.length === 1
          ? '{"access_token":"test-access-token","expires_in":3600}'
          : '{"id":"gmail-message-test"}'));
        response.emit('end');
      });
    };
    req.destroy = () => {};
    return req;
  };
  try {
    const result = await sendEmail({
      to: 'subscriber@example.test',
      subject: 'OpsCore newsletter',
      text: 'Approved newsletter content.',
      headers: {
        'List-Unsubscribe': '<https://example.test/unsubscribe?token=opaque>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        'Precedence': 'bulk'
      }
    }, {
      provider: 'gmail',
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
      refreshToken: 'test-refresh-token',
      from: 'owner@gmail.com'
    });
    assert.equal(result.provider, 'gmail');
    assert.equal(result.status, 'accepted');
    assert.equal(result.messageId, 'gmail-message-test');
    assert.equal(requests.length, 2);
    assert.equal(requests[1].options.hostname, 'gmail.googleapis.com');
    const raw = JSON.parse(requests[1].body).raw;
    const mime = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    assert.match(mime, /^List-Unsubscribe: <https:\/\/example\.test\/unsubscribe\?token=opaque>$/m);
    assert.match(mime, /^List-Unsubscribe-Post: List-Unsubscribe=One-Click$/m);
    assert.match(mime, /^Precedence: bulk$/m);
  } finally {
    https.request = originalRequest;
  }
});

test('Gmail adapter rejects unsafe custom headers before making network requests', async () => {
  const originalRequest = https.request;
  let calls = 0;
  https.request = () => { calls += 1; throw new Error('NETWORK_MUST_NOT_BE_CALLED'); };
  try {
    await assert.rejects(
      sendEmail({ to: 'subscriber@example.test', subject: 'Test', text: 'Body', headers: { 'List-Unsubscribe': '<https://x.test>\r\nBcc: victim@example.test' } }, {
        provider: 'gmail', clientId: 'id', clientSecret: 'secret',
        refreshToken: 'refresh', from: 'owner@gmail.com'
      }),
      error => error && error.code === 'EMAIL_HEADERS_INVALID'
    );
    assert.equal(calls, 0);
  } finally {
    https.request = originalRequest;
  }
});


test('Gmail adapter rejects non-newsletter transport headers', async () => {
  const originalRequest = https.request;
  let calls = 0;
  https.request = () => { calls += 1; throw new Error('NETWORK_MUST_NOT_BE_CALLED'); };
  try {
    await assert.rejects(
      sendEmail({ to: 'subscriber@example.test', subject: 'Test', text: 'Body', headers: { Bcc: 'hidden@example.test' } }, {
        provider: 'gmail', clientId: 'id', clientSecret: 'secret',
        refreshToken: 'refresh', from: 'owner@gmail.com'
      }),
      error => error && error.code === 'EMAIL_HEADERS_INVALID'
    );
    assert.equal(calls, 0);
  } finally {
    https.request = originalRequest;
  }
});
