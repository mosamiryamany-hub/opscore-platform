'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {buildLegacyInventoryReconciliation} = require('../src/legacy-inventory-reconciliation');
function fixture(overrides={}) {
  return {
    parts:[{organizationId:'org-a',id:'part-a',sku:'PART-A',unit:'unit',active:1}],
    locations:[{organizationId:'org-a',id:'loc-a',name:'Legacy location A'}],
    partMappings:[{organizationId:'org-a',legacyPartId:'part-a',sectorCode:'industrial',wmsItemId:'item-a',status:'active'}],
    locationMappings:[{organizationId:'org-a',legacyLocationId:'loc-a',sectorCode:'industrial',siteId:'site-a',warehouseId:'wh-a',binId:'bin-a',status:'active'}],
    wmsItems:[{organizationId:'org-a',id:'item-a',sku:'PART-A',unit_code:'unit',item_type:'spare_part',sector_code:'industrial',sector_binding_status:'assigned'}],
    legacyStock:[{organizationId:'org-a',partId:'part-a',locationId:'loc-a',quantity:12}],
    legacyLedger:[{organizationId:'org-a',partId:'part-a',locationId:'loc-a',balance_after:12,created_at:'2026-01-01T00:00:00.000Z',id:'ledger-a'}],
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
  const routeStart = source.indexOf("url.pathname === '/api/v1/inventory'");
  assert.ok(routeStart >= 0, 'legacy inventory list route must remain explicit');
  const route = source.slice(routeStart, routeStart + 400);
  assert.match(route, /requireScope\(c,'read'\)/);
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
    {organizationId:'org-a',legacyLocationId:'loc-b',sectorCode:'industrial',siteId:'site-b',
      warehouseId:'wh-a',binId:'bin-a',status:'active'}
  ];
  // Keep loc-a ledger/on-hand aligned so the non-conflicting scope can still match.
  const r=buildLegacyInventoryReconciliation(fixture({
    legacyStock:stock,
    locations:[...fixture().locations,{organizationId:'org-a',id:'loc-b',name:'Legacy location B'}],
    locationMappings,
    legacyLedger:[{organizationId:'org-a',partId:'part-a',locationId:'loc-a',balance_after:6,created_at:'2026-01-01T00:00:00.000Z',id:'ledger-a'}],
    wmsBalances:[{organizationId:'org-a',itemId:'item-a',warehouseId:'wh-a',binId:'bin-a',on_hand:6}],
    wmsLedger:[
      {organizationId:'org-a',itemId:'item-a',warehouseId:'wh-a',binId:'bin-a',entry_type:'receipt',quantity_delta:6}
    ]
  }));
  assert.equal(r.quarantinedRows,1);
  assert.equal(r.quarantine[0].reason,'WMS_SCOPE_MAPPING_CONFLICT');
  assert.equal(r.matchedScopes,1);
});

test('one legacy part may map to distinct WMS items in separate sectors',()=>{
  const base=fixture();
  const report=buildLegacyInventoryReconciliation(fixture({
    locations:[...base.locations,{organizationId:'org-a',id:'loc-health',name:'Healthcare location'}],
    partMappings:[
      ...base.partMappings,
      {organizationId:'org-a',legacyPartId:'part-a',sectorCode:'healthcare',wmsItemId:'item-health',status:'active'}
    ],
    locationMappings:[
      ...base.locationMappings,
      {organizationId:'org-a',legacyLocationId:'loc-health',sectorCode:'healthcare',siteId:'site-health',
        warehouseId:'wh-health',binId:'bin-health',status:'active'}
    ],
    wmsItems:[
      ...base.wmsItems,
      {organizationId:'org-a',id:'item-health',sku:'PART-A',unit_code:'unit',item_type:'spare_part',
        sector_code:'healthcare',sector_binding_status:'assigned'}
    ],
    legacyStock:[
      ...base.legacyStock,
      {organizationId:'org-a',partId:'part-a',locationId:'loc-health',quantity:4}
    ],
    legacyLedger:[...base.legacyLedger,{organizationId:'org-a',partId:'part-a',locationId:'loc-health',balance_after:4,created_at:'2026-01-02T00:00:00.000Z',id:'ledger-health'}],
    wmsBalances:[
      ...base.wmsBalances,
      {organizationId:'org-a',itemId:'item-health',warehouseId:'wh-health',binId:'bin-health',on_hand:4}
    ],
    wmsLedger:[
      ...base.wmsLedger,
      {organizationId:'org-a',itemId:'item-health',warehouseId:'wh-health',binId:'bin-health',
        entry_type:'receipt',quantity_delta:4}
    ]
  }));
  assert.equal(report.matchedScopes,2);
  assert.deepEqual(report.reconciled.map(row=>row.sectorCode).sort(),['healthcare','industrial']);
});
test('legacy and WMS SKU/unit mismatch is quarantined',()=>{
  const report=buildLegacyInventoryReconciliation(fixture({
    parts:[{organizationId:'org-a',id:'part-a',sku:'OTHER-SKU',unit:'unit',active:1}]
  }));
  assert.equal(report.quarantine[0].reason,'PART_SKU_OR_UNIT_MISMATCH');
});
test('negative physical ledger entries are accepted and netted',()=>{
  const report=buildLegacyInventoryReconciliation(fixture());
  assert.equal(report.reconciled[0].wmsPhysicalLedgerQuantity,12);
});

test('missing legacy ledger evidence prevents reconciliation closure',()=>{
  const report=buildLegacyInventoryReconciliation(fixture({legacyLedger:[]}));
  assert.equal(report.exceptionScopes,1);
  assert.equal(report.legacyLedgerMissingRows,1);
  assert.equal(report.reconciled[0].legacyLedgerMatches,false);
});
test('latest legacy ledger balance must agree with its legacy stock row',()=>{
  const report=buildLegacyInventoryReconciliation(fixture({
    legacyLedger:[{organizationId:'org-a',partId:'part-a',locationId:'loc-a',
      balance_after:10,created_at:'2026-02-01T00:00:00.000Z',id:'ledger-new'}]
  }));
  assert.equal(report.exceptionScopes,1);
  assert.equal(report.legacyLedgerMismatchRows,1);
  assert.equal(report.reconciled[0].legacyLedgerMatches,false);
});
