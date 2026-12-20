'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const deskJs = read('web/order-fulfillment.js');
const deskHtml = read('web/order-fulfillment.html');
const supplyJs = read('web/supply-chain.js');
const storeJs = read('web/store.js');

function literalApiPaths(src) {
  const out = new Set();
  for (const m of src.matchAll(/['"`](\/api\/v1\/[A-Za-z0-9/_\-:]+)/g)) out.add(m[1].replace(/\/$/, ''));
  return out;
}
function serverRoutes() {
  const set = new Set();
  const dir = path.join(root, 'src');
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of src.matchAll(/['"`](\/api\/v1\/[A-Za-z0-9/_\-:]+)/g)) set.add(m[1].replace(/\/$/, ''));
  }
  return set;
}
const routes = serverRoutes();
const resolves = (p) => {
  for (const r of routes) if (r === p || r.startsWith(p + '/') || p.startsWith(r + '/')) return r;
  return null;
};

test('every fulfillment-desk API path exists in the server route table (no invented endpoints)', () => {
  const used = [...literalApiPaths(deskJs)];
  assert.ok(used.length >= 4, 'desk must call a real fulfilment surface, found ' + used.length);
  const unresolved = used.filter((p) => !resolves(p));
  assert.deepEqual(unresolved, [], 'frontend paths with no server counterpart: ' + unresolved.join(', '));
});

test('fulfillment desk drives the full order lifecycle, not just listing', () => {
  const lifecycle = ['/transition', '/picks', '/picking/complete', '/packing/complete'];
  const missing = lifecycle.filter((seg) => !deskJs.includes(seg));
  assert.deepEqual(missing, [], 'missing lifecycle segments: ' + missing.join(', '));
  assert.match(deskJs, /targetStatus|target_status/, 'shipment transition must send an explicit target status');
});

test('every mutating desk call carries an Idempotency-Key', () => {
  assert.match(deskJs, /Idempotency-Key/);
  assert.match(deskJs, /crypto\.randomUUID\(\)/);
  assert.match(deskJs, /method!=='GET'|method !== 'GET'|method !== "GET"/);
});

test('the WMS desk never exposes market pricing or storefront controls', () => {
  for (const banned of [/listPrice/, /unitPrice/i, /\baddToCart\b/, /\bbasket\b/i]) {
    assert.doesNotMatch(deskJs, banned);
  }
  const used = [...literalApiPaths(deskJs)];
  assert.deepEqual(used.filter((p) => /catalog|cart|checkout/i.test(p)), []);
});

test('warehouse console and storefront stay on separate API surfaces', () => {
  assert.ok(literalApiPaths(supplyJs).size > 0);
  assert.ok(literalApiPaths(storeJs).size > 0);
  const supplyOnly = [...literalApiPaths(supplyJs)].filter((p) => p.startsWith('/api/v1/supply'));
  const storePaths = [...literalApiPaths(storeJs)];
  assert.ok(supplyOnly.length > 0, 'warehouse console must own /api/v1/supply');
  assert.deepEqual(storePaths.filter((p) => p.startsWith('/api/v1/supply')), [], 'storefront must not call warehouse stock endpoints');
});

test('untrusted values in the desk are escaped before innerHTML', () => {
  assert.match(deskJs, /function esc\(|const esc\s*=/);
  assert.match(deskJs, /esc\(/);
  assert.doesNotMatch(deskJs, /innerHTML\s*=\s*['"`][^'"`]*\$\{/);
});
