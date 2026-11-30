'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { validateServerBaseUrl, parseServerInviteLink, toServerInviteLink } = require('../src/server-config');

test('accepts a clean https origin and normalizes it', () => {
  assert.equal(validateServerBaseUrl('https://ops.example.com'), 'https://ops.example.com');
  assert.equal(validateServerBaseUrl('  https://ops.example.com/  '), 'https://ops.example.com');
});

test('rejects http, credentials, paths, query and empty input', () => {
  assert.throws(() => validateServerBaseUrl('http://ops.example.com'), /SERVER_URL_MUST_USE_HTTPS/);
  assert.throws(() => validateServerBaseUrl('https://user:pass@ops.example.com'), /SERVER_URL_MUST_NOT_CONTAIN_CREDENTIALS/);
  assert.throws(() => validateServerBaseUrl('https://ops.example.com/api'), /SERVER_URL_MUST_BE_ORIGIN_ONLY/);
  assert.throws(() => validateServerBaseUrl('https://ops.example.com/?x=1'), /SERVER_URL_MUST_BE_ORIGIN_ONLY/);
  assert.throws(() => validateServerBaseUrl(''), /SERVER_URL_REQUIRED/);
  assert.throws(() => validateServerBaseUrl('not a url'), /SERVER_URL_INVALID/);
});

test('invite link roundtrip parses to the origin only', () => {
  const link = toServerInviteLink('https://ops.example.com');
  assert.equal(link, 'opscore://server/' + encodeURIComponent('https://ops.example.com'));
  assert.equal(parseServerInviteLink(link), 'https://ops.example.com');
});

test('invite link rejects wrong scheme, wrong host and embedded credentials', () => {
  assert.throws(() => parseServerInviteLink('myapp://server/https%3A%2F%2Fops.example.com'), /SERVER_INVITE_SCHEME_INVALID/);
  assert.throws(() => parseServerInviteLink('opscore://other/https%3A%2F%2Fops.example.com'), /SERVER_INVITE_PATH_INVALID/);
  assert.throws(() => parseServerInviteLink('opscore://server/https%3A%2F%2Fuser%3Apass%40ops.example.com'), /SERVER_URL_MUST_NOT_CONTAIN_CREDENTIALS/);
  assert.throws(() => parseServerInviteLink(''), /SERVER_INVITE_REQUIRED/);
});
