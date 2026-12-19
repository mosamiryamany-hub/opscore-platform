'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { Store } = require('../src/store');
const { EnterpriseSupplyChain } = require('../src/enterprise-supply-chain');



function recordAllPhysicalOrderPicks(f,orderId){
 const reservations=f.db.prepare("SELECT id,quantity FROM sc_stock_reservations WHERE organization_id=? AND reference_type='customer_order' AND reference_id=? AND status='active' ORDER BY id").all('org-a',orderId);
 if(!reservations.length)return null;
 return f.supply.recordOrderPick(f.ctx,orderId,{lines:reservations.map(r=>({reservationId:r.id,quantity:Number(r.quantity)}))},'test-picks-'+orderId);
}

function packAllPhysicalOrderLines(f,orderId){
 const detail=f.supply.orderDetails(f.ctx,orderId);
 const lines=detail.lines.filter(line=>!['service','digital'].includes(line.item_type));
 if(!lines.length)return detail;
 return f.supply.completeOrderPacking(f.ctx,orderId,{packages:[{packageNumber:'PKG-'+orderId.slice(-8),weightKg:0,lines:lines.map(line=>({orderLineId:line.id,quantity:Number(line.quantity)}))}]});
}

function fixture() {
  const db = openDb(':memory:');
  const now = new Date().toISOString();
  db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)').run('org-a','Sector Group',now);
  db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-a','owner@example.test','not-a-login-hash','active',now);
  db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('user-a','org-a','owner',now);
  db.prepare('INSERT INTO customers (id,organization_id,name,email,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').run('customer-a','org-a','Buyer A','buyer@example.test','active',now,now);
  db.prepare('INSERT INTO sites (id,organization_id,name,customer_id,created_at,updated_at) VALUES (?,?,?,?,?,?)').run('site-a','org-a','Test Site','customer-a',now,now);
  const store = new Store(db,{storageProvider:'local'});
  const admin={organizationId:'org-a',userId:'user-a',role:'admin',sessionId:'session-a',source:'test'};
  const ctx={organizationId:'org-a',userId:'user-a',role:'owner',sessionId:'session-a',source:'api'};
  store.assignOrganizationSector(admin,{sectorCode:'manufacturing_industrial'});
  store.assignOrganizationSectorSite(admin,{sectorCode:'manufacturing_industrial',siteId:'site-a'});
  store.grantMembershipSectorSite(admin,{userId:'user-a',sectorCode:'manufacturing_industrial',siteId:null,reason:'Test sector grant'});
  store.grantMembershipSectorSite(admin,{userId:'user-a',sectorCode:'manufacturing_industrial',siteId:'site-a',reason:'Test site grant'});
  const supply = new EnterpriseSupplyChain(store);
  const createWarehouse=supply.createWarehouse.bind(supply);
  supply.createWarehouse=(actor,data)=>createWarehouse(actor,{...data,sectorCode:data.sectorCode||'manufacturing_industrial',siteId:data.siteId||'site-a'});
  const createItem=supply.createItem.bind(supply);
  supply.createItem=(actor,data)=>createItem(actor,{...data,sectorCode:data.sectorCode||'manufacturing_industrial'});
  const createSupplier=supply.createSupplier.bind(supply);
  supply.createSupplier=(actor,data)=>createSupplier(actor,{...data,sectorCode:data.sectorCode||'manufacturing_industrial'});
  return {db,store,supply,ctx};
}

test('enterprise supply chain provisions warehouse, bin, catalog item and vendor offer',()=>{
  const f=fixture();
  try {
    const wh=f.supply.createWarehouse(f.ctx,{code:'WH-EG-01',name:'Cairo Central',sectorCode:'manufacturing_industrial',countryCode:'EG',timezone:'Africa/Cairo'});
    const bin=f.supply.createBin(f.ctx,{warehouseId:wh.id,code:'A-01-01',zone:'A',capacityUnits:500});
    const item=f.supply.createItem(f.ctx,{sku:'PUMP-001',name:'Industrial Pump',itemType:'equipment',sectorCode:'manufacturing_industrial',categoryCode:'pumps',currency:'USD',listPrice:1250,reorderPoint:3,published:true,trackSerial:true,attributes:{voltage:'400V'}});
    const supplier=f.supply.createSupplier(f.ctx,{code:'SUP-001',name:'Global Equipment Ltd',countryCode:'DE'});
    const offer=f.supply.addSupplierOffer(f.ctx,{supplierId:supplier.id,itemId:item.id,unitPrice:1100,currency:'USD',leadDays:14,minimumOrderQty:1});
    assert.equal(wh.warehouse_code,'WH-EG-01');
    assert.equal(bin.bin_code,'A-01-01');
    assert.equal(item.item_type,'equipment');
    assert.equal(offer.supplier_id,supplier.id);
    assert.equal(f.supply.marketplaceCatalog(f.ctx,{sectorCode:'manufacturing_industrial'}).length,1);
  } finally { f.db.close(); }
});

test('approved purchase order receipt posts stock and immutable movement evidence',()=>{
  const f=fixture();
  try {
    const wh=f.supply.createWarehouse(f.ctx,{code:'WH-01',name:'Main Warehouse'});
    const bin=f.supply.createBin(f.ctx,{warehouseId:wh.id,code:'RACK-01'});
    const item=f.supply.createItem(f.ctx,{sku:'STEEL-01',name:'Steel Sheet',itemType:'material',listPrice:45,published:true,trackLot:true});
    const supplier=f.supply.createSupplier(f.ctx,{code:'SUP-02',name:'Steel Supplier'});
    const po=f.supply.createPurchaseOrder(f.ctx,{supplierId:supplier.id,currency:'USD',lines:[{itemId:item.id,quantity:10,unitCost:32}]});
    assert.equal(po.status,'draft');
    assert.equal(f.supply.approvePurchaseOrder(f.ctx,po.id).status,'approved');
    const line=f.db.prepare('SELECT * FROM sc_purchase_order_lines WHERE purchase_order_id=?').get(po.id);
    const receipt=f.supply.receivePurchaseOrder(f.ctx,po.id,{warehouseId:wh.id,receiptNumber:'GRN-TEST-01',lines:[{poLineId:line.id,quantity:6,binId:bin.id,lotCode:'LOT-2026-01'}]});
    assert.equal(receipt.status,'posted');
    assert.equal(f.supply.listStock(f.ctx)[0].on_hand,6);
    assert.equal(f.supply.listPurchaseOrders(f.ctx)[0].status,'partially_received');
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM sc_stock_movements WHERE organization_id=?').get('org-a').n,1);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_inventory_ledger WHERE organization_id=? AND entry_type='receipt'").get('org-a').n,1);
    assert.throws(()=>f.supply.receivePurchaseOrder(f.ctx,po.id,{warehouseId:wh.id,lines:[{poLineId:line.id,quantity:5}]}),/RECEIPT_EXCEEDS_ORDER/);
  } finally { f.db.close(); }
});

