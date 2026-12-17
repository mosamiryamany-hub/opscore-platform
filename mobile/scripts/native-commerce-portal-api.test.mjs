import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const api = fs.readFileSync(path.join(root, 'src', 'api.js'), 'utf8');
const server = fs.readFileSync(path.resolve(root, '..', 'backend', 'src', 'server.js'), 'utf8');

test('native customer portal exchange is explicitly opted in and returns a scoped token', () => {
  assert.match(api, /x-opscore-native-client': '1'/);
  assert.match(server, /nativePortalClient[\s\S]*accessToken: out\.token/);
  assert.match(server, /__opscore_portal/);
});

test('portal API requests use a separate secure-store bearer and never fall back to employee auth', () => {
  assert.match(api, /PORTAL_TOKEN_KEY/);
  assert.match(api, /hasOwnProperty\.call\(options, 'portalToken'\)/);
  assert.match(api, /if \(portalToken !== null\)[\s\S]*delete headers\.authorization[\s\S]*if \(portalToken\) headers\.authorization/);
  assert.match(api, /r\.status === 401 && portalToken === null/);
  assert.match(api, /portalLogout: async/);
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
