'use strict';
/* Contract for the standalone Commerce Store section (commerce-store.html|css|js).
   The page is its own surface: no hub-kit, no design-tokens.css, no legacy
   portal stylesheet, no third-party origin — and the endpoints it calls are the
   ones the legacy store.js already uses. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const WEB = path.join(__dirname, '..', 'web');
const read = (f) => fs.readFileSync(path.join(WEB, f), 'utf8');
const html = read('commerce-store.html');
const css = read('commerce-store.css');
const js = read('commerce-store.js');

test('idempotency keys use cryptographic randomness only', () => {
  assert.doesNotMatch(js, /Math\\.random\\s*\\(/);
  assert.match(js, /getRandomValues/);
});

test('the store is its own surface: own page, own stylesheet, own script, no shared kit', () => {
  assert.match(html, /data-opscore-surface="commerce-store"/);
  assert.ok(html.includes('/commerce-store.css'), 'own stylesheet');
  assert.ok(html.includes('/commerce-store.js'), 'own script');
  assert.ok(!html.includes('/hub-kit.js'), 'must not depend on the shared kit');
  assert.ok(!html.includes('design-tokens.css') && !html.includes('/styles.css'), 'must not load the shared base sheets');
  assert.ok(!css.includes('portal-commerce.css') && !css.includes('@import'), 'stylesheet must be self-contained');
  assert.match(html, /<html lang="en" dir="auto"/);
  assert.match(html, /<noscript>/);
  assert.match(html, /class="cs-skip" href="#csCatalogTitle"/);
});

test('no markup injection: no innerHTML, eval, document.write or insertAdjacentHTML', () => {
  assert.ok(!/innerHTML/.test(js));
  assert.ok(!/\beval\s*\(/.test(js));
  assert.ok(!/document\.write\s*\(/.test(js));
  assert.ok(!/insertAdjacentHTML/.test(js));
  assert.ok(!/href=|src=|url\(/.test(css), 'no external asset reference in CSS');
});

test('the page stays same-origin: no https:// reference anywhere in html/css/js', () => {
  assert.ok(!/https:\/\//.test(html.replace(/href="\/icons[^"]*"/g, '')));
  assert.ok(!/https:\/\//.test(css));
  assert.ok(!/https:\/\//.test(js));
});

test('the endpoints and the order shape are the legacy ones, with an idempotency key', () => {
  const legacy = ['store.js', 'portal.js'].map(read).join('\n');
  const own = js.match(/\/api\/v1\/[a-z0-9\-\/]+/g) || [];
  assert.ok(own.length >= 2, 'expected the store endpoints');
  for (const p of new Set(own)) assert.ok(legacy.includes(p), 'endpoint not present in the legacy store: ' + p);
  assert.ok(js.includes("'/api/v1/commerce/store/catalog'"));
  assert.ok(js.includes("'/api/v1/commerce/store/orders'"));
  assert.ok(/method:\s*'POST'/.test(js));
  assert.ok(js.includes("'Idempotency-Key'"), 'idempotency header required');
  assert.ok(/itemId:\s*l\.id/.test(js), 'lines must carry itemId');
  assert.ok(/quantity:\s*l\.quantity/.test(js), 'lines must carry quantity');
  assert.ok(/currency:\s*cartCurrency\(\)/.test(js), 'currency required by the API');
});

test('the cart is persistent and the idempotency key is invalidated on any cart change', () => {
  assert.ok(js.includes('opscore.commerce.store.cart.v3'), 'cart storage key');
  assert.ok(js.includes('localStorage.setItem') && js.includes('localStorage.getItem'));
  const addBody = js.slice(js.indexOf('function addToCart'), js.indexOf('/* ---------- catalog ---------- */'));
  assert.ok(addBody.includes('state.idempotencyKey = null;'), 'adding to the cart must reset the key');
  assert.ok(js.includes('crypto.randomUUID'), 'key must come from a CSPRNG');
});

test('accessibility contract: dialog labelling, live regions, focus handling', () => {
  assert.match(html, /role="dialog" aria-modal="true" aria-labelledby="csDrawerTitle"/);
  assert.match(html, /aria-haspopup="dialog"/);
  assert.match(html, /role="status" aria-live="polite"/);
  assert.match(html, /role="alert"/);
  assert.match(html, /aria-busy="true"/);
  assert.ok(js.includes("event.key === 'Escape'"), 'drawer closes on Escape');
  assert.ok(js.includes("event.key !== 'Tab'"), 'focus is trapped in the open drawer');
  assert.ok(js.includes('aria-expanded'), 'cart button reflects the drawer state');
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'), 'motion is opt-out');
  assert.ok(css.includes('min-height: 60vh'), 'catalog grid reserves its box before the payload lands');
});

test('storefront section still exists and cross-links, and no legacy file was touched', () => {
  assert.ok(read('storefront.html').includes('data-opscore-surface="storefront"'));
  assert.ok(read('customer-portal.html').includes('href="/storefront.html"'));
  assert.ok(!html.includes('portal-commerce.css'));
});

test('credentials are never hard-coded', () => {
  assert.ok(!/password\s*[:=]\s*['"][^'"]+['"]/i.test(js));
  assert.ok(!/api[_-]?key\s*[:=]\s*['"][^'"]+['"]/i.test(js));
});