test('stock adjustment is fail-closed and cannot create a negative balance',()=>{
  const f=fixture();
  try {
    const wh=f.supply.createWarehouse(f.ctx,{code:'WH-02',name:'Secondary'});
    const item=f.supply.createItem(f.ctx,{sku:'BOLT-01',name:'Bolt',itemType:'consumable'});
    assert.throws(()=>f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:-1,reason:'cycle count'}),/INSUFFICIENT_STOCK/);
    const balance=f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:12,reason:'opening balance'});
    assert.equal(balance.on_hand,12);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_inventory_ledger WHERE organization_id=? AND entry_type='adjustment'").get('org-a').n,1);
    assert.throws(()=>f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:-13,reason:'bad adjustment'}),/INSUFFICIENT_STOCK/);
    assert.equal(f.supply.listStock(f.ctx)[0].on_hand,12);
  } finally { f.db.close(); }
});

test('inter-warehouse transfer moves both balances atomically with paired ledger entries',()=>{
  const f=fixture();
  try {
    const source=f.supply.createWarehouse(f.ctx,{code:'WH-SRC',name:'Source Warehouse'});
    const target=f.supply.createWarehouse(f.ctx,{code:'WH-DST',name:'Destination Warehouse'});
    const item=f.supply.createItem(f.ctx,{sku:'MOVE-01',name:'Transferable Stock',itemType:'material'});
    f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:source.id,quantityDelta:10,reason:'Opening balance'});
    const transfer=f.supply.transferStock(f.ctx,{itemId:item.id,fromWarehouseId:source.id,toWarehouseId:target.id,quantity:4,reason:'Rebalance regional stock'});
    assert.equal(transfer.sourceBalance.on_hand,6);
    assert.equal(transfer.destinationBalance.on_hand,4);
    assert.equal(transfer.transfer.quantity,4);
    const movements=f.db.prepare("SELECT movement_type,quantity_delta,reference_id FROM sc_stock_movements WHERE organization_id=? AND reference_id=? ORDER BY movement_type").all('org-a',transfer.transfer.id);
    assert.equal(movements.length,2);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_inventory_ledger WHERE organization_id=? AND reference_id=? AND entry_type IN ('transfer_in','transfer_out')").get('org-a',transfer.transfer.id).n,2);
    assert.deepEqual(movements.map(x=>x.movement_type),['transfer_in','transfer_out']);
    assert.equal(movements[0].reference_id,movements[1].reference_id);
    assert.throws(()=>f.supply.transferStock(f.ctx,{itemId:item.id,fromWarehouseId:source.id,toWarehouseId:target.id,quantity:7,reason:'Overdraw'}),/INSUFFICIENT_STOCK/);
    assert.equal(f.supply.listStock(f.ctx).reduce((n,x)=>n+Number(x.on_hand),0),10);
    assert.throws(()=>f.supply.transferStock(f.ctx,{itemId:item.id,fromWarehouseId:source.id,toWarehouseId:source.id,quantity:1,reason:'Same slot'}),/TRANSFER_DESTINATION_MUST_DIFFER/);
  } finally { f.db.close(); }
});

test('customer portal can browse published products and submit orders only for its own customer',()=>{
  const f=fixture();
  try {
    const item=f.supply.createItem(f.ctx,{sku:'FILTER-01',name:'Air Filter',itemType:'spare_part',listPrice:25,published:true});
    const supplier=f.supply.createSupplier(f.ctx,{code:'SUP-03',name:'Parts Co'});
    f.supply.addSupplierOffer(f.ctx,{supplierId:supplier.id,itemId:item.id,unitPrice:22,currency:'USD'});
    const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
    const session=f.store.exchangePortalAccess(access.token);
    assert.equal(f.supply.portalCatalog(session.token).length,1);
    const order=f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:item.id,quantity:2}]});
    assert.equal(order.customer_id,'customer-a');
    assert.equal(order.source,'customer_portal');
    assert.equal(order.total,50, 'customer pricing must use the published retail price, never supplier cost');
    const catalogRow=f.supply.portalCatalog(session.token)[0];
    assert.equal(Object.hasOwn(catalogRow,'best_supplier_price'),false);
    assert.equal(Object.hasOwn(catalogRow,'attributes_json'),false);
    assert.throws(()=>f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:item.id,quantity:1,supplierId:supplier.id}]}),/SUPPLIER_SELECTION_NOT_ALLOWED/);
    assert.equal(f.supply.portalOrders(session.token).length,1);
    assert.throws(()=>f.supply.portalCatalog('invalid-token'),/PORTAL_TOKEN_INVALID/);
  } finally { f.db.close(); }
});

