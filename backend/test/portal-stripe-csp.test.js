'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'src/server.js'), 'utf8');
const portal = fs.readFileSync(path.join(root, 'web/portal.html'), 'utf8');
const store = fs.readFileSync(path.join(root, 'web/store.html'), 'utf8');

test('Stripe invoice payments are permitted only on the two customer-facing surfaces that load Stripe.js', () => {
  // Portal owns card capture (Stripe Elements). Store CSP still allows Stripe so
  // a future store checkout can mount Elements without a CSP change, but store
  // does not load Stripe.js until it implements client payment.
  assert.match(portal, /https:\/\/js\.stripe\.com\/v3\//, 'portal must load Stripe.js');
  assert.ok(
    portal.indexOf('src="https://js.stripe.com/v3/" defer') < portal.indexOf('src="/portal.js" defer'),
    'Stripe.js must execute before the portal payment controller'
  );
  assert.doesNotMatch(store, /https:\/\/js\.stripe\.com\/v3\//, 'store must not load Stripe.js until it implements card capture');
  assert.match(server, /\['store\.html',\s*'portal\.html'\]\.includes\(path\.basename\(file\)\)/);
  const csp = server.match(/headers\['content-security-policy'\]\s*=\s*"(default-src[^"]*https:\/\/hooks\.stripe\.com)"/);
  assert.ok(csp, 'Stripe CSP must be explicitly scoped to the customer payment surfaces');
  assert.match(csp[1], /script-src 'self' https:\/\/js\.stripe\.com/);
  assert.match(csp[1], /connect-src 'self' https:\/\/api\.stripe\.com/);
  assert.match(csp[1], /frame-src https:\/\/js\.stripe\.com https:\/\/hooks\.stripe\.com/);
  assert.doesNotMatch(csp[1], /https:\/\/[^ ;]+\*/);
});
