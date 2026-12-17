'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const server = fs.readFileSync(path.resolve(__dirname,'../src/server.js'),'utf8');
const wms = fs.readFileSync(path.resolve(__dirname,'../src/enterprise-supply-chain.js'),'utf8');
const migration = fs.readFileSync(path.resolve(__dirname,'../src/legacy-inventory-migration.js'),'utf8');

test('legacy work-order parts reconciliation is a scoped WMS read API',()=>{
  const block=server.match(/if \(req\.method==='GET' && url\.pathname==='\/api\/v1\/supply\/legacy-parts\/reconciliation'\) \{([\s\S]*?)\n      \}/);
  assert.ok(block,'reconciliation route exists');
  assert.match(block[1],/requireScope\(c,'read'\)/);
  assert.match(block[1],/previewLegacyPartsReconciliation\(c/);
  assert.match(block[1],/sectorCode:url\.searchParams\.get\('sector'\)/);
  assert.match(block[1],/siteId:url\.searchParams\.get\('siteId'\)/);
  assert.match(wms,/authorizeSectorSite\(ctx,\{sectorCode,siteId\}\)/);
  assert.match(wms,/_authorizedWarehouses\(ctx\)/);
  assert.match(wms,/legacy_location_wms_warehouse_mappings/);
  assert.match(wms,/ROW_NUMBER\(\) OVER/);
  assert.match(wms,/sc_inventory_ledger/);
});

test('legacy mapping create and revoke endpoints require admin and idempotent writes',()=>{
  for(const pathPart of ['item-mappings','location-mappings']){
    const routeText="url.pathname==='/api/v1/supply/legacy-parts/"+pathPart+"'";
    const routeIndex=server.indexOf(routeText);
    assert.ok(routeIndex>=0,'mapping route exists: '+pathPart);
    const block=server.slice(routeIndex-80,routeIndex+650);
    assert.match(block,/requireScope\(c,'admin'\)/);
    assert.match(block,/writeOnce\(/);
  }
  assert.match(server,/legacy_part_wms_mapping_revoke/);
  assert.match(server,/legacy_location_wms_mapping_revoke/);
  assert.match(wms,/revokeLegacyPartWmsMapping/);
  assert.match(wms,/revokeLegacyLocationWmsMapping/);
});

test('mapping API preserves tenant, sector, site, item kind, SKU and unit invariants',()=>{
  assert.match(wms,/WMS_ITEM_NOT_ASSIGNED_AS_SPARE_PART_IN_SECTOR/);
  assert.match(wms,/LEGACY_PART_SKU_OR_UNIT_MISMATCH/);
  assert.match(wms,/LEGACY_LOCATION_WMS_WAREHOUSE_SCOPE_MISMATCH/);
  assert.match(wms,/this\._warehouse\(ctx,warehouseId\)/);
  assert.match(wms,/this\._bin\(ctx,d\.binId,warehouse\.id\)/);
});

test('reconciliation query never mutates inventory and includes stock and ledger-only rows',()=>{
  const method=wms.slice(wms.indexOf('previewLegacyPartsReconciliation(ctx'),wms.indexOf('  _legacyWmsScope(ctx'));
  assert.match(method,/FROM inventory_stock/);
  assert.match(method,/FROM inventory_ledger/);
  assert.match(method,/UNION/);
  assert.match(method,/sc_stock_balances/);
  assert.match(method,/sc_inventory_ledger/);
  assert.doesNotMatch(method,/INSERT INTO|UPDATE inventory_stock|DELETE FROM/);
});

test('mapping and quarantine records are protected from physical deletion',()=>{
  for(const table of ['legacy_part_wms_item_mappings','legacy_location_wms_warehouse_mappings','work_order_part_wms_reservation_refs','legacy_inventory_quarantine']){
    assert.match(migration,new RegExp('trg_.*'+table+'.*no_delete|BEFORE DELETE ON '+table));
  }
});