test('customer order timeline validates transitions and keeps shipment detail customer-scoped',()=>{
  const f=fixture();
  try {
    const item=f.supply.createItem(f.ctx,{sku:'SHIP-01',name:'Control Valve',itemType:'equipment',currency:'USD',listPrice:300,published:true});
    const wh=f.supply.createWarehouse(f.ctx,{code:'WH-SHIP',name:'Shipping Warehouse'});
    f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:2,reason:'Order fulfillment stock'});
    const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
    const session=f.store.exchangePortalAccess(access.token);
    const order=f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:item.id,quantity:2}]});
    assert.throws(()=>f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'shipped',carrier:'DHL',trackingNumber:'TRACK-1'}),/INVALID_ORDER_TRANSITION/);
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'accepted'});
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_stock_reservations WHERE organization_id=? AND reference_id=? AND status='active'").get('org-a',order.id).n,1);
    assert.equal(Number(f.supply.listStock(f.ctx)[0].reserved),2);
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'processing'});
    recordAllPhysicalOrderPicks(f,order.id);
    f.supply.completeOrderPicking(f.ctx,order.id,{note:'test-pick'});
    packAllPhysicalOrderLines(f,order.id);
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'ready_to_ship'});
    assert.throws(()=>f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'shipped',carrier:'DHL'}),/INVALID_INPUT/);
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'shipped',carrier:'DHL',trackingNumber:'DHL-TRACK-01',trackingUrl:'https://track.example.test/DHL-TRACK-01'});
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'delivered'});
    const detail=f.supply.portalOrderDetails(session.token,order.id);
    assert.equal(detail.order.status,'delivered');
    assert.equal(detail.shipment.shipment_status,'delivered');
    assert.equal(detail.shipment.tracking_number,'DHL-TRACK-01');
    assert.equal(detail.lines.length,1);
    assert.equal(Object.hasOwn(detail.lines[0],'supplier_id'),false);
    assert.ok(detail.events.length>=7);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_stock_reservations WHERE organization_id=? AND reference_id=? AND status='consumed'").get('org-a',order.id).n,1);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_inventory_ledger WHERE organization_id=? AND reference_id=? AND entry_type='consumption'").get('org-a',order.id).n,1);
    assert.equal(Number(f.supply.listStock(f.ctx)[0].on_hand),0);
    assert.throws(()=>f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'processing'}),/INVALID_ORDER_TRANSITION/);
    assert.throws(()=>f.supply.portalOrderDetails('invalid-token',order.id),/PORTAL_TOKEN_INVALID/);
  } finally { f.db.close(); }
});

test('customer order rejects mixed currencies instead of silently mispricing items',()=>{
  const f=fixture();
  try {
    const usd=f.supply.createItem(f.ctx,{sku:'USD-01',name:'USD Item',itemType:'material',currency:'USD',listPrice:10,published:true});
    const eur=f.supply.createItem(f.ctx,{sku:'EUR-01',name:'EUR Item',itemType:'material',currency:'EUR',listPrice:10,published:true});
    const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
    const session=f.store.exchangePortalAccess(access.token);
    assert.throws(()=>f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:usd.id,quantity:1},{itemId:eur.id,quantity:1}]}),/ORDER_CURRENCY_MISMATCH/);
  } finally { f.db.close(); }
});

test('catalog and inventory queries remain isolated by organization',()=>{
  const f=fixture();
  try {
    f.supply.createItem(f.ctx,{sku:'ORG-A-ITEM',name:'Tenant A Item',itemType:'material',published:true});
    const now = new Date().toISOString();
    f.db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)').run('org-b','Other Tenant',now);
    f.db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-b','owner-b@example.test','not-a-login-hash','active',now);
    f.db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('user-b','org-b','owner',now);
    const tenantB = {organizationId:'org-b',userId:'user-b',role:'owner',sessionId:'session-b',source:'api'};
    assert.equal(f.supply.listItems(tenantB).length,0);
    assert.equal(f.supply.marketplaceCatalog(tenantB).length,0);
    assert.equal(f.supply.listStock(tenantB).length,0);
  } finally { f.db.close(); }
});


test('cancelled customer orders release stock reservations without consuming inventory',()=>{
  const f=fixture();
  try {
    const wh=f.supply.createWarehouse(f.ctx,{code:'WH-CANCEL',name:'Cancellation Warehouse'});
    const item=f.supply.createItem(f.ctx,{sku:'CANCEL-01',name:'Returnable Stock',itemType:'material',published:true,listPrice:10});
    f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:5,reason:'Opening stock'});
    const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
    const session=f.store.exchangePortalAccess(access.token);
    const order=f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:item.id,quantity:3}]});
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'accepted'});
    assert.equal(Number(f.supply.listStock(f.ctx)[0].reserved),3);
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'cancelled'});
    const balance=f.supply.listStock(f.ctx)[0];
    assert.equal(Number(balance.on_hand),5);
    assert.equal(Number(balance.reserved),0);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_stock_reservations WHERE organization_id=? AND reference_id=? AND status='released'").get('org-a',order.id).n,1);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_inventory_ledger WHERE organization_id=? AND reference_id=? AND entry_type='release'").get('org-a',order.id).n,1);
  } finally { f.db.close(); }
});


test('order acceptance fails closed when aggregate available stock is insufficient',()=>{
  const f=fixture();
  try {
    const wh=f.supply.createWarehouse(f.ctx,{code:'WH-SHORT',name:'Shortage Warehouse'});
    const item=f.supply.createItem(f.ctx,{sku:'SHORT-01',name:'Scarce Stock',itemType:'material',published:true,listPrice:10});
    f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:1,reason:'Opening stock'});
    const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
    const session=f.store.exchangePortalAccess(access.token);
    const order=f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:item.id,quantity:2}]});
    assert.throws(()=>f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'accepted'}),/INSUFFICIENT_STOCK_FOR_ORDER/);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM sc_stock_reservations WHERE organization_id=? AND reference_id=?').get('org-a',order.id).n,0);
    assert.equal(Number(f.supply.listStock(f.ctx)[0].reserved),0);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_inventory_ledger WHERE organization_id=? AND entry_type='reservation'").get('org-a').n,0);
    assert.equal(f.supply.orderDetails(f.ctx,order.id).order.status,'submitted');
  } finally { f.db.close(); }
});


