'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const { openDb }=require('../src/db');
const { Store }=require('../src/store');
const { EnterpriseSupplyChain }=require('../src/enterprise-supply-chain');

const SCHEMA=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../contracts/events/v1/commerce-order-submitted.v1.schema.json'),'utf8'));

function fixture(){
  const db=openDb(':memory:');
  const now=new Date().toISOString();
  db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)').run('org-a','Sector Group',now);
  db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-a','owner@example.test','not-a-login-hash','active',now);
  db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('user-a','org-a','owner',now);
  db.prepare('INSERT INTO customers (id,organization_id,name,email,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').run('customer-a','org-a','Buyer A','buyer@example.test','active',now,now);
  db.prepare('INSERT INTO sites (id,organization_id,name,customer_id,created_at,updated_at) VALUES (?,?,?,?,?,?)').run('site-a','org-a','Test Site','customer-a',now,now);
  const store=new Store(db,{storageProvider:'local'});
  const admin={organizationId:'org-a',userId:'user-a',role:'admin',sessionId:'session-a',source:'test'};
  const ctx={organizationId:'org-a',userId:'user-a',role:'owner',sessionId:'session-a',source:'api'};
  store.assignOrganizationSector(admin,{sectorCode:'manufacturing_industrial'});
  store.assignOrganizationSectorSite(admin,{sectorCode:'manufacturing_industrial',siteId:'site-a'});
  store.grantMembershipSectorSite(admin,{userId:'user-a',sectorCode:'manufacturing_industrial',siteId:null,reason:'Test sector grant'});
  store.grantMembershipSectorSite(admin,{userId:'user-a',sectorCode:'manufacturing_industrial',siteId:'site-a',reason:'Test sector grant'});
  const supply=new EnterpriseSupplyChain(store);
  const cw=supply.createWarehouse.bind(supply);
  supply.createWarehouse=(a,d)=>cw(a,{...d,sectorCode:d.sectorCode||'manufacturing_industrial',siteId:d.siteId||'site-a'});
  const ci=supply.createItem.bind(supply);
  supply.createItem=(a,d)=>ci(a,{...d,sectorCode:d.sectorCode||'manufacturing_industrial'});
  return {db,store,supply,ctx,admin,now};
}

test('submitting a marketplace order emits a contract-shaped commerce.order.submitted.v1 into integration_outbox',()=>{
  const f=fixture();
  const item=f.supply.createItem(f.ctx,{sku:'PUMP-001',name:'Industrial Pump',itemType:'equipment',sectorCode:'manufacturing_industrial',categoryCode:'pumps',currency:'USD',listPrice:100,published:true,unit:'EA'});
  const order=f.supply.createOrder(f.ctx,{customerId:'customer-a',currency:'USD',lines:[{itemId:item.id,quantity:2}]});
  const rows=f.db.prepare("SELECT * FROM integration_outbox WHERE organization_id='org-a' AND event_type='commerce.order.submitted.v1'").all();
  assert.equal(rows.length,1,'exactly one submitted event per order');
  const env=JSON.parse(rows[0].payload_json);
  // envelope: exact key set required by the contract, nothing more (additionalProperties:false)
  assert.deepEqual(Object.keys(env).sort(), SCHEMA.required.slice().sort());
  assert.equal(env.eventType,SCHEMA.properties.eventType.const);
  assert.equal(env.producer,SCHEMA.properties.producer.const);
  assert.equal(env.schemaVersion,SCHEMA.properties.schemaVersion.const);
  assert.equal(env.tenantId,'org-a');
  assert.equal(env.aggregateId,order.id);
  // data: all required fields present, no forbidden/extra keys
  const dp=SCHEMA.properties.data.properties; const req=SCHEMA.properties.data.required;
  assert.deepEqual(Object.keys(env.data).sort(), req.slice().sort());
  for(const k of req) assert.ok(Object.hasOwn(dp,k), 'contract must define '+k);
  assert.equal(env.data.orderId,order.id);
  assert.equal(env.data.currency,'USD');
  // outbox row bookkeeping
  assert.equal(rows[0].status,'queued'); assert.equal(Number(rows[0].attempts),0);
  assert.equal(rows[0].aggregate_type,'customer_order'); assert.equal(rows[0].aggregate_id,order.id);
  // business row still written exactly once
  assert.equal(Number(f.db.prepare('SELECT COUNT(*) n FROM sc_customer_orders').get().n),1);
});

test('order and its outbox event roll back together — a failing outbox write cannot leave a committed order',()=>{
  const f=fixture();
  const item=f.supply.createItem(f.ctx,{sku:'PUMP-002',name:'Pump B',itemType:'equipment',sectorCode:'manufacturing_industrial',categoryCode:'pumps',currency:'USD',listPrice:50,published:true,unit:'EA'});
  // failure injection on the real write path: the outbox insert aborts inside the order transaction
  f.db.exec("CREATE TRIGGER fail_outbox BEFORE INSERT ON integration_outbox BEGIN SELECT RAISE(ABORT,'OUTBOX_FAIL'); END;");
  assert.throws(()=>f.supply.createOrder(f.ctx,{customerId:'customer-a',currency:'USD',lines:[{itemId:item.id,quantity:1}]}),/OUTBOX_FAIL/);
  assert.equal(Number(f.db.prepare('SELECT COUNT(*) n FROM integration_outbox').get().n),0,'no outbox row');
  assert.equal(Number(f.db.prepare('SELECT COUNT(*) n FROM sc_customer_orders').get().n),0,'order must not survive a failed event write');
  assert.equal(Number(f.db.prepare('SELECT COUNT(*) n FROM sc_customer_order_lines').get().n),0,'order lines must not survive either');
  assert.equal(Number(f.db.prepare('SELECT COUNT(*) n FROM sc_customer_order_events').get().n),0,'order history must not survive either');
  f.db.exec('DROP TRIGGER fail_outbox');
  // same call succeeds once the outbox is writable again — the failure was the only difference
  const ok=f.supply.createOrder(f.ctx,{customerId:'customer-a',currency:'USD',lines:[{itemId:item.id,quantity:1}]});
  assert.ok(ok.id);
  assert.equal(Number(f.db.prepare('SELECT COUNT(*) n FROM integration_outbox').get().n),1);
});
