'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

function assertCsp(value, label) {
  assert.match(value, /script-src 'self'/, label + ': script-src must be self only');
  assert.doesNotMatch(value, /script-src[^;]*unsafe-inline/, label + ': inline scripts are forbidden');
  assert.match(value, /object-src 'none'/, label + ': objects are forbidden');
  assert.match(value, /frame-ancestors 'none'/, label + ': framing is forbidden');
  assert.match(value, /base-uri 'none'/, label + ': base URI injection is forbidden');
  assert.match(value, /form-action 'self'/, label + ': forms remain same-origin');
}

test('Vercel edge applies strict CSP and browser isolation headers', () => {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  const global = config.headers.find(rule => rule.source === '/(.*)');
  assert.ok(global, 'global Vercel header rule');
  const headers = Object.fromEntries(global.headers.map(header => [header.key.toLowerCase(), header.value]));
  assertCsp(headers['content-security-policy'], 'Vercel');
  assert.equal(headers['x-frame-options'], 'DENY');
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.equal(headers['cross-origin-resource-policy'], 'same-origin');
  assert.equal(headers['referrer-policy'], 'no-referrer');
});

test('self-hosted Caddy edge applies equivalent strict CSP and browser isolation headers', () => {
  const caddy = fs.readFileSync(path.join(root, 'backend/docker/Caddyfile'), 'utf8');
  const csp = caddy.match(/Content-Security-Policy\s+"([^"]+)"/);
  assert.ok(csp, 'Caddy CSP header');
  assertCsp(csp[1], 'Caddy');
  assert.match(caddy, /X-Frame-Options DENY/);
  assert.match(caddy, /X-Content-Type-Options nosniff/);
  assert.match(caddy, /Cross-Origin-Resource-Policy same-origin/);
  assert.match(caddy, /Permissions-Policy/);
});
