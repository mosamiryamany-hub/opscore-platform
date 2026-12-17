import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const api = fs.readFileSync(path.join(root, 'src', 'api.js'), 'utf8');
const server = fs.readFileSync(path.resolve(root, '..', 'backend', 'src', 'server.js'), 'utf8');

test('customer portal exchange keeps bearer inside HttpOnly cookie and never returns it to JavaScript', () => {
  assert.doesNotMatch(api, /x-opscore-native-client/);
  assert.ok(!server.includes('accessToken: out.token'));
  assert.ok(api.includes("credentials: 'include'"));
  assert.match(api, /portalExchange: token => request/);
  assert.match(server, /__opscore_portal/);
  assert.ok(server.includes("/api/v1/portal/logout"));
});

test('portal API requests use cookie credentials and never attach employee authorization', () => {
  assert.match(api, /portalSession: true/);
  assert.ok(api.includes('const auth = portalSession ? null : (authSnapshot || await loadAuth())'));\n  assert.ok(api.includes("key.toLowerCase() === 'authorization'"));
  assert.ok(api.includes('if (r.status === 401 && !portalSession)'));
  assert.ok(api.includes('portalLogout: () => request'));
  assert.doesNotMatch(api, /PORTAL_TOKEN_KEY|portalToken/);
});

test('native commerce and warehouse clients expose the same tenant-scoped API routes as web', () => {
  for (const route of [
    '/api/v1/portal/catalog', '/api/v1/portal/orders', '/api/v1/portal/work-orders/',
    '/api/v1/marketplace/catalog', '/api/v1/marketplace/orders',
    '/api/v1/supply/warehouses', '/api/v1/supply/bins', '/api/v1/supply/items',
    '/api/v1/supply/stock', '/api/v1/supply/stock/ledger', '/api/v1/supply/stock/reservations',
    '/api/v1/supply/stock/adjust', '/api/v1/supply/stock/transfer',
    '/api/v1/supply/suppliers', '/api/v1/supply/purchase-orders'
  ]) assert.ok(api.includes(route), 'missing native API client for ' + route);
});

test('native mutating commerce and warehouse calls carry idempotency keys', () => {
  assert.match(api, /portalCreateOrder:[\s\S]*Idempotency-Key/);
  assert.match(api, /marketplaceCreateOrder:[\s\S]*Idempotency-Key/);
  assert.match(api, /supplyAdjustStock:[\s\S]*Idempotency-Key/);
  assert.match(api, /supplyTransferStock:[\s\S]*Idempotency-Key/);
  assert.match(api, /supplyReceivePurchaseOrder:[\s\S]*Idempotency-Key/);
});
