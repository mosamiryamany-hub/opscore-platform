'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const dns = require('node:dns').promises;
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const {
  validateWebhookUrl,
  resolvePublicWebhookHost,
  isPrivateAddress,
  httpsPostPinned
} = require('../src/security');

function rejects(fn, code) {
  assert.throws(fn, error => {
    assert.equal(error && error.message, code);
    return true;
  });
}

test('webhook URL rejects loopback, RFC1918, link-local metadata and mapped IPv6', () => {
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
    'https://app.localhost/cb',
    'https://[::ffff:7f00:1]/'
  ]) {
    rejects(() => validateWebhookUrl(url), 'WEBHOOK_TARGET_FORBIDDEN');
  }
});

test('webhook URL rejects trailing-dot and alternate internal hostname forms', () => {
  for (const host of [
    'localhost.',
    'service.local.',
    'service.internal.',
    'metadata.intranet.',
    'endpoint.corp.',
    'router.home.',
    'service.lan.'
  ]) {
    rejects(() => validateWebhookUrl('https://' + host + '/hook'), 'WEBHOOK_TARGET_FORBIDDEN');
  }
});

test('webhook URL rejects http, userinfo and alternate numeric host forms', () => {
  rejects(() => validateWebhookUrl('http://example.com/'), 'WEBHOOK_URL_INVALID');
  rejects(() => validateWebhookUrl('https://user:pass@example.com/'), 'WEBHOOK_URL_INVALID');
  rejects(() => validateWebhookUrl('https://2130706433/'), 'WEBHOOK_TARGET_FORBIDDEN');
  rejects(() => validateWebhookUrl('https://0x7f000001/'), 'WEBHOOK_TARGET_FORBIDDEN');
});

test('webhook URL canonicalizes public trailing-dot DNS names', () => {
  assert.equal(
    validateWebhookUrl('https://hooks.example.com./callback'),
    'https://hooks.example.com/callback'
  );
});

test('isPrivateAddress covers IPv4-mapped and unique-local IPv6', () => {
  assert.equal(isPrivateAddress('127.0.0.1'), true);
  assert.equal(isPrivateAddress('10.0.0.1'), true);
  assert.equal(isPrivateAddress('fc00::1'), true);
  assert.equal(isPrivateAddress('fe80::1'), true);
  assert.equal(isPrivateAddress('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateAddress('::ffff:7f00:1'), true);
  assert.equal(isPrivateAddress('::192.168.1.1'), true);
  assert.equal(isPrivateAddress('64:ff9b::7f00:1'), true);
  assert.equal(isPrivateAddress('2002:7f00:1::'), true);
  assert.equal(isPrivateAddress('fec0::1'), true);
  assert.equal(isPrivateAddress('2001:db8::1'), true);
  assert.equal(isPrivateAddress('3fff::1'), true);
  assert.equal(isPrivateAddress('192.88.99.1'), true);
  assert.equal(isPrivateAddress('192.31.196.1'), true);
  assert.equal(isPrivateAddress('8.8.8.8'), false);
  assert.equal(isPrivateAddress('2001:4860:4860::8888'), false);
});

test('httpsPostPinned refuses private or non-IP pinned addresses without opening a socket', async () => {
  await assert.rejects(
    () => httpsPostPinned('https://example.com/h', '{}', {}, '127.0.0.1'),
    error => error && error.message === 'WEBHOOK_TARGET_FORBIDDEN'
  );
  await assert.rejects(
    () => httpsPostPinned('https://example.com/h', '{}', {}, 'not-an-ip'),
    error => error && error.message === 'WEBHOOK_TARGET_FORBIDDEN'
  );
  await assert.rejects(
    () => httpsPostPinned('https://localhost/h', '{}', {}, '93.184.216.34'),
    error => error && error.message === 'WEBHOOK_TARGET_FORBIDDEN'
  );
});

test('DNS resolution rejects reserved internal hostnames before querying DNS', async () => {
  const originalLookup = dns.lookup;
  let called = false;
  dns.lookup = async () => {
    called = true;
    return [{ address: '93.184.216.34', family: 4 }];
  };
  try {
    for (const host of ['service.intranet', 'endpoint.corp', 'router.home', 'service.lan']) {
      await assert.rejects(
        () => resolvePublicWebhookHost(host),
        error => error && error.message === 'WEBHOOK_TARGET_FORBIDDEN'
      );
    }
    assert.equal(called, false, 'reserved internal names must be rejected before network DNS resolution');
  } finally {
    dns.lookup = originalLookup;
  }
});

test('DNS resolution rejects mixed public/private answers and normalizes trailing dots', async () => {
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
      () => resolvePublicWebhookHost('hooks.example.test.'),
      error => error && error.message === 'WEBHOOK_TARGET_FORBIDDEN'
    );
    assert.deepEqual(calls, [{
      hostname: 'hooks.example.test',
      options: { all: true, verbatim: true }
    }]);
  } finally {
    dns.lookup = originalLookup;
  }
});

