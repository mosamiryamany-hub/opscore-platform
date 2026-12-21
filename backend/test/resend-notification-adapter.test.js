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
    assert.deepEqual(result, { provider: 'resend', status: 'accepted', statusCode: 202 });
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