test('tracked inventory reserves and consumes multiple lots sharing one aggregate balance',()=>{
  const f=fixture();
  try {
    const wh=f.supply.createWarehouse(f.ctx,{code:'WH-MULTILOT',name:'Multi Lot Warehouse'});
    const item=f.supply.createItem(f.ctx,{sku:'MULTILOT-01',name:'Lot Tracked Material',itemType:'material',published:true,listPrice:12,trackLot:true});
    f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:5,lotCode:'LOT-A',reason:'First lot receipt'});
    f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:3,lotCode:'LOT-B',reason:'Second lot receipt'});
    const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
    const session=f.store.exchangePortalAccess(access.token);
    const order=f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:item.id,quantity:6}]});
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'accepted'});
    const active=f.supply.listReservations(f.ctx,order.id).filter(x=>x.status==='active');
    assert.equal(active.length,2,'separate lots in one stock balance require separate reservation rows');
    assert.deepEqual(active.map(x=>x.lot_code).sort(),['LOT-A','LOT-B']);
    assert.equal(active.reduce((sum,row)=>sum+Number(row.quantity),0),6);
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'processing'});
    recordAllPhysicalOrderPicks(f,order.id);
    f.supply.completeOrderPicking(f.ctx,order.id,{note:'test-pick'});
    packAllPhysicalOrderLines(f,order.id);
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'ready_to_ship'});
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'shipped',carrier:'DHL',trackingNumber:'MULTI-LOT-01'});
    const consumed=f.supply.listReservations(f.ctx,order.id).filter(x=>x.status==='consumed');
    assert.equal(consumed.length,2);
    assert.equal(f.db.prepare("SELECT COUNT(DISTINCT lot_id) n FROM sc_inventory_ledger WHERE organization_id=? AND reference_id=? AND entry_type='consumption'").get('org-a',order.id).n,2);
    const balance=f.supply.listStock(f.ctx)[0];
    assert.equal(Number(balance.on_hand),2);
    assert.equal(Number(balance.reserved),0);
  } finally { f.db.close(); }
});


test('service and digital marketplace items do not require physical stock reservations',()=>{
  const f=fixture();
  try {
    const service=f.supply.createItem(f.ctx,{sku:'SERVICE-01',name:'Remote Configuration',itemType:'service',published:true,listPrice:80});
    const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
    const session=f.store.exchangePortalAccess(access.token);
    const order=f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:service.id,quantity:1}]});
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'accepted'});
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM sc_stock_reservations WHERE organization_id=? AND reference_id=?').get('org-a',order.id).n,0);
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'processing'});
    f.supply.completeOrderPicking(f.ctx,order.id,{note:'test-pick'});
    packAllPhysicalOrderLines(f,order.id);
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'ready_to_ship'});
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'delivered'});
    assert.equal(f.supply.orderDetails(f.ctx,order.id).order.status,'delivered');
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM sc_shipments WHERE organization_id=? AND order_id=?').get('org-a',order.id).n,0);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM sc_inventory_ledger WHERE organization_id=? AND reference_id=? AND entry_type IN (\'reservation\',\'consumption\')').get('org-a',order.id).n,0);
  } finally { f.db.close(); }
});

test('physical orders require picking before ready_to_ship and emit shipment outbox',()=>{
  const f=fixture();
  try {
    const wh=f.supply.createWarehouse(f.ctx,{name:'Pick WH',code:'PICK-WH'});
    const item=f.supply.createItem(f.ctx,{sku:'PICK-01',name:'Pick Item',itemType:'material',currency:'USD',listPrice:25,published:true});
    f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:5,reason:'seed'});
    const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
    const session=f.store.exchangePortalAccess(access.token);
    const order=f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:item.id,quantity:1}]});
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'accepted'});
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'processing'});
    assert.throws(()=>f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'ready_to_ship'}),/PICKING_NOT_COMPLETE/);
    recordAllPhysicalOrderPicks(f,order.id);
    f.supply.completeOrderPicking(f.ctx,order.id,{note:'pick-1',correlationId:'corr-'+order.id});
    f.supply.completeOrderPicking(f.ctx,order.id,{note:'idempotent'});
    packAllPhysicalOrderLines(f,order.id);
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'ready_to_ship'});
    f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'shipped',carrier:'DHL',trackingNumber:'PICK-1',trackingUrl:'https://tracking.example.test/PICK-1'});
    const outbox=f.db.prepare("SELECT event_type,status,payload_json FROM integration_outbox WHERE organization_id=? AND event_type='commerce.order.shipped.v1'").all('org-a');
    assert.equal(outbox.length,1);
    assert.equal(outbox[0].status,'queued');
    const payload=JSON.parse(outbox[0].payload_json);
    assert.equal(payload.correlationId,'corr-'+order.id);
    assert.equal(payload.orderId,order.id);
    const events=f.db.prepare("SELECT event_type FROM sc_customer_order_events WHERE order_id=? ORDER BY created_at,id").all(order.id).map(r=>r.event_type);
    assert.ok(events.includes('picking_completed'));
    assert.ok(events.includes('shipment_notification_queued'));
    assert.equal(events.includes('portal_notified'),false,'queueing an outbox event must not claim customer notification delivery');
  } finally { f.db.close(); }
});


