'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { Store } = require('../src/store');
const { EnterpriseSupplyChain } = require('../src/enterprise-supply-chain');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const net = require('node:net');

async function waitForServer(child) {
  return new Promise((resolve,reject)=>{
    let output='',errorOutput='';
    const timeout=setTimeout(()=>{cleanup();child.kill('SIGTERM');reject(new Error('server startup timed out: '+output+' STDERR: '+errorOutput));},15000);
    const cleanup=()=>{clearTimeout(timeout);child.stdout.off('data',onData);child.off('error',onError);child.off('exit',onExit);};
    const onData=chunk=>{output+=chunk.toString();const match=output.match(/OpsCore Starter: http:\/\/[^:]+:(\d+)/);if(match){cleanup();resolve(Number(match[1]));}};
    const onError=error=>{cleanup();reject(error);};
    const onExit=code=>{cleanup();reject(new Error('server exited '+code+': '+output+' STDERR: '+errorOutput));};
    child.stdout.on('data',onData);child.stderr.on('data',chunk=>{errorOutput+=chunk.toString();});child.once('error',onError);child.once('exit',onExit);
  });
}
function cookieFrom(header) { return String(header||'').split(';')[0]; }
async function reservePort() {
  return new Promise((resolve,reject)=>{
    const server=net.createServer();
    server.once('error',reject);
    server.listen(0,'127.0.0.1',()=>{
      const address=server.address();
      server.close(error=>error?reject(error):resolve(address.port));
    });
  });
}

