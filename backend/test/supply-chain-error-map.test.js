'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname,'..');
const sources = [
  fs.readFileSync(path.join(root,'src/sector-authorization.js'),'utf8'),
  fs.readFileSync(path.join(root,'src/enterprise-supply-chain.js'),'utf8')
];
const server = fs.readFileSync(path.join(root,'src/server.js'),'utf8');
const requiredLegacyWmsErrors = ['LEGACY_LOCATION_WMS_MAPPING_REQUIRED','LEGACY_PART_WMS_ITEM_MAPPING_REQUIRED','WMS_WORK_ORDER_RESERVATION_REFERENCE_MISSING','WMS_WORK_ORDER_RESERVATION_NOT_ACTIVE','WMS_WORK_ORDER_RESERVATION_SCOPE_MISMATCH','WMS_WORK_ORDER_RESERVATION_NOT_CONSUMED','WMS_STOCK_BALANCE_NOT_FOUND'];

test('all literal sector authorization and supply-chain errors have explicit HTTP mappings', () => {
  const codes = new Set();
  for (const source of sources) {
    for (const match of source.matchAll(/(?:fail|new Error)\('([A-Z0-9_]+)'/g)) codes.add(match[1]);
  }
  for (const code of requiredLegacyWmsErrors) codes.add(code);
  const missing = [...codes].filter(code => !server.includes(code));
  assert.deepEqual(missing,[]);
});