test('WMS cycle count requires complete count and independent admin approval before posting variance',()=>{
 const f=fixture();
 try {
  const wh=f.supply.createWarehouse(f.ctx,{code:'CC-WH',name:'Count Warehouse'});
  const item=f.supply.createItem(f.ctx,{sku:'CC-ITEM',name:'Counted Item',listPrice:10,published:true});
  f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:10,reason:'Opening stock'});
  const count=f.supply.createCycleCount(f.ctx,{warehouseId:wh.id,itemId:item.id,note:'Quarterly count'});
  assert.equal(count.status,'draft');
  assert.equal(count.lines.length,1);
  assert.equal(count.lines[0].expected_quantity,10);
  assert.throws(()=>f.supply.submitCycleCount(f.ctx,count.id),/CYCLE_COUNT_LINES_INCOMPLETE/);
  f.supply.recordCycleCountLine(f.ctx,count.id,count.lines[0].id,{countedQuantity:8,note:'Physical count'});
  assert.equal(f.supply.submitCycleCount(f.ctx,count.id).status,'submitted');
  assert.throws(()=>f.supply.approveCycleCount(f.ctx,count.id),/CYCLE_COUNT_APPROVER_MUST_DIFFER/);
  f.db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-b','manager@example.test','not-a-login-hash','active',new Date().toISOString());
  f.db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('user-b','org-a','admin',new Date().toISOString());
  const admin={organizationId:'org-a',userId:'user-a',role:'admin',sessionId:'session-a',source:'test'};
  f.store.grantMembershipSectorSite(admin,{userId:'user-b',sectorCode:'manufacturing_industrial',siteId:null,reason:'Cycle count approval test'});
  f.store.grantMembershipSectorSite(admin,{userId:'user-b',sectorCode:'manufacturing_industrial',siteId:'site-a',reason:'Cycle count warehouse site approval'});
  const approver={organizationId:'org-a',userId:'user-b',role:'admin',sessionId:'session-b',source:'api'};
  const approved=f.supply.approveCycleCount(approver,count.id,{reason:'Independent approval'});
  assert.equal(approved.status,'approved');
  assert.equal(approved.approved_by,'user-b');
  assert.equal(f.supply.listStock(f.ctx).find(x=>x.item_id===item.id).on_hand,8);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_inventory_ledger WHERE organization_id=? AND item_id=? AND entry_type='adjustment'").get('org-a',item.id).n,2);
 } finally { f.db.close(); }
});


test('customer support cases are tenant/customer scoped, idempotent and conversational',()=>{
 const f=fixture();
 try{
  const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
  const session=f.store.exchangePortalAccess(access.token);
  const created=f.supply.createPortalCase(session.token,{subject:'Delivery issue',description:'Shipment has not arrived',category:'delivery',priority:'high'},'case-create-1');
  assert.equal(created.customer_id,'customer-a');
  assert.equal(created.status,'open');
  assert.equal(created.messages.length,1);
  assert.equal(f.supply.createPortalCase(session.token,{subject:'Delivery issue',description:'Shipment has not arrived',category:'delivery',priority:'high'},'case-create-1').id,created.id);
  assert.throws(()=>f.supply.createPortalCase(session.token,{subject:'Different payload',description:'Different',category:'delivery',priority:'high'},'case-create-1'),/IDEMPOTENCY_KEY_REUSED/);
  const replied=f.supply.addPortalCaseMessage(session.token,created.id,{body:'Here is more information'},'case-message-1');
  assert.equal(replied.messages.length,2);
  const staff=f.supply.replyCustomerCase(f.ctx,created.id,{body:'We are investigating'},'staff-reply-1');
  assert.equal(staff.status,'awaiting_customer');
  assert.equal(staff.messages.length,3);
  const final=f.supply.addPortalCaseMessage(session.token,created.id,{body:'Thank you'},'case-message-2');
  assert.equal(final.status,'open');
  assert.equal(f.supply.listPortalCases(session.token).length,1);
  assert.throws(()=>f.supply.portalCaseDetails('invalid-token',created.id),/PORTAL_TOKEN_INVALID/);
 }finally{f.db.close();}
});


test('WMS cycle count refuses approval when inventory changes after the snapshot',()=>{
 const f=fixture();
 try{
  const wh=f.supply.createWarehouse(f.ctx,{code:'CC-STALE',name:'Stale Count Warehouse'});
  const item=f.supply.createItem(f.ctx,{sku:'CC-STALE-ITEM',name:'Stale Count Item',listPrice:5,published:true});
  f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:5,reason:'Opening stock'});
  const count=f.supply.createCycleCount(f.ctx,{warehouseId:wh.id,itemId:item.id});
  f.supply.recordCycleCountLine(f.ctx,count.id,count.lines[0].id,{countedQuantity:4});
  f.supply.submitCycleCount(f.ctx,count.id);
  f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:1,reason:'Concurrent receipt'});
  f.db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-c','approver@example.test','not-a-login-hash','active',new Date().toISOString());
  f.db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('user-c','org-a','admin',new Date().toISOString());
  const grantAdmin={organizationId:'org-a',userId:'user-a',role:'admin',sessionId:'session-a',source:'api'};
  f.store.grantMembershipSectorSite(grantAdmin,{userId:'user-c',sectorCode:'manufacturing_industrial',siteId:null,reason:'Cycle count approval test'});
  f.store.grantMembershipSectorSite(grantAdmin,{userId:'user-c',sectorCode:'manufacturing_industrial',siteId:'site-a',reason:'Cycle count warehouse site approval'});
  assert.throws(()=>f.supply.approveCycleCount({organizationId:'org-a',userId:'user-c',role:'admin',sessionId:'session-c',source:'api'},count.id),/CYCLE_COUNT_STOCK_CHANGED_RECOUNT_REQUIRED/);
  assert.equal(f.supply.cycleCountDetails(f.ctx,count.id).status,'submitted');
 }finally{f.db.close();}
});