test('HTTP: warehouse, supplier, marketplace, customer portal and shipment lifecycle work end-to-end',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'opscore-supply-http-'));
  const db=path.join(dir,'supply.sqlite');
  const port=await reservePort();
  const child=spawn(process.execPath,['src/server.js'],{
    cwd:path.resolve(__dirname,'..'),
    env:{...process.env,NODE_ENV:'test',PORT:String(port),HOST:'127.0.0.1',PUBLIC_ORIGIN:`http://127.0.0.1:${port}`,SQLITE_PATH:db,OPSC_REPOSITORY_PATH:path.join(dir,'files')},
    stdio:['ignore','pipe','pipe']
  });
  let base='';
  try {
    const assignedPort=await waitForServer(child);
    base='http://127.0.0.1:'+assignedPort;
    const call=async(pathname,options={})=>{
      const method=options.method||'GET';
      const headers={origin:base,...(options.body?{'content-type':'application/json'}:{}),...(options.cookie?{cookie:options.cookie}:{}),...(method!=='GET'?{'idempotency-key':crypto.randomUUID()}:{}),...(options.headers||{})};
      const response=await fetch(base+pathname,{method,headers,...(options.body?{body:JSON.stringify(options.body)}:{})});
      return {response,data:await response.json().catch(()=>null)};
    };

    let x=await call('/api/v1/auth/bootstrap',{method:'POST',body:{orgName:'Supply HTTP E2E',email:'owner@supply.test',password:'Strong-pass-2026'}});
    assert.equal(x.response.status,201);
    x=await call('/api/v1/auth/login',{method:'POST',body:{email:'owner@supply.test',password:'Strong-pass-2026'}});
    assert.equal(x.response.status,200);
    const staffCookie=cookieFrom(x.response.headers.get('set-cookie'));
    assert.match(staffCookie,/^__Host-opscore_session=/);
    const ownerId=x.data.user?.id;
    assert.ok(ownerId,'login response must expose the authenticated owner ID');

    x=await call('/api/v1/customers',{method:'POST',cookie:staffCookie,body:{name:'Buyer E2E',email:'buyer@supply.test'}});
    assert.equal(x.response.status,201);
    const customer=x.data;

    // Explicit tenant-sector/site configuration and grants are required before
    // Warehouse Intelligence can create or access a warehouse.
    x=await call('/api/v1/sites',{method:'POST',cookie:staffCookie,body:{name:'Central Operations Site',address:'Test Site',customerId:customer.id}}); 
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const site=x.data;
    const sectorCode='manufacturing_industrial';
    x=await call('/api/v1/admin/sectors/assignments',{method:'POST',cookie:staffCookie,body:{sectorCode}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    x=await call('/api/v1/admin/sectors/sites',{method:'POST',cookie:staffCookie,body:{sectorCode,siteId:site.id}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    // A tenant-enabled second sector is still denied until this member receives its own grant.
    x=await call('/api/v1/admin/sectors/assignments',{method:'POST',cookie:staffCookie,body:{sectorCode:'retail_distribution'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    x=await call('/api/v1/supply/items',{method:'POST',cookie:staffCookie,body:{sku:'UNAUTHORIZED-RETAIL',name:'Unauthorized Retail Item',sectorCode:'retail_distribution'}});
    assert.equal(x.response.status,403,JSON.stringify(x.data));
    x=await call('/api/v1/supply/warehouses',{method:'POST',cookie:staffCookie,body:{code:'WH-UNAUTHORIZED',name:'Unauthorized Retail Warehouse',sectorCode:'retail_distribution',siteId:site.id}});
    assert.equal(x.response.status,403,JSON.stringify(x.data));
    x=await call('/api/v1/admin/sectors/grants',{method:'POST',cookie:staffCookie,body:{userId:ownerId,sectorCode,reason:'Warehouse sector administration grant'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    x=await call('/api/v1/admin/sectors/grants',{method:'POST',cookie:staffCookie,body:{userId:ownerId,sectorCode,siteId:site.id,reason:'Warehouse site operations grant'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    x=await call('/api/v1/assets',{method:'POST',cookie:staffCookie,body:{name:'Pump Asset Scanner E2E',assetType:'pump',externalRef:'ASSET-PUMP-SCAN-E2E',siteId:site.id}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const scannerAsset=x.data;
    x=await call('/api/v1/operational-codes?code='+encodeURIComponent('ASSET-PUMP-SCAN-E2E'),{cookie:staffCookie});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.equal(x.data.status,'matched');
    assert.equal(x.data.entityType,'asset');
    assert.equal(x.data.asset.id,scannerAsset.id,'asset scan must resolve only inside an explicitly granted site');


    // Seed a published item in a second tenant sector, then revoke the staff grant.
    x=await call('/api/v1/admin/sectors/grants',{method:'POST',cookie:staffCookie,body:{userId:ownerId,sectorCode:'retail_distribution',reason:'Temporary retail catalogue setup'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const retailGrant=x.data;
    x=await call('/api/v1/supply/items',{method:'POST',cookie:staffCookie,body:{sku:'RETAIL-ONLY',name:'Retail Only Item',sectorCode:'retail_distribution',itemType:'material',currency:'USD',listPrice:25,published:true}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const retailItem=x.data;
    x=await call('/api/v1/admin/sectors/grants/'+encodeURIComponent(retailGrant.id)+'/revoke',{method:'POST',cookie:staffCookie,body:{reason:'Retail setup complete; sector access removed'}});
    assert.equal(x.response.status,200,JSON.stringify(x.data));

    x=await call('/api/v1/supply/warehouses',{method:'POST',cookie:staffCookie,body:{organizationId:'org_forged_tenant',code:'WH-CENTRAL',name:'Central Warehouse',sectorCode:'manufacturing_industrial',siteId:site.id,countryCode:'EG',timezone:'Africa/Cairo'}});
    assert.equal(x.response.status,201);
    const central=x.data;
    assert.equal(central.organization_id,site.organization_id,'client-supplied tenant identifiers must not override the authenticated tenant');
    assert.equal(central.site_id,site.id);
    x=await call('/api/v1/supply/bins',{method:'POST',cookie:staffCookie,body:{warehouseId:central.id,code:'A-FOREIGN-BIN',zone:'A'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const centralBin=x.data;
    x=await call('/api/v1/supply/warehouses',{method:'POST',cookie:staffCookie,body:{code:'WH-REGIONAL',name:'Regional Warehouse',sectorCode:'manufacturing_industrial',siteId:site.id,countryCode:'EG',timezone:'Africa/Cairo'}});
    assert.equal(x.response.status,201);
    const regional=x.data;

    // Legacy work-order spare parts are explicitly mapped to WMS and use WMS
    // balances/reservations/ledger for the full receive-reserve-consume-return lifecycle.
    x=await call('/api/v1/supply/items',{method:'POST',cookie:staffCookie,body:{
      sku:'SPARE-PUMP-SEAL-E2E',name:'Pump Seal Spare Part',itemType:'spare_part',
      sectorCode:'manufacturing_industrial',categoryCode:'spare_parts',unitCode:'unit',currency:'USD'
    }});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const sparePartItem=x.data;
    const legacySeedDb=new DatabaseSync(db);
    const legacyNow=new Date().toISOString();
    const legacyPartId='legacy_part_pump_seal_e2e';
    const legacyLocationId='legacy_location_central_e2e';
    const legacyWorkOrderId='legacy_work_order_pump_seal_e2e';
    try {
      legacySeedDb.prepare('INSERT INTO parts (id,organization_id,sku,name,unit,active,created_at,updated_at) VALUES (?,?,?,?,?,1,?,?)')
        .run(legacyPartId,site.organization_id,'SPARE-PUMP-SEAL-E2E','Pump Seal Spare Part','unit',legacyNow,legacyNow);
      legacySeedDb.prepare('INSERT INTO parts (id,organization_id,sku,name,unit,active,created_at,updated_at) VALUES (?,?,?,?,?,1,?,?)')
        .run('legacy_part_unmapped_e2e',site.organization_id,'LEGACY-ONLY-NOT-MAPPED','Unmapped Legacy Part','unit',legacyNow,legacyNow);
      legacySeedDb.prepare('INSERT INTO inventory_locations (id,organization_id,name,created_at) VALUES (?,?,?,?)')
        .run(legacyLocationId,site.organization_id,'Legacy Central Parts Location',legacyNow);
      legacySeedDb.prepare(`INSERT INTO work_orders (id,organization_id,number,title,description,status,priority,customer_id,site_id,assigned_to,team_name,due_at,created_by,created_at,updated_at) VALUES (?,?,?,?,?,'open','normal',?,?,NULL,NULL,NULL,?,?,?)`)
        .run(legacyWorkOrderId,site.organization_id,'WO-LEGACY-SPARE-E2E','Legacy spare-part WMS acceptance','HTTP acceptance fixture',customer.id,site.id,ownerId,legacyNow,legacyNow);
    } finally {
      legacySeedDb.close();
    }
    x=await call('/api/v1/supply/legacy-parts/item-mappings',{method:'POST',cookie:staffCookie,body:{
      legacyPartId,sectorCode:'manufacturing_industrial',wmsItemId:sparePartItem.id,
      reason:'Exact SKU and unit match for migration acceptance'
    }});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    x=await call('/api/v1/supply/legacy-parts/location-mappings',{method:'POST',cookie:staffCookie,body:{
      legacyLocationId,sectorCode:'manufacturing_industrial',siteId:site.id,warehouseId:central.id,binId:centralBin.id,
      reason:'Explicit legacy location to authorized WMS site and bin'
    }});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    x=await call('/api/v1/supply/stock/adjust',{method:'POST',cookie:staffCookie,body:{
      itemId:sparePartItem.id,warehouseId:central.id,binId:centralBin.id,quantityDelta:10,reason:'WMS spare part opening stock'
    }});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    const receiptHeaders={'idempotency-key':'legacy-spare-receipt-e2e-001'};
    x=await call('/api/v1/inventory/receive',{method:'POST',cookie:staffCookie,headers:receiptHeaders,body:{
      partId:legacyPartId,locationId:legacyLocationId,quantity:3,reason:'Legacy receipt through WMS adapter'
    }});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    const firstLegacyReceipt=x.data;
    x=await call('/api/v1/inventory/receive',{method:'POST',cookie:staffCookie,headers:receiptHeaders,body:{
      partId:legacyPartId,locationId:legacyLocationId,quantity:3,reason:'Legacy receipt through WMS adapter'
    }});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.equal(x.data.id,firstLegacyReceipt.id,'same receipt idempotency key must not create a second WMS receipt');
    x=await call('/api/v1/inventory',{cookie:staffCookie});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.equal(x.data.find(row=>row.part_id===legacyPartId)?.quantity,13,
      'legacy inventory compatibility read must project the authoritative WMS balance including the single receipt');
    x=await call('/api/v1/work-order-parts/reserve',{method:'POST',cookie:staffCookie,body:{
      workOrderId:legacyWorkOrderId,partId:legacyPartId,locationId:legacyLocationId,quantity:2
    }});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const legacyWorkOrderPart=x.data;
    assert.ok(legacyWorkOrderPart.wms_reservation_id,'work-order part must reference the WMS reservation');
    x=await call('/api/v1/work-order-parts/'+encodeURIComponent(legacyWorkOrderPart.id)+'/consume',{method:'POST',cookie:staffCookie});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.equal(x.data.status,'consumed');
    x=await call('/api/v1/work-order-parts/'+encodeURIComponent(legacyWorkOrderPart.id)+'/return',{method:'POST',cookie:staffCookie,body:{
      reason:'Unused spare part returned after work-order completion'
    }});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.equal(x.data.status,'returned');
    x=await call('/api/v1/work-order-parts/reserve',{method:'POST',cookie:staffCookie,body:{
      workOrderId:legacyWorkOrderId,partId:legacyPartId,locationId:legacyLocationId,quantity:1
    }});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const releasableWorkOrderPart=x.data;
    x=await call('/api/v1/work-order-parts/'+encodeURIComponent(releasableWorkOrderPart.id)+'/release',{method:'POST',cookie:staffCookie,body:{
      reason:'Work order rescheduled; release unused spare part'
    }});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.equal(x.data.status,'returned','release must transition the legacy work-order part without consuming WMS on-hand');
    x=await call('/api/v1/supply/stock',{cookie:staffCookie});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    const finalSparePartBalance=x.data.find(row=>row.item_id===sparePartItem.id&&row.warehouse_id===central.id&&row.bin_id===centralBin.id);
    assert.equal(Number(finalSparePartBalance?.on_hand),13,
      'WMS on-hand must return to its pre-reservation quantity after consumption and return');
    assert.equal(Number(finalSparePartBalance?.reserved),0,
      'release must clear the WMS reserved balance exactly once');

    // Operational barcode lookup must read authoritative WMS items and balances,
    // not the legacy parts/inventory_stock projection.
    x=await call('/api/v1/operational-codes?code='+encodeURIComponent('SPARE-PUMP-SEAL-E2E'),{cookie:staffCookie});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.equal(x.data.status,'matched');
    assert.equal(x.data.entityType,'part');
    assert.equal(x.data.part.id,sparePartItem.id,'scanner must resolve the canonical WMS item ID');
    assert.equal(Number(x.data.part.total_quantity),13,'scanner quantity must be WMS on-hand less reservations');
    assert.ok(x.data.part.stock_by_location.some(row=>row.location_name.includes('Central Warehouse')&&Number(row.quantity)===13),
      'scanner stock must be restricted to the operator exact-site grant and WMS warehouse');
    x=await call('/api/v1/operational-codes?code='+encodeURIComponent(legacyPartId),{cookie:staffCookie});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.equal(x.data.status,'matched');
    assert.equal(x.data.part.id,sparePartItem.id,'an explicitly mapped legacy part code must resolve to the canonical WMS item');
    assert.equal(Number(x.data.part.total_quantity),13,'legacy barcode resolution must still read WMS stock, not legacy inventory');
    x=await call('/api/v1/operational-codes?code='+encodeURIComponent('legacy_part_unmapped_e2e'),{cookie:staffCookie});
    assert.equal(x.response.status,200);
    assert.equal(x.data.status,'not_found','unmapped legacy material must remain quarantined from operational scanning');
    x=await call('/api/v1/operational-codes?code='+encodeURIComponent('https://untrusted.example/ASSET-1'),{cookie:staffCookie});
    assert.equal(x.response.status,422,'operational scanner must reject arbitrary URLs');
    x=await call('/api/v1/operational-codes?code='+encodeURIComponent('LEGACY-ONLY-NOT-MAPPED'),{cookie:staffCookie});
    assert.equal(x.response.status,200);
    assert.equal(x.data.status,'not_found','legacy-only material without a WMS binding must not appear as authoritative stock');

    // A warehouse in another site is inaccessible immediately after its grant is revoked.
    x=await call('/api/v1/sites',{method:'POST',cookie:staffCookie,body:{name:'Restricted Site B',address:'Test Site B'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const restrictedSite=x.data;
    x=await call('/api/v1/admin/sectors/sites',{method:'POST',cookie:staffCookie,body:{sectorCode,siteId:restrictedSite.id}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    x=await call('/api/v1/admin/sectors/grants',{method:'POST',cookie:staffCookie,body:{userId:ownerId,sectorCode,siteId:restrictedSite.id,reason:'Temporary Site B warehouse setup'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const siteBGrant=x.data;
    x=await call('/api/v1/supply/warehouses',{method:'POST',cookie:staffCookie,body:{code:'WH-RESTRICTED',name:'Restricted Warehouse',sectorCode,siteId:restrictedSite.id,countryCode:'EG',timezone:'Africa/Cairo'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const restrictedWarehouse=x.data;
    x=await call('/api/v1/supply/items',{method:'POST',cookie:staffCookie,body:{sku:'PUMP-E2E',name:'Industrial Pump',itemType:'equipment',sectorCode:'manufacturing_industrial',categoryCode:'pumps',unitCode:'unit',currency:'USD',listPrice:100,reorderPoint:2,published:true}});
    assert.equal(x.response.status,201);
    const item=x.data;

    x=await call('/api/v1/supply/suppliers',{method:'POST',cookie:staffCookie,body:{code:'SUP-E2E',name:'Supplier E2E',sectorCode:'manufacturing_industrial',countryCode:'DE'}});
    assert.equal(x.response.status,201);
    const supplier=x.data;
    x=await call('/api/v1/supply/supplier-offers',{method:'POST',cookie:staffCookie,body:{supplierId:supplier.id,itemId:item.id,unitPrice:65,currency:'USD',leadDays:10,minimumOrderQty:1}});
    assert.equal(x.response.status,201);

    x=await call('/api/v1/supply/purchase-orders',{method:'POST',cookie:staffCookie,body:{supplierId:supplier.id,currency:'USD',lines:[{itemId:item.id,quantity:2,unitCost:65}]}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const purchaseOrder=x.data;

    x=await call('/api/v1/supply/stock/adjust',{method:'POST',cookie:staffCookie,body:{itemId:item.id,warehouseId:central.id,quantityDelta:20,reason:'Opening balance'}});
    assert.equal(x.response.status,200);
    x=await call('/api/v1/supply/items',{method:'POST',cookie:staffCookie,body:{sku:'CYCLE-COUNT-LOT-HTTP',name:'Cycle Count Lot Item',itemType:'material',sectorCode,unitCode:'unit',currency:'USD',trackLot:true}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const cycleCountItem=x.data;
    x=await call('/api/v1/supply/stock/adjust',{method:'POST',cookie:staffCookie,body:{itemId:cycleCountItem.id,warehouseId:central.id,binId:centralBin.id,quantityDelta:4,lotCode:'LOT-HTTP-01',reason:'Cycle count tracked opening balance'}});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    x=await call('/api/v1/supply/cycle-counts',{method:'POST',cookie:staffCookie,body:{warehouseId:central.id,itemId:cycleCountItem.id,note:'HTTP tracked lot count'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const cycleCount=x.data;
    assert.equal(cycleCount.lines.length,1);
    assert.equal(cycleCount.lines[0].lot_code,'LOT-HTTP-01');
    const cycleCountLineKey='cycle-count-lot-add-http-0001';
    const cycleCountLinePath='/api/v1/supply/cycle-counts/'+encodeURIComponent(cycleCount.id)+'/lines';
    const cycleCountLineBody={binId:centralBin.id,lotCode:'LOT-HTTP-02'};
    x=await call(cycleCountLinePath,{method:'POST',cookie:staffCookie,headers:{'idempotency-key':cycleCountLineKey},body:cycleCountLineBody});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    assert.equal(x.response.headers.get('x-idempotency-replayed'),'false');
    assert.ok(x.data.lines.some(line=>line.lot_code==='LOT-HTTP-02'&&Number(line.expected_quantity)===0));
    x=await call(cycleCountLinePath,{method:'POST',cookie:staffCookie,headers:{'idempotency-key':cycleCountLineKey},body:cycleCountLineBody});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.equal(x.response.headers.get('x-idempotency-replayed'),'true');
    assert.equal(x.data.lines.filter(line=>line.lot_code==='LOT-HTTP-02').length,1,'retry must return the same tracked count line without duplication');
    x=await call('/api/v1/supply/stock/adjust',{method:'POST',cookie:staffCookie,body:{itemId:item.id,warehouseId:restrictedWarehouse.id,quantityDelta:100,reason:'Restricted site stock fixture'}});
    assert.equal(x.response.status,200);
    x=await call('/api/v1/admin/sectors/grants/'+encodeURIComponent(siteBGrant.id)+'/revoke',{method:'POST',cookie:staffCookie,body:{reason:'Temporary access removed'}});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    x=await call('/api/v1/supply/warehouses',{cookie:staffCookie});
    assert.equal(x.response.status,200);
    assert.ok(!x.data.some(w=>w.id===restrictedWarehouse.id),'revoked site warehouse must disappear from list results');
    x=await call('/api/v1/supply/bins?warehouseId='+encodeURIComponent(restrictedWarehouse.id),{cookie:staffCookie});
    assert.equal(x.response.status,403,JSON.stringify(x.data));
    x=await call('/api/v1/supply/stock',{cookie:staffCookie});
    assert.equal(x.response.status,200);
    assert.ok(!x.data.some(row=>row.warehouse_id===restrictedWarehouse.id),'revoked site stock must not appear in inventory results');
    x=await call('/api/v1/supply/stock/transfer',{method:'POST',cookie:staffCookie,body:{itemId:item.id,fromWarehouseId:central.id,toWarehouseId:restrictedWarehouse.id,quantity:1,reason:'Forged cross-site transfer attempt'}});
    assert.equal(x.response.status,403,JSON.stringify(x.data));
    x=await call('/api/v1/admin/sectors/decisions?limit=250',{cookie:staffCookie});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.ok(x.data.some(d=>d.decision==='deny'&&d.reasonCode==='SECTOR_GRANT_MISSING'&&d.resourceId===restrictedSite.id),
      'cross-site denial must remain auditable after the rejected stock transaction rolls back');
    x=await call('/api/v1/supply/stock/transfer',{method:'POST',cookie:staffCookie,body:{itemId:item.id,fromWarehouseId:central.id,toWarehouseId:regional.id,quantity:5,reason:'Regional replenishment'}});
    assert.equal(x.response.status,201);
    assert.equal(x.data.sourceBalance.on_hand,15);
    assert.equal(x.data.destinationBalance.on_hand,5);

    x=await call('/api/v1/marketplace/catalog',{cookie:staffCookie});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.equal(x.data.length,1,'staff Marketplace catalogue must exclude sectors without an active sector grant');
    assert.equal(x.data[0].id,item.id);
    assert.equal(x.data[0].available_quantity,20,'Marketplace stock must exclude a warehouse outside the caller site grant');
    x=await call('/api/v1/marketplace/catalog?sector=retail_distribution',{cookie:staffCookie});
    assert.equal(x.response.status,200);
    assert.equal(x.data.length,0,'a forged sector filter must not bypass sector grants');
    x=await call('/api/v1/marketplace/orders',{method:'POST',cookie:staffCookie,body:{customerId:customer.id,currency:'USD',lines:[{itemId:retailItem.id,quantity:1}],notes:'Staff cross-sector order must be denied'}});
    assert.equal(x.response.status,403,'Marketplace write path must enforce the same sector grant as catalogue reads');

    x=await call('/api/v1/portal/access',{method:'POST',cookie:staffCookie,body:{customerId:customer.id,ttlHours:24}});
    assert.equal(x.response.status,201);
    const invite=x.data;
    x=await call('/api/v1/portal/exchange',{method:'POST',body:{token:invite.token}});
    assert.equal(x.response.status,200);
    const portalCookie=cookieFrom(x.response.headers.get('set-cookie'));
    assert.match(portalCookie,/^__opscore_portal=/);
    assert.match(x.response.headers.get('set-cookie'),/HttpOnly/);

    x=await call('/api/v1/portal/store/catalog',{cookie:portalCookie});
    assert.equal(x.response.status,200);
    assert.equal(x.data.length,1,'Store catalogue must be limited to sectors explicitly mapped to customer-owned sites');
    assert.equal(x.data[0].id,item.id);
    assert.equal(x.data[0].available_quantity,20,'Store availability must exclude warehouses outside the customer site-sector mapping');
    assert.equal(Object.hasOwn(x.data[0],'best_supplier_price'),false);
    assert.equal(Object.hasOwn(x.data[0],'attributes_json'),false);
    x=await call('/api/v1/portal/store/catalog?sector=retail_distribution',{cookie:portalCookie});
    assert.equal(x.response.status,200);
    assert.equal(x.data.length,0,'Store query parameters cannot expand the customer sector scope');
    x=await call('/api/v1/portal/store/orders',{method:'POST',cookie:portalCookie,body:{currency:'USD',lines:[{itemId:retailItem.id,quantity:1}],notes:'Cross-sector order must be denied'}});
    assert.equal(x.response.status,403,'Store must not order an item outside the customer sector scope');

    x=await call('/api/v1/portal/store/orders',{method:'POST',cookie:portalCookie,body:{currency:'USD',lines:[{itemId:item.id,quantity:3}],notes:'Deliver to receiving desk'}});
    assert.equal(x.response.status,201);
    const order=x.data;
    assert.equal(order.total,300,'retail price is charged, supplier acquisition price is never exposed');

    x=await call('/api/v1/portal/orders/'+encodeURIComponent(order.id),{cookie:portalCookie});
    assert.equal(x.response.status,200);
    assert.equal(x.data.lines.length,1);
    assert.equal(Object.hasOwn(x.data.lines[0],'supplier_id'),false);
    assert.equal(x.data.events[0].to_status,'submitted');

    x=await call('/api/v1/marketplace/orders/'+encodeURIComponent(order.id)+'/transition',{method:'POST',cookie:staffCookie,body:{targetStatus:'accepted'}});
    assert.equal(x.response.status,200);
    x=await call('/api/v1/marketplace/orders/'+encodeURIComponent(order.id)+'/transition',{method:'POST',cookie:staffCookie,body:{targetStatus:'processing'}});
    assert.equal(x.response.status,200);
    x=await call('/api/v1/marketplace/orders/'+encodeURIComponent(order.id)+'/transition',{method:'POST',cookie:staffCookie,body:{targetStatus:'ready_to_ship'}});
    assert.equal(x.response.status,409,'shipping must not proceed before picking completes');
    x=await call('/api/v1/marketplace/orders/'+encodeURIComponent(order.id),{cookie:staffCookie});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    const activeReservations=x.data.reservations.filter(row=>row.status==='active');
    assert.ok(activeReservations.length>0,'accepted order must reserve stock before picking');
    const pickLines=activeReservations.map(row=>({reservationId:row.id,quantity:Number(row.quantity)}));
    assert.equal(pickLines.reduce((sum,line)=>sum+line.quantity,0),3,'picked quantity must reconcile to the customer order');
    x=await call('/api/v1/marketplace/orders/'+encodeURIComponent(order.id)+'/picks',{method:'POST',cookie:staffCookie,headers:{'idempotency-key':'marketplace-e2e-pick-0001'},body:{lines:pickLines}});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    x=await call('/api/v1/marketplace/orders/'+encodeURIComponent(order.id)+'/picking/complete',{method:'POST',cookie:staffCookie,body:{note:'e2e-pick'}});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    const packLines=x.data.lines.filter(line=>!['service','digital'].includes(line.item_type)).map(line=>({orderLineId:line.id,quantity:Number(line.quantity)}));
    assert.ok(packLines.length>0,'physical order must have packable lines');
    x=await call('/api/v1/marketplace/orders/'+encodeURIComponent(order.id)+'/packing/complete',{method:'POST',cookie:staffCookie,body:{note:'e2e-pack',packages:[{packageNumber:'E2E-PACK-001',weightKg:0.75,lines:packLines}]}});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    x=await call('/api/v1/marketplace/orders/'+encodeURIComponent(order.id)+'/transition',{method:'POST',cookie:staffCookie,body:{targetStatus:'ready_to_ship'}});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    x=await call('/api/v1/marketplace/orders/'+encodeURIComponent(order.id)+'/transition',{method:'POST',cookie:staffCookie,body:{targetStatus:'shipped',carrier:'DHL',trackingNumber:'DHL-E2E-001',trackingUrl:'https://tracking.example.test/DHL-E2E-001'}});
    assert.equal(x.response.status,200);
    assert.equal(x.data.shipment.shipment_status,'in_transit');
    x=await call('/api/v1/marketplace/orders/'+encodeURIComponent(order.id)+'/transition',{method:'POST',cookie:staffCookie,body:{targetStatus:'delivered'}});
    assert.equal(x.response.status,200);
    assert.equal(x.data.shipment.shipment_status,'delivered');

    x=await call('/api/v1/portal/orders/'+encodeURIComponent(order.id),{cookie:portalCookie});
    assert.equal(x.response.status,200);
    assert.equal(x.data.order.status,'delivered');
    assert.equal(x.data.shipment.tracking_number,'DHL-E2E-001');
    assert.ok(x.data.events.length>=7);

    // Customer Portal bearer tokens are not employee WMS sessions and must
    // never authenticate at the Warehouse boundary.
    const portalBearer=decodeURIComponent(portalCookie.slice(portalCookie.indexOf('=')+1));
    x=await call('/api/v1/supply/warehouses',{headers:{authorization:'Bearer '+portalBearer}});
    assert.equal(x.response.status,401,'a customer Portal bearer token must be rejected by WMS employee authentication');

    x=await call('/api/v1/api-keys',{method:'POST',cookie:staffCookie,body:{name:'WMS boundary read-only test key',scopes:['read']}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const storeApiKey=x.data;
    x=await call('/api/v1/supply/warehouses',{headers:{authorization:'Bearer '+storeApiKey.secret}});
    assert.equal(x.response.status,401,'a valid read-scoped Store API key must not authenticate as a WMS employee session');
    x=await call('/api/v1/operational-codes?code='+encodeURIComponent('SPARE-PUMP-SEAL-E2E'),{headers:{authorization:'Bearer '+storeApiKey.secret}});
    assert.equal(x.response.status,401,'a read-scoped Store API key must not access the employee operational scanner');

    x=await call('/api/v1/portal/catalog');
    assert.equal(x.response.status,401,'customer catalog is not anonymously accessible');
    x=await call('/api/v1/marketplace/orders');
    assert.equal(x.response.status,401,'back-office marketplace data is not anonymously accessible');

    // A customer with no explicitly sector-mapped site receives an empty Portal scope.
    x=await call('/api/v1/customers',{method:'POST',cookie:staffCookie,body:{name:'Unmapped Buyer',email:'unmapped-buyer@supply.test'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const unmappedCustomer=x.data;
    x=await call('/api/v1/portal/access',{method:'POST',cookie:staffCookie,body:{customerId:unmappedCustomer.id,ttlHours:24}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    x=await call('/api/v1/portal/exchange',{method:'POST',body:{token:x.data.token}});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    const unmappedPortalCookie=cookieFrom(x.response.headers.get('set-cookie'));
    x=await call('/api/v1/portal/catalog',{cookie:unmappedPortalCookie});
    assert.equal(x.response.status,200);
    assert.deepEqual(x.data,[],'customers without active sector-site assignments must have no Portal catalogue');
    x=await call('/api/v1/portal/orders',{method:'POST',cookie:unmappedPortalCookie,body:{currency:'USD',lines:[{itemId:item.id,quantity:1}]}});
    assert.equal(x.response.status,403,'customers without an explicit site-sector mapping cannot create commerce orders');
    // Adversarial multi-user site isolation: owner operates Site A while a
    // separately authenticated member is granted the same two tenant sectors
    // but only Site B. A sector grant must never widen that member to Site A.
    x=await call('/api/v1/invitations',{method:'POST',cookie:staffCookie,body:{email:'site-b-operator@supply.test',role:'member'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const memberInvite=x.data;
    x=await call('/api/v1/auth/invitations/accept',{method:'POST',body:{inviteToken:memberInvite.inviteToken,password:'Strong-pass-2026'}});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    x=await call('/api/v1/auth/login',{method:'POST',body:{email:'site-b-operator@supply.test',password:'Strong-pass-2026'}});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    const siteBOperatorCookie=cookieFrom(x.response.headers.get('set-cookie'));
    const siteBOperatorId=x.data.user?.id;
    assert.ok(siteBOperatorId,'second authenticated membership must expose its principal ID');

    // The tenant has two enabled sectors and two sites. Map its second sector
    // to Site B, then give the second member explicit sector + exact-site grants.
    x=await call('/api/v1/admin/sectors/sites',{method:'POST',cookie:staffCookie,body:{sectorCode:'retail_distribution',siteId:restrictedSite.id}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    let memberManufacturingSiteGrant;
    x=await call('/api/v1/admin/sectors/grants',{method:'POST',cookie:staffCookie,body:{userId:siteBOperatorId,sectorCode:'manufacturing_industrial',reason:'Manufacturing operator sector-level access'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    x=await call('/api/v1/admin/sectors/grants',{method:'POST',cookie:staffCookie,body:{userId:siteBOperatorId,sectorCode:'manufacturing_industrial',siteId:restrictedSite.id,reason:'Manufacturing operator exact Site B access'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    memberManufacturingSiteGrant=x.data;

    // A separate retail operator receives only the second sector at Site B.
    x=await call('/api/v1/invitations',{method:'POST',cookie:staffCookie,body:{email:'retail-site-b-operator@supply.test',role:'member'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const retailInvite=x.data;
    x=await call('/api/v1/auth/invitations/accept',{method:'POST',body:{inviteToken:retailInvite.inviteToken,password:'Strong-pass-2026'}});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    x=await call('/api/v1/auth/login',{method:'POST',body:{email:'retail-site-b-operator@supply.test',password:'Strong-pass-2026'}});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    const retailOperatorCookie=cookieFrom(x.response.headers.get('set-cookie'));
    const retailOperatorId=x.data.user?.id;
    assert.ok(retailOperatorId,'retail operator must have a distinct authenticated principal');
    x=await call('/api/v1/admin/sectors/grants',{method:'POST',cookie:staffCookie,body:{userId:retailOperatorId,sectorCode:'retail_distribution',reason:'Retail operator sector-level access'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    x=await call('/api/v1/admin/sectors/grants',{method:'POST',cookie:staffCookie,body:{userId:retailOperatorId,sectorCode:'retail_distribution',siteId:restrictedSite.id,reason:'Retail operator exact Site B access'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    x=await call('/api/v1/supply/warehouses',{method:'POST',cookie:retailOperatorCookie,body:{code:'WH-RETAIL-B',name:'Site B Retail Warehouse',sectorCode:'retail_distribution',siteId:restrictedSite.id,countryCode:'EG',timezone:'Africa/Cairo'}});
    assert.equal(x.response.status,201,JSON.stringify(x.data));
    const retailWarehouse=x.data;

    x=await call('/api/v1/supply/warehouses',{cookie:siteBOperatorCookie,headers:{
      'x-opscore-organization-id':'org_forged_tenant',
      'x-opscore-sector-code':'manufacturing_industrial',
      'x-opscore-site-id':site.id
    }});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.ok(x.data.length>0,'Site B member should see warehouses at the granted Site B');
    assert.ok(x.data.every(w=>w.site_id===restrictedSite.id),'forged tenant/sector/site headers must not widen warehouse scope to Site A');
    assert.ok(!x.data.some(w=>w.id===central.id||w.id===regional.id),'Site A warehouses must remain invisible to Site B member');

    x=await call('/api/v1/supply/items?sector=retail_distribution',{cookie:siteBOperatorCookie,headers:{'x-opscore-sector-code':'retail_distribution'}});
    assert.equal(x.response.status,403,'a manufacturing-only member cannot request the second sector through query or header values');
    x=await call('/api/v1/supply/bins?warehouseId='+encodeURIComponent(retailWarehouse.id),{cookie:siteBOperatorCookie});
    assert.equal(x.response.status,403,'a manufacturing-only member cannot read a retail warehouse at the same site');

    x=await call('/api/v1/supply/warehouses',{cookie:retailOperatorCookie});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.deepEqual(x.data.map(w=>w.id),[retailWarehouse.id],'retail-only member sees only the retail warehouse at Site B');
    x=await call('/api/v1/supply/bins?warehouseId='+encodeURIComponent(restrictedWarehouse.id),{cookie:retailOperatorCookie});
    assert.equal(x.response.status,403,'a retail-only member cannot read a manufacturing warehouse at the same site');

    x=await call('/api/v1/supply/bins?warehouseId='+encodeURIComponent(central.id),{cookie:siteBOperatorCookie});
    assert.equal(x.response.status,403,'a Site B member cannot read Site A warehouse bins by guessing its identifier');
    x=await call('/api/v1/supply/stock/adjust',{method:'POST',cookie:siteBOperatorCookie,body:{
      organizationId:site.organization_id,
      sectorCode:'retail_distribution',
      siteId:site.id,
      itemId:item.id,
      warehouseId:central.id,
      quantityDelta:1,
      reason:'forged Site A adjustment attempt'
    }});
    assert.equal(x.response.status,403,'forged body tenant/sector/site identifiers must not authorize a Site A stock mutation');

    x=await call('/api/v1/admin/sectors/grants/'+encodeURIComponent(memberManufacturingSiteGrant.id)+'/revoke',{method:'POST',cookie:staffCookie,body:{reason:'Remove Site B manufacturing access for immediate revocation test'}});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    x=await call('/api/v1/supply/bins?warehouseId='+encodeURIComponent(restrictedWarehouse.id),{cookie:siteBOperatorCookie});
    assert.equal(x.response.status,403,'revoked exact-site grant must deny the next request immediately');
    x=await call('/api/v1/operational-codes?code='+encodeURIComponent('SPARE-PUMP-SEAL-E2E'),{cookie:siteBOperatorCookie});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.equal(x.data.status,'matched','sector-level grant may expose canonical material identity');
    assert.equal(Number(x.data.part.total_quantity),0,'sector-level grant must never reveal stock from a site without an active exact-site grant');
    assert.deepEqual(x.data.part.stock_by_location,[]);
    x=await call('/api/v1/operational-codes?code='+encodeURIComponent('ASSET-PUMP-SCAN-E2E'),{cookie:siteBOperatorCookie});
    assert.equal(x.response.status,200);
    assert.equal(x.data.status,'not_found','assets at an ungranted site must not be discoverable');


    x=await call('/api/v1/admin/sectors/decisions?limit=500',{cookie:staffCookie});
    assert.equal(x.response.status,200,JSON.stringify(x.data));
    assert.ok(x.data.some(d=>d.actorUserId===siteBOperatorId&&d.decision==='deny'&&d.reasonCode==='SECTOR_GRANT_MISSING'&&d.resourceId===site.id),
      'Site A guessed-ID denial for the manufacturing member must be attributed and auditable');
    assert.ok(x.data.some(d=>d.actorUserId===siteBOperatorId&&d.decision==='deny'&&d.reasonCode==='SECTOR_GRANT_MISSING'&&d.resourceId===restrictedSite.id),
      'cross-sector denial for the manufacturing member must be auditable');
    assert.ok(x.data.some(d=>d.actorUserId===retailOperatorId&&d.decision==='deny'&&d.reasonCode==='SECTOR_GRANT_MISSING'&&d.resourceId===restrictedSite.id),
      'cross-sector denial for the retail member must be auditable');
    assert.ok(x.data.some(d=>d.actorUserId===ownerId&&d.resourceType==='principal'&&d.resourceId===storeApiKey.id&&d.decision==='deny'&&d.reasonCode==='SECTOR_AUTHZ_SESSION_PRINCIPAL_REQUIRED'),
      'a valid read-only Store API key denial at WMS must be auditable');

    // Capture Tenant A's stock after its own order lifecycle has completed.
    // Fulfilment above legitimately consumes the reserved quantity; compare
    // cross-tenant probes to this live baseline, not a stale pre-fulfilment value.
    const inventoryProbeDb = new DatabaseSync(db);
    let tenantAOnHandBeforeCrossTenantProbes;
    try {
      tenantAOnHandBeforeCrossTenantProbes = Number(inventoryProbeDb.prepare(
        'SELECT on_hand FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=?'
      ).get(site.organization_id,item.id,central.id)?.on_hand);
    } finally {
      inventoryProbeDb.close();
    }
    assert.ok(Number.isFinite(tenantAOnHandBeforeCrossTenantProbes));

    // A second persisted tenant exercises the HTTP boundary with a real
    // principal, sector/site grant, and warehouse owned by another organization.
    const tenantDb=new DatabaseSync(db);
    try {
      tenantDb.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
      const tenantStore=new Store(tenantDb,{storageProvider:'local',databaseEngine:'sqlite',sessionTtlHours:2});
      const tenantNow=new Date().toISOString();
      const tenantOrganizationId='org_http_isolation_b';
      const tenantUserId='user_http_isolation_b';
      const tenantSiteId='site_http_isolation_b';
      tenantDb.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)')
        .run(tenantOrganizationId,'HTTP Isolation Tenant B',tenantNow);
      tenantDb.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)')
        .run(tenantUserId,'owner@tenant-b.supply.test','not-a-login-hash','active',tenantNow);
      tenantDb.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)')
        .run(tenantUserId,tenantOrganizationId,'owner',tenantNow);
      tenantDb.prepare("INSERT INTO organization_governance (organization_id,status,reason,changed_by,changed_at,version) VALUES (?,'active','isolated HTTP tenant fixture',?,?,1)")
        .run(tenantOrganizationId,tenantUserId,tenantNow);
      tenantDb.prepare('INSERT INTO sites (id,organization_id,name,address,created_at,updated_at) VALUES (?,?,?,?,?,?)')
        .run(tenantSiteId,tenantOrganizationId,'Tenant B Receiving Site','Isolated test site',tenantNow,tenantNow);
      const tenantContext={organizationId:tenantOrganizationId,userId:tenantUserId,role:'owner',sessionId:'session_http_isolation_b',source:'test'};
      tenantStore.assignOrganizationSector(tenantContext,{sectorCode:'manufacturing_industrial'});
      tenantStore.assignOrganizationSectorSite(tenantContext,{sectorCode:'manufacturing_industrial',siteId:tenantSiteId});
      tenantStore.grantMembershipSectorSite(tenantContext,{userId:tenantUserId,sectorCode:'manufacturing_industrial',reason:'Tenant B manufacturing sector access'});
      tenantStore.grantMembershipSectorSite(tenantContext,{userId:tenantUserId,sectorCode:'manufacturing_industrial',siteId:tenantSiteId,reason:'Tenant B isolated WMS site'});
      const tenantSupply=new EnterpriseSupplyChain(tenantStore);
      const tenantWarehouse=tenantSupply.createWarehouse(tenantContext,{
        code:'WH-TENANT-B',name:'Tenant B Warehouse',sectorCode:'manufacturing_industrial',siteId:tenantSiteId,countryCode:'EG',timezone:'Africa/Cairo'
      });
      const tenantSession=tenantStore._createSessionForUser({id:tenantUserId,email:'owner@tenant-b.supply.test'},tenantOrganizationId,{source:'http_test'});
      assert.equal(tenantSession.organizationId,tenantOrganizationId);
      assert.equal(tenantWarehouse.organization_id,tenantOrganizationId);
      const tenantItem=tenantSupply.createItem(tenantContext,{sku:'TENANT-B-ITEM',name:'Tenant B Item',sectorCode:'manufacturing_industrial'});
      const tenantBin=tenantSupply.createBin(tenantContext,{warehouseId:tenantWarehouse.id,code:'B-OWN-BIN',zone:'B'});
      assert.equal(tenantItem.organization_id,tenantOrganizationId);
      assert.equal(tenantBin.organization_id,tenantOrganizationId);
      x=await call(cycleCountLinePath,{method:'POST',headers:{
        authorization:'Bearer '+tenantSession.token,
        'x-opscore-organization-id':site.organization_id,
        'x-opscore-sector-code':'manufacturing_industrial',
        'x-opscore-site-id':site.id
      },body:{binId:tenantBin.id,lotCode:'TENANT-B-LOT'}});
      assert.equal(x.response.status,404,'Tenant B cannot add a tracked lot line to Tenant A cycle count even with forged Tenant A headers');
      x=await call('/api/v1/supply/warehouses',{headers:{
        authorization:'Bearer '+tenantSession.token,
        'x-opscore-organization-id':site.organization_id,
        'x-opscore-sector-code':'manufacturing_industrial',
        'x-opscore-site-id':site.id
      }});
      assert.equal(x.response.status,200,JSON.stringify(x.data));
      assert.deepEqual(x.data.map(w=>w.id),[tenantWarehouse.id],'Tenant B principal must see only its own warehouse despite forged Tenant A headers');
      x=await call('/api/v1/operational-codes?code='+encodeURIComponent(legacyPartId),{headers:{authorization:'Bearer '+tenantSession.token}});
      assert.equal(x.response.status,200);
      assert.equal(x.data.status,'not_found','an exact legacy mapping in Tenant A must not resolve for Tenant B');
      x=await call('/api/v1/operational-codes?code='+encodeURIComponent('ASSET-PUMP-SCAN-E2E'),{headers:{authorization:'Bearer '+tenantSession.token}});
      assert.equal(x.response.status,200);
      assert.equal(x.data.status,'not_found','an asset barcode from Tenant A must not resolve for Tenant B');

      x=await call('/api/v1/supply/purchase-orders/'+encodeURIComponent(purchaseOrder.id),{headers:{
        authorization:'Bearer '+tenantSession.token,
        'x-opscore-organization-id':site.organization_id
      }});
      assert.equal(x.response.status,404,'Tenant B cannot read a Tenant A purchase order by guessed identifier');

      x=await call('/api/v1/supply/supplier-offers',{method:'POST',headers:{
        authorization:'Bearer '+tenantSession.token,
        'x-opscore-organization-id':site.organization_id
      },body:{supplierId:supplier.id,itemId:item.id,unitPrice:1,currency:'USD',leadDays:1,minimumOrderQty:1}});
      assert.equal(x.response.status,404,'Tenant B cannot attach an offer to a Tenant A supplier');

      x=await call('/api/v1/supply/bins?warehouseId='+encodeURIComponent(central.id),{headers:{
        authorization:'Bearer '+tenantSession.token,
        'x-opscore-organization-id':site.organization_id,
        'x-opscore-site-id':site.id
      }});
      assert.equal(x.response.status,404,'Tenant B must not distinguish or read a guessed Tenant A warehouse identifier');

      x=await call('/api/v1/supply/stock/adjust',{method:'POST',headers:{
        authorization:'Bearer '+tenantSession.token,
        'x-opscore-organization-id':site.organization_id,
        'x-opscore-sector-code':'manufacturing_industrial',
        'x-opscore-site-id':site.id
      },body:{
        organizationId:site.organization_id,
        sectorCode:'manufacturing_industrial',
        siteId:site.id,
        itemId:item.id,
        warehouseId:tenantWarehouse.id,
        quantityDelta:500,
        reason:'Cross-tenant HTTP mutation attempt against Tenant B warehouse'
      }});
      assert.equal(x.response.status,404,'Tenant B cannot mutate inventory using a Tenant A item ID even when its own warehouse is authorized');

      x=await call('/api/v1/supply/stock/adjust',{method:'POST',headers:{
        authorization:'Bearer '+tenantSession.token
      },body:{
        itemId:tenantItem.id,
        warehouseId:tenantWarehouse.id,
        binId:centralBin.id,
        quantityDelta:1,
        reason:'Cross-tenant bin identifier attempt'
      }});
      assert.equal(x.response.status,404,'Tenant B cannot use a Tenant A bin identifier with its own tenant warehouse and item');

      x=await call('/api/v1/supply/stock',{cookie:staffCookie});
      assert.equal(x.response.status,200);
      assert.equal(Number(x.data.find(row=>row.item_id===item.id&&row.warehouse_id===central.id)?.on_hand),
        tenantAOnHandBeforeCrossTenantProbes,
        'Tenant A inventory balance must remain unchanged after Tenant B mutation attempt');
      x=await call('/api/v1/admin/sectors/decisions?limit=500',{headers:{authorization:'Bearer '+tenantSession.token}});
      assert.equal(x.response.status,200,JSON.stringify(x.data));
      assert.ok(x.data.some(d=>d.actorUserId===tenantUserId&&d.resourceType==='warehouse'&&d.resourceId===central.id&&d.decision==='deny'&&d.reasonCode==='RESOURCE_NOT_FOUND_OR_TENANT_MISMATCH'),
        'cross-tenant warehouse identifier denial must be auditable without disclosing the owning tenant');
      assert.ok(x.data.some(d=>d.actorUserId===tenantUserId&&d.resourceType==='item'&&d.resourceId===item.id&&d.decision==='deny'&&d.reasonCode==='RESOURCE_NOT_FOUND_OR_TENANT_MISMATCH'),
        'cross-tenant item identifier denial must be auditable without disclosing the owning tenant');
      assert.ok(x.data.some(d=>d.actorUserId===tenantUserId&&d.resourceType==='purchase_order'&&d.resourceId===purchaseOrder.id&&d.decision==='deny'&&d.reasonCode==='RESOURCE_NOT_FOUND_OR_TENANT_MISMATCH'),
        'cross-tenant purchase order identifier denial must be auditable without disclosing the owning tenant');
      assert.ok(x.data.some(d=>d.actorUserId===tenantUserId&&d.resourceType==='supplier'&&d.resourceId===supplier.id&&d.decision==='deny'&&d.reasonCode==='RESOURCE_NOT_FOUND_OR_TENANT_MISMATCH'),
        'cross-tenant supplier identifier denial must be auditable without disclosing the owning tenant');
      assert.ok(x.data.some(d=>d.actorUserId===tenantUserId&&d.resourceType==='bin'&&d.resourceId===centralBin.id&&d.decision==='deny'&&d.reasonCode==='RESOURCE_NOT_FOUND_OR_TENANT_MISMATCH'),
        'cross-tenant bin identifier denial must be auditable without disclosing the owning tenant');
    } finally {
      tenantDb.close();
    }

  } finally {
    child.kill('SIGTERM');
    await new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve);});
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
