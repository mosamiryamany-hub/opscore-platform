'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateWebhookUrl,
  isPrivateAddress,
  httpsPostPinned
} = require('../src/security');

function rejects(fn, code) {
  assert.throws(fn, (err) => {
    assert.equal(err && err.message, code);
    return true;
  });
}

test('webhook URL rejects loopback, RFC1918, link-local metadata and localhost forms', () => {
  for (const url of [
    'https://127.0.0.1/',
    'https://localhost/hook',
    'https://[::1]/',
    'https://10.1.2.3/x',
    'https://192.168.0.9/x',
    'https://172.16.5.5/x',
    'https://169.254.169.254/latest/meta-data',
    'https://metadata.google.internal/',
    'https://service.internal/hooks',
    'https://app.localhost/cb'
  ]) {
    rejects(() => validateWebhookUrl(url), 'WEBHOOK_TARGET_FORBIDDEN');
  }
});

test('webhook URL rejects http, userinfo, decimal hosts and trailing-dot localhost', () => {
  rejects(() => validateWebhookUrl('http://example.com/'), 'WEBHOOK_URL_INVALID');
  rejects(() => validateWebhookUrl('https://user:pass@example.com/'), 'WEBHOOK_URL_INVALID');
  rejects(() => validateWebhookUrl('https://2130706433/'), 'WEBHOOK_TARGET_FORBIDDEN');
  rejects(() => validateWebhookUrl('https://0x7f000001/'), 'WEBHOOK_TARGET_FORBIDDEN');
});

test('webhook URL accepts a normal public https URL shape', () => {
  assert.equal(validateWebhookUrl('https://example.com/hooks'), 'https://example.com/hooks');
});

test('isPrivateAddress covers IPv4-mapped and unique-local IPv6', () => {
  assert.equal(isPrivateAddress('127.0.0.1'), true);
  assert.equal(isPrivateAddress('10.0.0.1'), true);
  assert.equal(isPrivateAddress('fc00::1'), true);
  assert.equal(isPrivateAddress('fe80::1'), true);
  assert.equal(isPrivateAddress('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateAddress('8.8.8.8'), false);
});

test('httpsPostPinned refuses private or non-IP pinned addresses without opening a socket', async () => {
  await assert.rejects(
    () => httpsPostPinned('https://example.com/h', '{}', {}, '127.0.0.1'),
    (err) => err && err.message === 'WEBHOOK_TARGET_FORBIDDEN'
  );
  await assert.rejects(
    () => httpsPostPinned('https://example.com/h', '{}', {}, 'not-an-ip'),
    (err) => err && err.message === 'WEBHOOK_TARGET_FORBIDDEN'
  );
});

test('webhook URL rejects intranet-style and corp/lan hostnames', () => {
  for (const url of [
    'https://svc.intranet/hooks',
    'https://api.corp/hooks',
    'https://files.lan/hooks',
    'https://nas.home/hooks'
  ]) {
    rejects(() => validateWebhookUrl(url), 'WEBHOOK_TARGET_FORBIDDEN');
  }
});

test('httpsPostPinned rejects http URL even with a public pin address', async () => {
  await assert.rejects(
    () => httpsPostPinned('http://example.com/h', '{}', {}, '8.8.8.8'),
    (err) => err && (err.message === 'WEBHOOK_URL_INVALID' || err.code === 'WEBHOOK_URL_INVALID')
  );
});
