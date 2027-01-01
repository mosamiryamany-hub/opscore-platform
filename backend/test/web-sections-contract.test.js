'use strict';
/* Contract for the three standalone web sections: customer portal, warehouse console, storefront.
   These tests only read files — no server, no database. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const WEB = path.join(__dirname, '..', 'web');
const SERVER = path.join(__dirname, '..', 'src', 'server.js');
const read = (f) => fs.readFileSync(path.join(WEB, f), 'utf8');

const PAGES = {
  'customer-portal.html': ['customer-portal.js', 'customer-portal.css'],
  'warehouse-console.html': ['warehouse-console.js', 'warehouse-console.css'],
  'storefront.html': ['storefront.js', 'storefront.css']
};

test('storefront purchase idempotency keys require cryptographic randomness', () => {
  const storefront = read('storefront.js');
  assert.doesNotMatch(storefront, /Math\\.random\\s*\\(/);
  assert.match(storefront, /getRandomValues/);
});

test('each section ships its own page, script and stylesheet and links the shared kit', () => {
  for (const [page, assets] of Object.entries(PAGES)) {
    const html = read(page);
    for (const asset of assets) {
      assert.ok(fs.existsSync(path.join(WEB, asset)), asset + ' missing');
      assert.ok(html.includes('/' + asset), page + ' must load /' + asset);
    }
    assert.ok(html.includes('/hub-kit.js'), page + ' must load /hub-kit.js');
    assert.match(html, /<html lang="en" dir="auto">/);
    assert.match(html, /<noscript>/);
    assert.match(html, /href="#(cpMain|wcMain|sfMain)"/, 'skip link expected');
  }
});

test('no section writes HTML through innerHTML, eval or document.write', () => {
  for (const js of ['customer-portal.js', 'warehouse-console.js', 'storefront.js', 'hub-kit.js']) {
    const src = read(js);
    assert.ok(!/innerHTML/.test(src), js + ' must not use innerHTML');
    assert.ok(!/\beval\s*\(/.test(src), js + ' must not use eval');
    assert.ok(!/document\.write\s*\(/.test(src), js + ' must not use document.write');
    assert.ok(!/insertAdjacentHTML/.test(src), js + ' must not use insertAdjacentHTML');
  }
});

test('every endpoint the sections call exists verbatim in the legacy surface modules', () => {
  const legacy = ['portal.js', 'supply-chain.js', 'store.js'].map(read).join('\n');
  const own = ['customer-portal.js', 'warehouse-console.js', 'storefront.js'].map(read).join('\n');
  const paths = [...new Set((own.match(/\/api\/v1\/[a-z0-9\-/]+/g) || []))].sort();
  assert.ok(paths.length >= 15, 'expected the real endpoint set, got ' + paths.length);
  for (const p of paths) {
    assert.ok(legacy.includes(p), 'endpoint not present in legacy modules (would be invented): ' + p);
  }
});

test('portal section covers all seven customer resources', () => {
  const src = read('customer-portal.js');
  for (const p of ['/api/v1/portal/overview', '/api/v1/portal/orders', '/api/v1/portal/documents',
    '/api/v1/portal/cases', '/api/v1/portal/work-orders', '/api/v1/portal/appointments', '/api/v1/portal/preferences']) {
    assert.ok(src.includes(p), 'missing ' + p);
  }
  assert.ok(src.includes("err.status === 401"), 'must explain the 401 case');
});

test('warehouse section covers stock, network and procurement and has a real login form', () => {
  const src = read('warehouse-console.js');
  for (const p of ['/api/v1/supply/stock', '/api/v1/supply/warehouses', '/api/v1/supply/items', '/api/v1/supply/bins',
    '/api/v1/supply/suppliers', '/api/v1/supply/supplier-offers', '/api/v1/supply/purchase-orders', '/api/v1/supply/cycle-counts']) {
    assert.ok(src.includes(p), 'missing ' + p);
  }
  assert.ok(src.includes('/api/v1/auth/login'), 'login call expected');
  assert.ok(src.includes('/api/v1/auth/logout'), 'logout call expected');
  const html = read('warehouse-console.html');
  assert.match(html, /name="email"/);
  assert.match(html, /type="password"/);
  assert.match(html, /autocomplete="username"/);
});

test('storefront posts the same order shape as the legacy store with an idempotency key', () => {
  const src = read('storefront.js');
  assert.ok(src.includes("'/api/v1/commerce/store/orders'"));
  assert.ok(/method:\s*'POST'/.test(src));
  assert.ok(src.includes("'Idempotency-Key'"), 'idempotency header required');
  assert.ok(/itemId:\s*l\.id/.test(src), 'lines must carry itemId');
  assert.ok(/quantity:\s*l\.quantity/.test(src), 'lines must carry quantity');
  assert.ok(/currency:\s*currency/.test(src), 'currency required by the API');
  assert.ok(src.includes("'/api/v1/commerce/store/catalog'"));
});

test('the three sections cross-link and keep separate surfaces', () => {
  assert.ok(read('customer-portal.html').includes('href="/storefront.html"'));
  assert.ok(read('storefront.html').includes('href="/customer-portal.html"'));
  assert.match(read('customer-portal.html'), /data-opscore-surface="customer-portal"/);
  assert.match(read('warehouse-console.html'), /data-opscore-surface="warehouse-console"/);
  assert.match(read('storefront.html'), /data-opscore-surface="storefront"/);
  for (const [page] of Object.entries(PAGES)) assert.ok(!read(page).includes('portal-commerce.css'), page + ' must not reuse the legacy portal stylesheet');
});

test('the new sections need no server-side CSP change: they load no third-party script', () => {
  const server = fs.readFileSync(SERVER, 'utf8');
  // The Stripe allowlist stays scoped to exactly the two legacy pages that load Stripe.js.
  assert.match(server, /\['store\.html',\s*'portal\.html'\]\.includes\(path\.basename\(file\)\)/);
  for (const page of ['customer-portal.html', 'warehouse-console.html', 'storefront.html']) {
    const html = read(page);
    assert.ok(!/https:\/\//.test(html.replace(/href=\"\/icons[^\"]*\"|<meta[^>]*>/g, '')), page + ' must stay same-origin: no external URLs');
  }
});

test('warehouse credentials are never hard-coded', () => {
  for (const js of ['customer-portal.js', 'warehouse-console.js', 'storefront.js', 'hub-kit.js']) {
    const src = read(js);
    assert.ok(!/password\s*[:=]\s*['"][^'"]+['"]/i.test(src), js + ' contains a literal password');
    assert.ok(!/api[_-]?key\s*[:=]\s*['"][^'"]+['"]/i.test(src), js + ' contains a literal key');
  }
});
