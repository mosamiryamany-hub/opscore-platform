'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {buildLegacyInventoryReconciliation} = require('../src/legacy-inventory-reconciliation');
function fixture(overrides={}) {
  return {
    partMappings:[{organizationId:'org-a',legacyPartId:'part-a',wmsItemId:'item-a',status:'active'}],
    locationMappings:[{organizationId:'org-a',legacyLocationId:'loc-a',sectorCode:'industrial',siteId:'site-a',warehouseId:'wh-a',binId:'bin-a',status:'active'}],
    wmsItems:[{organizationId:'org-a',id:'item-a',item_type:'spare_part'}],
    legacyStock:[{organizationId:'org-a',partId:'part-a',locationId:'loc-a',quantity:12}],
    wmsBalances:[{organizationId:'org-a',itemId:'item-a',warehouseId:'wh-a',binId:'bin-a',on_hand:12}],
    wmsLedger:[
      {organizationId:'org-a',itemId:'item-a',warehouseId:'wh-a',binId:'bin-a',entry_type:'receipt',quantity_delta:15},
      {organizationId:'org-a',itemId:'item-a',warehouseId:'wh-a',binId:'bin-a',entry_type:'consumption',quantity_delta:-3},
      {organizationId:'org-a',itemId:'item-a',warehouseId:'wh-a',binId:'bin-a',entry_type:'reservation',quantity_delta:-2}
    ],...overrides
  };
}
test('explicit tenant sector site mapping reconciles against WMS physical ledger',()=>{
  const r=buildLegacyInventoryReconciliation(fixture());
  assert.equal(r.mode,'read_only'); assert.equal(r.writesPerformed,0);
  assert.equal(r.matchedScopes,1); assert.equal(r.quarantinedRows,0);
  assert.equal(r.reconciled[0].wmsPhysicalLedgerQuantity,12);
  assert.match(r.reportSha256,/^[a-f0-9]{64}$/);
});
test('missing mapping is quarantined, never inferred',()=>{
  const r=buildLegacyInventoryReconciliation(fixture({partMappings:[]}));
  assert.equal(r.quarantine[0].reason,'PART_MAPPING_UNMAPPED');
});
test('ambiguous mapping is quarantined',()=>{
  const p=fixture().partMappings[0];
  const r=buildLegacyInventoryReconciliation(fixture({partMappings:[p,{...p,wmsItemId:'item-b'}]}));
  assert.equal(r.quarantine[0].reason,'PART_MAPPING_AMBIGUOUS');
});
test('incomplete sector or site mapping is quarantined',()=>{
  const l={...fixture().locationMappings[0],siteId:null};
  const r=buildLegacyInventoryReconciliation(fixture({locationMappings:[l]}));
  assert.equal(r.quarantine[0].reason,'MAPPING_SCOPE_INCOMPLETE');
});
test('stock mismatch is an exception',()=>{
  const r=buildLegacyInventoryReconciliation(fixture({wmsBalances:[{organizationId:'org-a',itemId:'item-a',warehouseId:'wh-a',binId:'bin-a',on_hand:11}]}));
  assert.equal(r.exceptionScopes,1); assert.equal(r.reconciled[0].stockMatches,false);
});
test('physical ledger mismatch is an exception even if balance matches',()=>{
  const r=buildLegacyInventoryReconciliation(fixture({wmsLedger:[{organizationId:'org-a',itemId:'item-a',warehouseId:'wh-a',binId:'bin-a',entry_type:'receipt',quantity_delta:10}]}));
  assert.equal(r.exceptionScopes,1); assert.equal(r.reconciled[0].stockMatches,true);
  assert.equal(r.reconciled[0].ledgerMatches,false);
});
test('cross-tenant mapping cannot be applied',()=>{
  const r=buildLegacyInventoryReconciliation(fixture({partMappings:[{organizationId:'org-b',legacyPartId:'part-a',wmsItemId:'item-a',status:'active'}]}));
  assert.equal(r.quarantine[0].reason,'PART_MAPPING_UNMAPPED');
});
test('malformed collections fail closed',()=>{
  assert.throws(()=>buildLegacyInventoryReconciliation({legacyStock:{}}),/LEGACYSTOCK_MUST_BE_ARRAY/);
});

test('legacy inventory list requires an explicit read scope',()=>{
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.resolve(__dirname,'../src/server.js'),'utf8');
  const route = source.match(/if \(req\.method === 'GET' && url\.pathname === '\/api\/v1\/inventory'\) \{([\s\S]*?)\n  \}/);
  assert.ok(route, 'legacy inventory list route must remain explicit');
  assert.match(route[1], /requireScope\(c, 'read'\)/);
});

test('negative legacy quantity is rejected',()=>{
  assert.throws(()=>buildLegacyInventoryReconciliation(fixture({
    legacyStock:[{organizationId:'org-a',partId:'part-a',locationId:'loc-a',quantity:-1}]
  })),/LEGACY_QUANTITY_INVALID/);
});
test('same WMS warehouse cannot silently combine conflicting sector/site mappings',()=>{
  const stock=[
    {organizationId:'org-a',partId:'part-a',locationId:'loc-a',quantity:6},
    {organizationId:'org-a',partId:'part-a',locationId:'loc-b',quantity:6}
  ];
  const locationMappings=[
    ...fixture().locationMappings,
    {organizationId:'org-a',legacyLocationId:'loc-b',sectorCode:'healthcare',siteId:'site-b',
      warehouseId:'wh-a',binId:'bin-a',status:'active'}
  ];
  const r=buildLegacyInventoryReconciliation(fixture({legacyStock:stock,locationMappings}));
  assert.equal(r.quarantinedRows,1);
  assert.equal(r.quarantine[0].reason,'WMS_SCOPE_MAPPING_CONFLICT');
  assert.equal(r.matchedScopes,1);
});