test('WMS tracked cycle counts capture lot and serial identities and post per-identity variances',()=>{
 const f=fixture();
 try{
  const wh=f.supply.createWarehouse(f.ctx,{code:'CC-TRACKED',name:'Tracked Count Warehouse'});
  const bin=f.supply.createBin(f.ctx,{warehouseId:wh.id,code:'TRACKED-A'});
  const lotItem=f.supply.createItem(f.ctx,{sku:'CC-LOT-01',name:'Lot Tracked Material',trackLot:true});
  f.supply.adjustStock(f.ctx,{itemId:lotItem.id,warehouseId:wh.id,binId:bin.id,quantityDelta:10,lotCode:'LOT-CC-01',reason:'Tracked opening receipt'});
  const lotCount=f.supply.createCycleCount(f.ctx,{warehouseId:wh.id,itemId:lotItem.id,note:'Lot-specific count'});
  assert.equal(lotCount.lines.length,1);
  assert.equal(lotCount.lines[0].lot_code,'LOT-CC-01');
  assert.equal(Number(lotCount.lines[0].expected_quantity),10);
  const extra=f.supply.addCycleCountLine(f.ctx,lotCount.id,{binId:bin.id,lotCode:'LOT-CC-02'}).lines.find(x=>x.lot_code==='LOT-CC-02');
  assert.ok(extra);
  assert.equal(Number(extra.expected_quantity),0);
  const original=lotCount.lines[0];
  const otherItem=f.supply.createItem(f.ctx,{sku:'CC-LOT-OTHER',name:'Different tracked item',trackLot:true});
  f.supply.adjustStock(f.ctx,{itemId:otherItem.id,warehouseId:wh.id,binId:bin.id,quantityDelta:1,lotCode:'LOT-OTHER',reason:'Other item lot'});
  const otherLot=f.db.prepare('SELECT id FROM sc_item_lots WHERE organization_id=? AND item_id=?').get('org-a',otherItem.id);
  assert.throws(()=>f.db.prepare("INSERT INTO sc_cycle_count_lines (id,organization_id,count_id,item_id,bin_id,lot_id,expected_quantity) VALUES (?,?,?,?,?,?,?)").run('cc-wrong-lot-item','org-a',lotCount.id,lotItem.id,bin.id,otherLot.id,0),/SC_CYCLE_COUNT_LINE_LOT_ITEM_MISMATCH/);
  f.supply.recordCycleCountLine(f.ctx,lotCount.id,original.id,{countedQuantity:8,note:'Two units missing'});
  f.supply.recordCycleCountLine(f.ctx,lotCount.id,extra.id,{countedQuantity:1,note:'One unregistered lot unit found'});
  f.supply.submitCycleCount(f.ctx,lotCount.id);

  const serialItem=f.supply.createItem(f.ctx,{sku:'CC-SERIAL-01',name:'Serialized Equipment',trackSerial:true});
  f.supply.adjustStock(f.ctx,{itemId:serialItem.id,warehouseId:wh.id,binId:bin.id,quantityDelta:1,serialNumber:'SN-CC-01',reason:'Serialized opening receipt'});
  const serialCount=f.supply.createCycleCount(f.ctx,{warehouseId:wh.id,itemId:serialItem.id,note:'Serial verification'});
  assert.equal(serialCount.lines.length,1);
  assert.equal(serialCount.lines[0].serial_number,'SN-CC-01');
  assert.equal(Number(serialCount.lines[0].expected_quantity),1);
  assert.throws(()=>f.supply.recordCycleCountLine(f.ctx,serialCount.id,serialCount.lines[0].id,{countedQuantity:0.5}),/CYCLE_COUNT_SERIAL_QUANTITY_INVALID/);
  f.supply.recordCycleCountLine(f.ctx,serialCount.id,serialCount.lines[0].id,{countedQuantity:0,note:'Serial not present'});
  f.supply.submitCycleCount(f.ctx,serialCount.id);

  f.db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-b','tracked-manager@example.test','not-a-login-hash','active',new Date().toISOString());
  f.db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('user-b','org-a','admin',new Date().toISOString());
  const grantAdmin={organizationId:'org-a',userId:'user-a',role:'admin',sessionId:'session-a',source:'api'};
  f.store.grantMembershipSectorSite(grantAdmin,{userId:'user-b',sectorCode:'manufacturing_industrial',siteId:null,reason:'Tracked count approval'});
  f.store.grantMembershipSectorSite(grantAdmin,{userId:'user-b',sectorCode:'manufacturing_industrial',siteId:'site-a',reason:'Tracked count warehouse site approval'});
  const approver={organizationId:'org-a',userId:'user-b',role:'admin',sessionId:'session-b',source:'api'};
  assert.equal(f.supply.approveCycleCount(approver,lotCount.id,{reason:'Lot-level variance verified'}).status,'approved');
  assert.equal(f.supply.approveCycleCount(approver,serialCount.id,{reason:'Serial absence verified'}).status,'approved');
  const lotBalances=f.db.prepare('SELECT l.lot_code,COALESCE(SUM(g.quantity_delta),0) quantity FROM sc_item_lots l LEFT JOIN sc_inventory_ledger g ON g.lot_id=l.id AND g.organization_id=l.organization_id AND g.item_id=l.item_id AND g.warehouse_id=? AND g.entry_type IN (\'receipt\',\'adjustment\',\'transfer_in\',\'transfer_out\',\'consumption\') WHERE l.organization_id=? AND l.item_id=? GROUP BY l.id,l.lot_code ORDER BY l.lot_code').all(wh.id,'org-a',lotItem.id);
  assert.deepEqual(lotBalances.map(x=>[x.lot_code,Number(x.quantity)]),[['LOT-CC-01',8],['LOT-CC-02',1]]);
  assert.equal(f.db.prepare("SELECT COALESCE(SUM(quantity_delta),0) quantity FROM sc_inventory_ledger WHERE organization_id=? AND item_id=? AND entry_type IN ('receipt','adjustment','transfer_in','transfer_out','consumption')").get('org-a',serialItem.id).quantity,0);
  assert.throws(()=>f.supply.adjustStock(f.ctx,{itemId:lotItem.id,warehouseId:wh.id,quantityDelta:1,reason:'Missing lot identity'}),/LOT_TRACKING_REQUIRED/);
 }finally{f.db.close();}
});

test('WMS tracked cycle count rejects approval after a lot ledger changes from its snapshot',()=>{
 const f=fixture();
 try{
  const wh=f.supply.createWarehouse(f.ctx,{code:'CC-TRACKED-STALE',name:'Tracked Stale Warehouse'});
  const item=f.supply.createItem(f.ctx,{sku:'CC-TRACKED-STALE-01',name:'Tracked Stale Item',trackLot:true});
  f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:5,lotCode:'LOT-STALE',reason:'Opening tracked stock'});
  const count=f.supply.createCycleCount(f.ctx,{warehouseId:wh.id,itemId:item.id});
  f.supply.recordCycleCountLine(f.ctx,count.id,count.lines[0].id,{countedQuantity:4});
  f.supply.submitCycleCount(f.ctx,count.id);
  f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:1,lotCode:'LOT-STALE',reason:'Concurrent receipt'});
  f.db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-d','tracked-approver@example.test','not-a-login-hash','active',new Date().toISOString());
  f.db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('user-d','org-a','admin',new Date().toISOString());
  const grantAdmin={organizationId:'org-a',userId:'user-a',role:'admin',sessionId:'session-a',source:'api'};
  f.store.grantMembershipSectorSite(grantAdmin,{userId:'user-d',sectorCode:'manufacturing_industrial',siteId:null,reason:'Tracked stale count approval'});
  f.store.grantMembershipSectorSite(grantAdmin,{userId:'user-d',sectorCode:'manufacturing_industrial',siteId:'site-a',reason:'Tracked stale warehouse site approval'});
  assert.throws(()=>f.supply.approveCycleCount({organizationId:'org-a',userId:'user-d',role:'admin',sessionId:'session-d',source:'api'},count.id),/CYCLE_COUNT_STOCK_CHANGED_RECOUNT_REQUIRED/);
  assert.equal(f.supply.cycleCountDetails(f.ctx,count.id).status,'submitted');
 }finally{f.db.close();}
});

