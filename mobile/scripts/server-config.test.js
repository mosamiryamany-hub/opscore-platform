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


const fs = require('node:fs');
const path = require('node:path');
const appSource = fs.readFileSync(path.join(__dirname, '..', 'App.js'), 'utf8');

test('login UI exposes secure manual self-hosted server configuration', () => {
  assert.match(appSource, /Save server address/);
  assert.match(appSource, /setServerBaseUrl\(serverAddress\)/);
  assert.match(appSource, /Use build-configured server/);
});

test('app bootstrap restores saved server before reading persisted auth', () => {
  const restoreAt = appSource.indexOf('await loadServerBaseUrl()');
  const authAt = appSource.indexOf('const a = await loadAuth()');
  assert.ok(restoreAt >= 0 && authAt > restoreAt);
});

test('incoming server invitation logs out old origin and clears old auth before switching', () => {
  assert.match(appSource, /Linking\.getInitialURL\(\)/);
  assert.match(appSource, /Linking\.addEventListener\('url'/);
  const handlerStart = appSource.indexOf('const receiveServerInvite');
  const handlerEnd = appSource.indexOf('const onNetwork', handlerStart);
  const handler = appSource.slice(handlerStart, handlerEnd);
  assert.ok(handlerStart >= 0 && handlerEnd > handlerStart);
  assert.ok(handler.indexOf('await api.logout()') < handler.indexOf('await clearAuth()'));
  assert.ok(handler.indexOf('await clearAuth()') < handler.indexOf('await setServerBaseUrl(origin)'));
});
