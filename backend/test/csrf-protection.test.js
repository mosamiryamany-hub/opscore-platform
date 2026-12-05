'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { csrfCookieOriginDenial } = require('../src/csrf-protection');

const publicOrigin = 'https://ops.example.test';
const sessionCookie = '__Host-opscore_session=opaque-session';

test('safe methods do not invoke the cookie CSRF origin gate', () => {
  assert.equal(csrfCookieOriginDenial({
    method: 'GET',
    headers: { cookie: sessionCookie, origin: 'https://evil.example' }
  }, publicOrigin), null);
});

test('cookie-authenticated mutation accepts only the exact configured origin', () => {
  assert.equal(csrfCookieOriginDenial({
    method: 'POST',
    headers: { cookie: sessionCookie, origin: publicOrigin, 'sec-fetch-site': 'same-origin' }
  }, publicOrigin), null);
  assert.equal(csrfCookieOriginDenial({
    method: 'PATCH',
    headers: { cookie: sessionCookie, origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }
  }, publicOrigin), 'CSRF_ORIGIN_REJECTED');
});

test('cookie-authenticated mutation rejects a missing Origin header', () => {
  assert.equal(csrfCookieOriginDenial({
    method: 'DELETE',
    headers: { cookie: sessionCookie }
  }, publicOrigin), 'CSRF_ORIGIN_REQUIRED');
});

test('cookie-authenticated mutation rejects cross-site fetch metadata', () => {
  assert.equal(csrfCookieOriginDenial({
    method: 'PUT',
    headers: { cookie: sessionCookie, origin: publicOrigin, 'sec-fetch-site': 'cross-site' }
  }, publicOrigin), 'CSRF_FETCH_METADATA_REJECTED');
});

test('cookie-authenticated mutation fails closed when public origin is invalid', () => {
  assert.equal(csrfCookieOriginDenial({
    method: 'POST',
    headers: { cookie: sessionCookie, origin: publicOrigin }
  }, 'not-an-origin'), 'CSRF_ORIGIN_CONFIGURATION_INVALID');
});

test('bearer-only API requests are not treated as browser-cookie CSRF requests', () => {
  assert.equal(csrfCookieOriginDenial({
    method: 'POST',
    headers: { authorization: 'Bearer api-token', origin: 'https://evil.example' }
  }, publicOrigin), null);
});

test('portal session cookie receives the same origin protection', () => {
  assert.equal(csrfCookieOriginDenial({
    method: 'POST',
    headers: { cookie: '__opscore_portal=opaque', origin: 'https://evil.example' }
  }, publicOrigin), 'CSRF_ORIGIN_REJECTED');
});

test('server enforces the CSRF guard before dispatching routes', () => {
  const server = fs.readFileSync(path.join(__dirname, '../src/server.js'), 'utf8');
  assert.match(server, /csrfCookieOriginDenial\(req, config\.publicOrigin\)/);
  assert.match(server, /CSRF_ORIGIN_REJECTED|csrfDenial/);
});
