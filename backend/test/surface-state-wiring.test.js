'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const SURFACES = ['store.html', 'portal.html', 'order-fulfillment.html', 'supply-chain.html'];
const read = (f) => fs.readFileSync(path.join(root, 'web', f), 'utf8');
const surfaceState = require('../web/surface-state.js');

test('the shared surface-state module is served as a real asset', () => {
  assert.equal(fs.existsSync(path.join(root, 'web', 'surface-state.js')), true);
  const m = read('surface-state.js');
  assert.match(m, /setState/);
  for (const s of ['loading', 'empty', 'error']) assert.match(m, new RegExp("'" + s + "'"));
});

for (const f of SURFACES) {
  test(f + ' loads the shared state module and degrades without JavaScript', () => {
    const html = read(f);
    assert.match(html, /<script src="\/surface-state\.js"/, f + ' must load surface-state.js');
    const stateIndex = html.indexOf('/surface-state.js');
    const controller = f === 'store.html' ? '/store.js' : f === 'portal.html' ? '/portal.js' : f === 'order-fulfillment.html' ? '/order-fulfillment.js' : '/supply-chain.js';
    assert.ok(stateIndex >= 0 && stateIndex < html.indexOf(controller),
      f + ' must load the shared state runtime before its controller');
    assert.match(html, /<noscript>/, f + ' must carry a <noscript> fallback');
    assert.match(html, /role="alert"/, f + ' noscript fallback must be assertive');
  });
}

test('every surface is language- and direction-tagged for i18n/RTL', () => {
  for (const f of SURFACES) {
    const html = read(f);
    assert.match(html, /<html[^>]+lang="[a-z-]+"/i, f + ' missing lang');
    assert.match(html, /<html[^>]+dir="(auto|ltr|rtl)"/i, f + ' missing dir');
  }
});

test('shared state renderer safely escapes status text and exposes accessible transitions', () => {
  const attrs = new Map();
  const root = {
    innerHTML: '',
    setAttribute(name, value) { attrs.set(name, value); },
    removeAttribute(name) { attrs.delete(name); },
    querySelector() { return null; }
  };
  assert.equal(surfaceState.setState(root, 'loading', { message: '<loading>' }), 'loading');
  assert.equal(attrs.get('aria-busy'), 'true');
  assert.match(root.innerHTML, /&lt;loading&gt;/);
  assert.equal(surfaceState.setState(root, 'empty', { message: 'No records' }), 'empty');
  assert.equal(attrs.get('aria-busy'), 'false');
  assert.match(root.innerHTML, /role="status"/);
  assert.equal(surfaceState.setState(root, 'ready'), 'ready');
  assert.equal(attrs.has('data-state'), false);
  assert.throws(() => surfaceState.setState(root, 'unknown'), /SURFACE_STATE_INVALID/);
});

test('store catalogue uses shared loading, empty, ready and retryable error states', () => {
  const controller = read('store.js');
  assert.match(controller, /surfaceState\(root, 'loading'/);
  assert.match(controller, /surfaceState\(root, 'empty'/);
  assert.match(controller, /surfaceState\(root, 'ready'/);
  assert.match(controller, /surfaceState\(root, 'error'/);
  assert.match(controller, /retry:\s*\(\)\s*=>\s*\{\s*loadCatalog\(\)/);
  assert.match(controller, /Array\.isArray\(products\)/);
  assert.match(controller, /catalogRequest:\s*0/);
  assert.match(controller, /const request = \+\+state\.catalogRequest/);
  assert.equal((controller.match(/request !== state\.catalogRequest/g) || []).length, 2,
    'stale catalogue responses and stale failures must both be ignored');
});

test('customer portal order history and details use retryable shared runtime states', () => {
  const controller = read('portal.js');
  assert.match(controller, /surfaceState\(root, 'loading'/);
  assert.match(controller, /surfaces\.loadingYourOrders/);
  assert.match(controller, /surfaceState\(root, 'empty'/);
  assert.match(controller, /surfaces\.noOrdersYet/);
  assert.match(controller, /surfaceState\(root, 'ready'\)/);
  assert.match(controller, /surfaceState\(root, 'error'/);
  assert.match(controller, /PORTAL_ORDERS_RESPONSE_INVALID/);
  assert.match(controller, /retry:\s*\(\)\s*=>\s*\{\s*loadOrders\(\)/);
  assert.match(controller, /retry:\s*\(\)\s*=>\s*\{\s*viewOrder\(id\)/);
});

test('warehouse console uses shared loading, empty, ready and retryable error states', () => {
  const controller = read('supply-chain.js');
  assert.match(controller, /surfaceState\(cycleRoot,'loading'/);
  assert.match(controller, /surfaceState\(root,'empty'/);
  assert.match(controller, /surfaceState\(root,'ready'\)/);
  assert.match(controller, /surfaceState\(cycleRoot,'error'/);
  assert.match(controller, /retry:\(\)=>\{load\(\)\.catch\(\(\)=>\{\}\);\}/);
});

test('fulfillment queue uses shared loading, empty, ready and retryable error states', () => {
  const controller = read('order-fulfillment.js');
  assert.match(controller, /surfaceState\(root,'loading'/);
  assert.match(controller, /surfaceState\(root,'empty'/);
  assert.match(controller, /surfaceState\(root,'ready'\)/);
  assert.match(controller, /surfaceState\(root,'error'/);
  assert.match(controller, /FULFILLMENT_QUEUE_RESPONSE_INVALID/);
  assert.match(controller, /retry:\(\)=>\{load\(\)\.catch\(\(\)=>\{\}\);\}/);
});
