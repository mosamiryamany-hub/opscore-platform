'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {openDb}=require('../src/db');
const {Store}=require('../src/store');
const {EnterpriseSupplyChain}=require('../src/enterprise-supply-chain');

function fixture(t){
  const db=openDb(':memory:');
  t.after(()=>db.close());
  const store=new Store(db);
  const now='2026-12-17T00:00:00.000Z';
  db.prepare('INSERT INTO organizations(id,name,created_at) VALUES(?,?,?)').run('org_legacy_wms_test','Legacy WMS Test',now);
  db.prepare('INSERT INTO users(id,email,password_hash,status,created_at) VALUES(?,?,?,?,?)')
    .run('usr_legacy_wms_test','legacy-wms@example.invalid','test-hash','active',now);
  db.prepare('INSERT INTO memberships(user_id,organization_id,role,created_at) VALUES(?,?,?,?)')
    .run('usr_legacy_wms_test','org_legacy_wms_test','admin',now);
  const ctx={organizationId:'org_legacy_wms_test',userId:'usr_legacy_wms_test',role:'admin',sessionId:'session_legacy_wms_test',source:'test'};
  const customer=store.createCustomer(ctx,{name:'Legacy parts customer'});
  const site=store.createSite(ctx,{customerId:customer.id,name:'Legacy parts site',address:'Test'});
  store.assignOrganizationSector(ctx,{sectorCode:'manufacturing_industrial'});
  store.assignOrganizationSectorSite(ctx,{sectorCode:'manufacturing_industrial',siteId:site.id});
  store.grantMembershipSectorSite(ctx,{userId:ctx.userId,sectorCode:'manufacturing_industrial',reason:'Sector access'});
  store.grantMembershipSectorSite(ctx,{userId:ctx.userId,sectorCode:'manufacturing_industrial',siteId:site.id,reason:'Warehouse site access'});
  const wms=new EnterpriseSupplyChain(store);
  const warehouse=wms.createWarehouse(ctx,{code:'LEGACY-WH',name:'Legacy parts warehouse',sectorCode:'manufacturing_industrial',siteId:site.id});
  const item=wms.createItem(ctx,{sku:'SPARE-001',name:'Pump seal',sectorCode:'manufacturing_industrial',itemType:'spare_part',unitCode:'unit',published:true});
  const part=store.createPart(ctx,{sku:'SPARE-001',name:'Pump seal',unit:'unit'});
  const location=store.createPartsLocation(ctx,{name:'Legacy shelf'});
  const workOrder=store.createWorkOrder(ctx,{customerId:customer.id,siteId:site.id,title:'Replace pump seal'});
  wms.createLegacyPartWmsMapping(ctx,{legacyPartId:part.id,wmsItemId:item.id,sectorCode:'manufacturing_industrial',reason:'Verified identical SKU and unit'});
  wms.createLegacyLocationWmsMapping(ctx,{legacyLocationId:location.id,warehouseId:warehouse.id,sectorCode:'manufacturing_industrial',siteId:site.id,reason:'Verified legacy shelf is this WMS warehouse'});
  wms.adjustStock(ctx,{itemId:item.id,warehouseId:warehouse.id,quantityDelta:10,reason:'WMS opening fixture'});
  return {db,store,wms,ctx,customer,site,warehouse,item,part,location,workOrder};
}

test('legacy-compatible inventory read and receipt use WMS, never the legacy stock ledger',t=>{
  const f=fixture(t);
  const listed=f.wms.listLegacyInventory(f.ctx);
  assert.equal(listed.length,1);
  assert.equal(listed[0].part_id,f.part.id);
  assert.equal(listed[0].quantity,10);
  const receipt=f.wms.receiveLegacyStock(f.ctx,{
    partId:f.part.id,locationId:f.location.id,quantity:5,reason:'Supplier delivery'
  },'legacy-receipt-test-001');
  assert.equal(receipt.on_hand,15);
  const replay=f.wms.receiveLegacyStock(f.ctx,{
    partId:f.part.id,locationId:f.location.id,quantity:5,reason:'Supplier delivery'
  },'legacy-receipt-test-001');
  assert.equal(replay.on_hand,15,'same receipt idempotency key must not receive twice');
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM inventory_stock WHERE organization_id=?').get(f.ctx.organizationId).n,0);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM inventory_ledger WHERE organization_id=?').get(f.ctx.organizationId).n,0);
  assert.equal(f.db.prepare('SELECT on_hand FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=?').get(f.ctx.organizationId,f.item.id,f.warehouse.id).on_hand,15);
});

