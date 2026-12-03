'use strict';
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert');
const { validateServerBaseUrl, assertServerOriginChangeAllowed, parseServerInviteLink, toServerInviteLink } = require('../src/server-config');
const { createServerScopedSyncScope, createLegacySyncScope } = require('../src/sync-scope');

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

test('authenticated sessions cannot switch server origins before signing out', () => {
  assert.equal(
    assertServerOriginChangeAllowed('https://ops.example.com/', 'https://ops.example.com', true),
    'https://ops.example.com'
  );
  assert.throws(
    () => assertServerOriginChangeAllowed('https://ops.example.com', 'https://other.example.com', true),
    /SERVER_CHANGE_REQUIRES_SIGN_OUT/
  );
  assert.throws(
    () => assertServerOriginChangeAllowed('', 'https://other.example.com', true),
    /SERVER_CHANGE_REQUIRES_SIGN_OUT/
  );
  assert.equal(
    assertServerOriginChangeAllowed('https://ops.example.com', 'https://other.example.com', false),
    'https://other.example.com'
  );
});

test('offline sync scope is bound to normalized server origin and authenticated identity', () => {
  const first = createServerScopedSyncScope('https://ops.example.com/', 'user-1', 'org-1');
  assert.equal(first, createServerScopedSyncScope('https://OPS.EXAMPLE.COM', 'user-1', 'org-1'));
  assert.notEqual(first, createServerScopedSyncScope('https://other.example.com', 'user-1', 'org-1'));
  assert.notEqual(first, createServerScopedSyncScope('https://ops.example.com', 'user-2', 'org-1'));
  assert.notEqual(first, createServerScopedSyncScope('https://ops.example.com', 'user-1', 'org-2'));
  assert.throws(() => createServerScopedSyncScope('http://ops.example.com', 'user-1', 'org-1'), /SERVER_URL_MUST_USE_HTTPS/);
  assert.throws(() => createServerScopedSyncScope('https://ops.example.com', '', 'org-1'), /MOBILE_SYNC_IDENTITY_REQUIRED/);
  assert.equal(createLegacySyncScope('user-1', 'org-1'), 'user-1:org-1');
});

test('sync replay compares the canonical server-origin and tenant scope used at login', () => {
  const syncSource = fs.readFileSync(path.join(__dirname, '../src/sync.js'), 'utf8');
  assert.match(syncSource, /import \\{ api, apiBase \\} from ['\"]\\.\\/api['\"]/);
  assert.match(syncSource, /import \\{ createServerScopedSyncScope \\} from ['\"]\\.\\/sync-scope['\"]/);
  assert.match(syncSource, /function authScope\\(auth\\) \\{\\s*return createServerScopedSyncScope\\(apiBase\\(\\), auth\\?\\.userId, auth\\?\\.organizationId\\);\\s*\\}/);
});
