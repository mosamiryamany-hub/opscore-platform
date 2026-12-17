'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'src', 'server.js'), 'utf8');
const supply = fs.readFileSync(path.join(root, 'src', 'enterprise-supply-chain.js'), 'utf8');

test('OpsCore remains a single product: marketplace and supply share one runtime boundary', () => {
  assert.match(server, /\/api\/v1\/supply\//);
  assert.match(server, /\/api\/v1\/marketplace\//);
  assert.match(server, /EnterpriseSupplyChain|enterprise-supply-chain/);
});

test('inventory quantity writes are owned by WMS paths, not marketplace handlers', () => {
  // Marketplace transitions must not embed raw SQL stock mutations.
  const marketBlockStart = server.indexOf("/api/v1/marketplace/");
  assert.ok(marketBlockStart >= 0);
  const slice = server.slice(marketBlockStart, marketBlockStart + 12000);
  assert.doesNotMatch(slice, /UPDATE\s+sc_stock|INSERT\s+INTO\s+sc_inventory_ledger/i);
  assert.match(supply, /reserve|reservation|on_hand|ledger/i);
});

test('module OpenAPI and event contracts are present for WMS, Commerce, and CX', () => {
  for (const rel of [
    'contracts/openapi/v1/warehouse-intelligence.openapi.json',
    'contracts/openapi/v1/global-commerce.openapi.json',
    'contracts/openapi/v1/customer-experience.openapi.json',
    'contracts/events/v1/wms-inventory-availability.changed.v1.schema.json',
    'contracts/events/v1/commerce-order-submitted.v1.schema.json',
    'contracts/events/v1/customer-case-opened.v1.schema.json'
  ]) {
    assert.ok(fs.existsSync(path.join(root, rel)), rel);
  }
});