test('work-order reserve, consume, return and release are all reflected in the WMS reservation ledger',t=>{
  const f=fixture(t);
  const reserved=f.wms.reserveLegacyWorkOrderPart(f.ctx,{
    workOrderId:f.workOrder.id,partId:f.part.id,locationId:f.location.id,quantity:4
  });
  assert.equal(reserved.status,'reserved');
  const ref=f.db.prepare('SELECT * FROM work_order_part_wms_reservation_refs WHERE organization_id=? AND work_order_part_id=?')
    .get(f.ctx.organizationId,reserved.id);
  assert.ok(ref.wms_reservation_id);
  assert.equal(ref.status,'active');
  let balance=f.db.prepare('SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=?')
    .get(f.ctx.organizationId,f.item.id,f.warehouse.id);
  assert.equal(balance.on_hand,10);
  assert.equal(balance.reserved,4);

  const consumed=f.wms.consumeLegacyWorkOrderPart(f.ctx,reserved.id);
  assert.equal(consumed.status,'consumed');
  assert.equal(f.db.prepare('SELECT status FROM work_order_part_wms_reservation_refs WHERE organization_id=? AND work_order_part_id=?').get(f.ctx.organizationId,reserved.id).status,'consumed');
  balance=f.db.prepare('SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=?').get(f.ctx.organizationId,f.item.id,f.warehouse.id);
  assert.equal(balance.on_hand,6);
  assert.equal(balance.reserved,0);

  const returned=f.wms.returnLegacyWorkOrderPart(f.ctx,reserved.id,'Unused spare part','legacy-return-test-001');
  assert.equal(returned.status,'returned');
  const returnedReplay=f.wms.returnLegacyWorkOrderPart(f.ctx,reserved.id,'Unused spare part','legacy-return-test-001');
  assert.equal(returnedReplay.status,'returned');
  balance=f.db.prepare('SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=?').get(f.ctx.organizationId,f.item.id,f.warehouse.id);
  assert.equal(balance.on_hand,10,'return replay must not add stock twice');
  assert.equal(balance.reserved,0);

  const releaseCandidate=f.wms.reserveLegacyWorkOrderPart(f.ctx,{
    workOrderId:f.workOrder.id,partId:f.part.id,locationId:f.location.id,quantity:2
  });
  assert.equal(releaseCandidate.status,'reserved');
  const released=f.wms.releaseLegacyWorkOrderPart(f.ctx,releaseCandidate.id,'Work order cancelled');
  assert.equal(released.status,'returned');
  const releaseRef=f.db.prepare('SELECT status FROM work_order_part_wms_reservation_refs WHERE organization_id=? AND work_order_part_id=?')
    .get(f.ctx.organizationId,releaseCandidate.id);
  assert.equal(releaseRef.status,'released');
  balance=f.db.prepare('SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=?').get(f.ctx.organizationId,f.item.id,f.warehouse.id);
  assert.equal(balance.on_hand,10);
  assert.equal(balance.reserved,0);

  const ledger=f.db.prepare('SELECT entry_type,COUNT(*) n FROM sc_inventory_ledger WHERE organization_id=? GROUP BY entry_type').all(f.ctx.organizationId);
  const counts=Object.fromEntries(ledger.map(row=>[row.entry_type,Number(row.n)]));
  assert.equal(counts.adjustment,1);
  assert.equal(counts.reservation,2);
  assert.equal(counts.consumption,1);
  assert.equal(counts.receipt,1);
  assert.equal(counts.release,1);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM inventory_stock WHERE organization_id=?').get(f.ctx.organizationId).n,0);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM inventory_ledger WHERE organization_id=?').get(f.ctx.organizationId).n,0);
});

test('legacy work-order parts read exposes WMS links only after explicit sector/site mapping',t=>{
  const f=fixture(t);
  const reserved=f.wms.reserveLegacyWorkOrderPart(f.ctx,{
    workOrderId:f.workOrder.id,partId:f.part.id,locationId:f.location.id,quantity:1
  });
  const rows=f.wms.listLegacyWorkOrderParts(f.ctx,f.workOrder.id);
  assert.equal(rows.length,1);
  assert.equal(rows[0].wms_inventory_state,'wms_authoritative');
  assert.equal(rows[0].wms_reservation_id,reserved.wms_reservation_id);
  const report=f.wms.listLegacyInventoryLedger(f.ctx,{partId:f.part.id,workOrderId:f.workOrder.id});
  assert.ok(report.some(row=>row.entry_type==='reservation'||row.source_type==='reservation'));
});