test('DNS resolution fails closed for empty, malformed and private IPv6 answers', async () => {
  const originalLookup = dns.lookup;
  try {
    dns.lookup = async () => [];
    await assert.rejects(() => resolvePublicWebhookHost('empty.example.test'), /WEBHOOK_TARGET_FORBIDDEN/);
    dns.lookup = async () => [{ address: 'not-an-ip', family: 0 }];
    await assert.rejects(() => resolvePublicWebhookHost('bad.example.test'), /WEBHOOK_TARGET_FORBIDDEN/);
    dns.lookup = async () => [{ address: 'fe80::1', family: 6 }];
    await assert.rejects(() => resolvePublicWebhookHost('link-local.example.test'), /WEBHOOK_TARGET_FORBIDDEN/);
  } finally {
    dns.lookup = originalLookup;
  }
});

test('pinned HTTPS request refuses redirects and uses only its validated IP pin', async () => {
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

test('pinned HTTPS request rejects a lookup hostname different from the URL hostname', async () => {
  const originalRequest = https.request;
  https.request = options => {
    const request = new EventEmitter();
    request.write = () => {};
    request.end = () => {
      options.lookup('different.example.test', {}, error => {
        process.nextTick(() => request.emit('error', error));
      });
    };
    request.destroy = error => request.emit('error', error);
    return request;
  };
  try {
    await assert.rejects(
      () => httpsPostPinned('https://hooks.example.test/callback', '{}', {}, '93.184.216.34'),
      error => error && error.message === 'WEBHOOK_TARGET_HOST_MISMATCH'
    );
  } finally {
    https.request = originalRequest;
  }
});

test('outbound worker validates, resolves, then sends through the pinned HTTPS function', () => {
  const workerPath = path.resolve(__dirname, '../scripts/postgres-webhook-worker.js');
  const worker = fs.readFileSync(workerPath, 'utf8');
  const validateIndex = worker.indexOf('validateWebhookUrl(delivery.endpoint.url)');
  const resolveIndex = worker.indexOf('resolvePublicWebhookHost(new URL(endpointUrl).hostname)', validateIndex);
  const sendIndex = worker.indexOf('httpsPostPinned(endpointUrl', resolveIndex);
  assert.ok(validateIndex >= 0, 'worker must validate the stored webhook URL');
  assert.ok(resolveIndex > validateIndex, 'worker must resolve only the validated hostname');
  assert.ok(sendIndex > resolveIndex, 'worker must send only after public DNS resolution and pinning');
  const classify = worker.match(/function classifyError\(error\) \{([\s\S]*?)\n\}/);
  assert.ok(classify, 'worker must retain a fail-closed error classifier');
  assert.match(classify[1], /WEBHOOK_REDIRECT_FORBIDDEN/);
  assert.match(classify[1], /WEBHOOK_TARGET_HOST_MISMATCH/);
});