test('commerce order invoice is issued once and exposed only in its owning customer portal',()=>{
 const f=fixture();
 try{
  const item=f.supply.createItem(f.ctx,{sku:'INV-ORDER-01',name:'Order Invoice Part',itemType:'equipment',currency:'USD',listPrice:45,published:true});
  const wh=f.supply.createWarehouse(f.ctx,{code:'INV-ORDER-WH',name:'Invoice Order Warehouse'});
  f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:2,reason:'Opening invoice order stock'});
  const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
  const session=f.store.exchangePortalAccess(access.token);
  const order=f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:item.id,quantity:2}]});
  f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'accepted'});
  const invoice=f.supply.createOrderInvoice(f.ctx,order.id,{notes:'Buyer order invoice'});
  assert.equal(invoice.status,'issued');
  assert.equal(invoice.customer_id,'customer-a');
  assert.equal(invoice.total,90);
  const orderRow=f.db.prepare('SELECT invoice_id FROM sc_customer_orders WHERE id=? AND organization_id=?').get(order.id,'org-a');
  assert.equal(orderRow.invoice_id,invoice.id);
  assert.equal(f.supply.createOrderInvoice(f.ctx,order.id).id,invoice.id);
  const portal=f.supply.portalOrderDetails(session.token,order.id);
  assert.equal(portal.invoice.id,invoice.id);
  assert.equal(portal.invoice.lines.length,1);
  assert.equal(portal.invoice.total,90);
 }finally{f.db.close();}
});


test('customer portal order creation is idempotent and rejects key reuse with changed payload',()=>{
 const f=fixture();
 try{
  const item=f.supply.createItem(f.ctx,{sku:'PORTAL-IDEM-01',name:'Portal Idempotency Item',itemType:'equipment',currency:'USD',listPrice:20,published:true});
  const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
  const session=f.store.exchangePortalAccess(access.token);
  const request={currency:'USD',lines:[{itemId:item.id,quantity:2}],notes:'one buyer request'};
  const first=f.supply.createPortalOrder(session.token,request,'portal-order-key-01');
  const retry=f.supply.createPortalOrder(session.token,request,'portal-order-key-01');
  assert.equal(retry.id,first.id);
  assert.throws(()=>f.supply.createPortalOrder(session.token,{...request,notes:'different request'},'portal-order-key-01'),/IDEMPOTENCY_KEY_REUSED/);
  assert.equal(f.supply.portalOrders(session.token).length,1);
 }finally{f.db.close();}
});


test('physical shipment is blocked until every order line is assigned to a package',()=>{
 const f=fixture();
 try{
  const wh=f.supply.createWarehouse(f.ctx,{code:'PACK-WH',name:'Packing Warehouse'});
  const item=f.supply.createItem(f.ctx,{sku:'PACK-ITEM-01',name:'Packing Item',itemType:'equipment',currency:'USD',listPrice:15,published:true});
  f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:3,reason:'Packing test stock'});
  const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
  const session=f.store.exchangePortalAccess(access.token);
  const order=f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:item.id,quantity:2}]});
  f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'accepted'});
  f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'processing'});
  recordAllPhysicalOrderPicks(f,order.id);
  f.supply.completeOrderPicking(f.ctx,order.id,{note:'Pick complete'});
  assert.throws(()=>f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'ready_to_ship'}),/PACKING_NOT_COMPLETE/);
  const line=f.supply.orderDetails(f.ctx,order.id).lines[0];
  f.supply.completeOrderPacking(f.ctx,order.id,{packages:[{packageNumber:'PACK-TEST-1',weightKg:1.2,dimensions:{lengthCm:20,widthCm:15,heightCm:10},lines:[{orderLineId:line.id,quantity:2}]}]});
  const detail=f.supply.orderDetails(f.ctx,order.id);
  assert.equal(detail.packages.length,1);
  assert.equal(detail.packages[0].lines[0].quantity,2);
  assert.equal(f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'ready_to_ship'}).order.status,'ready_to_ship');
 }finally{f.db.close();}
});


test('WMS pick confirmation is reservation-bound, quantity-complete and idempotent',()=>{
 const f=fixture();
 try{
  const wh=f.supply.createWarehouse(f.ctx,{code:'PICK-WH',name:'Pick Warehouse'});
  const item=f.supply.createItem(f.ctx,{sku:'PICK-ITEM-01',name:'Pick Item',itemType:'material',currency:'USD',listPrice:10,published:true});
  f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:5,reason:'Pick test stock'});
  const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
  const session=f.store.exchangePortalAccess(access.token);
  const order=f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:item.id,quantity:2}]});
  f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'accepted'});
  f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'processing'});
  const reservation=f.db.prepare("SELECT id,quantity FROM sc_stock_reservations WHERE organization_id=? AND reference_type='customer_order' AND reference_id=? AND status='active'").get('org-a',order.id);
  const partial={lines:[{reservationId:reservation.id,quantity:1}]};
  f.supply.recordOrderPick(f.ctx,order.id,partial,'pick-batch-01');
  f.supply.recordOrderPick(f.ctx,order.id,partial,'pick-batch-01');
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM sc_customer_order_picks WHERE organization_id=? AND order_id=?').get('org-a',order.id).n,1);
  assert.throws(()=>f.supply.completeOrderPicking(f.ctx,order.id),/PICKING_QUANTITY_INCOMPLETE/);
  assert.throws(()=>f.supply.recordOrderPick(f.ctx,order.id,{lines:[{reservationId:reservation.id,quantity:2}]},'pick-batch-01'),/IDEMPOTENCY_KEY_REUSED/);
  f.supply.recordOrderPick(f.ctx,order.id,{lines:[{reservationId:reservation.id,quantity:1}]},'pick-batch-02');
  f.supply.completeOrderPicking(f.ctx,order.id);
  assert.equal(f.supply.orderDetails(f.ctx,order.id).events.some(e=>e.event_type==='picking_completed'),true);
 }finally{f.db.close();}
});


