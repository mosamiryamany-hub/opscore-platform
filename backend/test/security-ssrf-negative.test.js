'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const dns = require('node:dns').promises;
const https = require('node:https');
const { EventEmitter } = require('node:events');
const {
  validateWebhookUrl,
  resolvePublicWebhookHost,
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

test('DNS resolution rejects mixed public and private A/AAAA results (rebinding-safe)', async () => {
  const originalLookup = dns.lookup;
  const calls = [];
  dns.lookup = async (hostname, options) => {
    calls.push({ hostname, options });
    return [
      { address: '93.184.216.34', family: 4 },
      { address: '169.254.169.254', family: 4 }
    ];
  };
  try {
    await assert.rejects(
      () => resolvePublicWebhookHost('hooks.example.test'),
      error => error && error.message === 'WEBHOOK_TARGET_FORBIDDEN'
    );
    assert.deepEqual(calls, [{ hostname: 'hooks.example.test', options: { all: true, verbatim: true } }]);
  } finally {
    dns.lookup = originalLookup;
  }
});

test('DNS resolution fails closed for empty and private IPv6 answers', async () => {
  const originalLookup = dns.lookup;
  try {
    dns.lookup = async () => [];
    await assert.rejects(() => resolvePublicWebhookHost('empty.example.test'), /WEBHOOK_TARGET_FORBIDDEN/);
    dns.lookup = async () => [{ address: 'fe80::1', family: 6 }];
    await assert.rejects(() => resolvePublicWebhookHost('link-local.example.test'), /WEBHOOK_TARGET_FORBIDDEN/);
  } finally {
    dns.lookup = originalLookup;
  }
});

test('pinned HTTPS request ignores later DNS changes and rejects IPv6-targeted redirects', async () => {
  const originalRequest = https.request;
  let requestOptions;
  let callbackLookup;
  https.request = (options, onResponse) => {
    requestOptions = options;
    const request = new EventEmitter();
    request.write = () => {};
    request.end = () => {
      options.lookup(options.hostname, {}, (error, address, family) => {
        callbackLookup = { error: error && error.message, address, family };
        const response = new EventEmitter();
        response.statusCode = 302;
        response.resume = () => {};
        onResponse(response);
        process.nextTick(() => response.emit('end'));
      });
    };
    request.destroy = error => request.emit('error', error);
    return request;
  };
  try {
    await assert.rejects(
      () => httpsPostPinned('https://hooks.example.test/callback', '{}', {}, '93.184.216.34'),
      error => error && error.message === 'WEBHOOK_REDIRECT_FORBIDDEN' && error.statusCode === 302
    );
    assert.equal(requestOptions.hostname, 'hooks.example.test');
    assert.equal(requestOptions.servername, 'hooks.example.test');
    assert.deepEqual(callbackLookup, { error: null, address: '93.184.216.34', family: 4 });
  } finally {
    https.request = originalRequest;
  }
});

test('IPv4-mapped IPv6 and invalid literal addresses cannot be pinned', async () => {
  await assert.rejects(
    () => httpsPostPinned('https://hooks.example.test/callback', '{}', {}, '::ffff:7f00:1'),
    /WEBHOOK_TARGET_FORBIDDEN/
  );
  await assert.rejects(
    () => httpsPostPinned('https://hooks.example.test/callback', '{}', {}, 'not-an-ip'),
    /WEBHOOK_TARGET_FORBIDDEN/
  );
});


test('IPv6 webhook targets reject site-local, NAT64, IETF, documentation and transition ranges', () => {
  for (const address of [
    'fec0::1',
    '64:ff9b::a9fe:a9fe',
    '2001:0::1',
    '2001:db8::1',
    '2001:2::1',
    '2001:20::1',
    '2002:7f00:1::1',
    '3fff:0::1'
  ]) {
    assert.equal(isPrivateAddress(address), true, address + ' must not be treated as a public webhook target');
  }
  assert.equal(isPrivateAddress('2001:4860:4860::8888'), false, 'ordinary public global-unicast IPv6 remains eligible');
});

test('DNS resolution rejects a special-purpose IPv6 answer even when a public IPv4 answer is also returned', async () => {
  const originalLookup = dns.lookup;
  dns.lookup = async () => [
    { address: '93.184.216.34', family: 4 },
    { address: '64:ff9b::a9fe:a9fe', family: 6 }
  ];
  try {
    await assert.rejects(
      () => resolvePublicWebhookHost('mixed-public-special.example'),
      /WEBHOOK_TARGET_FORBIDDEN/
    );
  } finally {
    dns.lookup = originalLookup;
  }
});