test('customer cancellation request is idempotent and approval releases reservations',()=>{
 const f=fixture();
 try{
  const wh=f.supply.createWarehouse(f.ctx,{code:'CANCEL-WH',name:'Cancellation Warehouse'});
  const item=f.supply.createItem(f.ctx,{sku:'CANCEL-ITEM-01',name:'Cancellation Item',itemType:'equipment',currency:'USD',listPrice:25,published:true});
  f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:4,reason:'Cancellation test stock'});
  const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
  const session=f.store.exchangePortalAccess(access.token);
  const order=f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:item.id,quantity:2}]});
  f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'accepted'});
  const payload={reason:'Customer no longer needs this order.'};
  const first=f.supply.createPortalCancellationRequest(session.token,order.id,payload,'cancel-request-01');
  const retry=f.supply.createPortalCancellationRequest(session.token,order.id,payload,'cancel-request-01');
  assert.equal(retry.id,first.id);
  assert.throws(()=>f.supply.createPortalCancellationRequest(session.token,order.id,{reason:'Changed reason'},'cancel-request-01'),/IDEMPOTENCY_KEY_REUSED/);
  const decided=f.supply.decideOrderCancellationRequest(f.ctx,first.id,{decision:'approved',reason:'Approved before dispatch.'});
  assert.equal(decided.status,'approved');
  assert.equal(f.supply.orderDetails(f.ctx,order.id).order.status,'cancelled');
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_stock_reservations WHERE organization_id=? AND reference_id=? AND status='active'").get('org-a',order.id).n,0);
 }finally{f.db.close();}
});


test('customer cancellation is blocked after physical picking requires a return authorization',()=>{
 const f=fixture();
 try{
  const wh=f.supply.createWarehouse(f.ctx,{code:'CANCEL-PICK-WH',name:'Picked Cancellation Warehouse'});
  const item=f.supply.createItem(f.ctx,{sku:'CANCEL-PICK-01',name:'Picked Item',itemType:'equipment',currency:'USD',listPrice:12,published:true});
  f.supply.adjustStock(f.ctx,{itemId:item.id,warehouseId:wh.id,quantityDelta:3,reason:'Picked cancellation stock'});
  const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
  const session=f.store.exchangePortalAccess(access.token);
  const order=f.supply.createPortalOrder(session.token,{currency:'USD',lines:[{itemId:item.id,quantity:1}]});
  f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'accepted'});
  f.supply.transitionOrder(f.ctx,order.id,{targetStatus:'processing'});
  recordAllPhysicalOrderPicks(f,order.id);
  f.supply.completeOrderPicking(f.ctx,order.id);
  assert.throws(()=>f.supply.createPortalCancellationRequest(session.token,order.id,{reason:'Cancel after picking'},'cancel-after-pick-01'),/RETURN_AUTHORIZATION_REQUIRED/);
 }finally{f.db.close();}
});


test('customer notification preferences are portal-scoped and persist explicit channel consent',()=>{
 const f=fixture();
 try{
  const access=f.store.createPortalAccess(f.ctx,{customerId:'customer-a',ttlHours:1});
  const session=f.store.exchangePortalAccess(access.token);
  const defaults=f.supply.portalPreferences(session.token);
  assert.equal(defaults.in_app_enabled,1);
  assert.equal(defaults.email_enabled,0);
  const saved=f.supply.updatePortalPreferences(session.token,{email_enabled:true,whatsapp_enabled:true,marketing_opt_in:false,order_updates:true,service_updates:false});
  assert.equal(saved.email_enabled,1);
  assert.equal(saved.whatsapp_enabled,1);
  assert.equal(saved.service_updates,0);
  assert.equal(f.supply.portalPreferences(session.token).marketing_opt_in,0);
  assert.throws(()=>f.supply.updatePortalPreferences(session.token,{email_enabled:'yes'}),/INVALID_PORTAL_PREFERENCE/);
 }finally{f.db.close();}
});


test('customer portal documents are customer-scoped, idempotent and integrity checked',()=>{
 const f=fixture();
 try{
  const ctx={organizationId:'org-a',customerId:'customer-a',userId:null,role:'customer_portal'};
  const content='customer evidence document';
  const payload={fileName:'proof.txt',mediaType:'text/plain',contentBase64:Buffer.from(content).toString('base64')};
  const first=f.store.storePortalDocument(ctx,payload,'portal-document-0001');
  const retry=f.store.storePortalDocument(ctx,payload,'portal-document-0001');
  assert.equal(retry.id,first.id);
  assert.equal(f.store.listPortalDocuments(ctx).length,1);
  const downloaded=f.store.getPortalDocument(ctx,first.id);
  assert.equal(downloaded.buffer.toString('utf8'),content);
  assert.equal(downloaded.meta.file_name,'proof.txt');
  assert.throws(()=>f.store.storePortalDocument(ctx,{...payload,contentBase64:Buffer.from('different').toString('base64')},'portal-document-0001'),/IDEMPOTENCY_KEY_REUSED/);
  const other={organizationId:'org-a',customerId:'customer-b',userId:null,role:'customer_portal'};
  assert.equal(f.store.listPortalDocuments(other).length,0);
  assert.throws(()=>f.store.getPortalDocument(other,first.id),/NOT_FOUND/);
 }finally{f.db.close();}
});
