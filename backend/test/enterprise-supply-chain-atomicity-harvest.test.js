'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { Store } = require('../src/store');
const { EnterpriseSupplyChain } = require('../src/enterprise-supply-chain');

function fixture() {
  const db = openDb(':memory:');
  const now = new Date().toISOString();
  db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)').run('org-a','Sector Group',now);
  db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-a','owner@example.test','not-a-login-hash','active',now);
  db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('user-a','org-a','owner',now);
  db.prepare('INSERT INTO customers (id,organization_id,name,email,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').run('customer-a','org-a','Buyer A','buyer@example.test','active',now,now);
  db.prepare('INSERT INTO sites (id,organization_id,name,created_at,updated_at) VALUES (?,?,?,?,?)').run('site-a','org-a','Test Site',now,now);
  const store = new Store(db,{storageProvider:'local'});
  const admin={organizationId:'org-a',userId:'user-a',role:'admin',sessionId:'session-a',source:'test'};
  const ctx={organizationId:'org-a',userId:'user-a',role:'owner',sessionId:'session-a',source:'api'};
  store.assignOrganizationSector(admin,{sectorCode:'manufacturing_industrial'});
  store.assignOrganizationSectorSite(admin,{sectorCode:'manufacturing_industrial',siteId:'site-a'});
  store.grantMembershipSectorSite(admin,{userId:'user-a',sectorCode:'manufacturing_industrial',siteId:null,reason:'Test sector grant'});
  store.grantMembershipSectorSite(admin,{userId:'user-a',sectorCode:'manufacturing_industrial',siteId:'site-a',reason:'Test site grant'});
  const supply = new EnterpriseSupplyChain(store);
  const createItem=supply.createItem.bind(supply);
  supply.createItem=(actor,data)=>createItem(actor,{...data,sectorCode:data.sectorCode||'manufacturing_industrial'});
  const createSupplier=supply.createSupplier.bind(supply);
  supply.createSupplier=(actor,data)=>createSupplier(actor,{...data,sectorCode:data.sectorCode||'manufacturing_industrial'});
  return {db,store,supply,ctx};
}

test('purchase order creation rolls back the header and prior lines when a later line insert fails', () => {
  const f = fixture();
  try {
    const supplier = f.supply.createSupplier(f.ctx, { code: 'SUP-ATOMIC', name: 'Atomic Supplier' });
    const first = f.supply.createItem(f.ctx, { sku: 'ATOMIC-1', name: 'First Item', itemType: 'material' });
    const second = f.supply.createItem(f.ctx, { sku: 'ATOMIC-2', name: 'Second Item', itemType: 'material' });
    f.db.exec("CREATE TRIGGER fail_second_purchase_order_line BEFORE INSERT ON sc_purchase_order_lines WHEN NEW.item_id='" + second.id + "' BEGIN SELECT RAISE(ABORT, 'INJECTED_LINE_FAILURE'); END");
    assert.throws(() => f.supply.createPurchaseOrder(f.ctx, {
      supplierId: supplier.id,
      currency: 'USD',
      poNumber: 'PO-ATOMIC-ROLLBACK',
      lines: [
        { itemId: first.id, quantity: 2, unitCost: 10 },
        { itemId: second.id, quantity: 3, unitCost: 20 }
      ]
    }), /INJECTED_LINE_FAILURE/);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_purchase_orders WHERE organization_id=? AND po_number=?").get('org-a', 'PO-ATOMIC-ROLLBACK').n, 0);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_purchase_order_lines WHERE organization_id=?").get('org-a').n, 0);
  } finally {
    f.db.close();
  }
});


test('a failed purchase order can be retried cleanly after the injected fault is removed', () => {
  const f = fixture();
  try {
    const supplier = f.supply.createSupplier(f.ctx, { code: 'SUP-RETRY', name: 'Retry Supplier' });
    const first = f.supply.createItem(f.ctx, { sku: 'RETRY-1', name: 'First Retry Item', itemType: 'material' });
    const second = f.supply.createItem(f.ctx, { sku: 'RETRY-2', name: 'Second Retry Item', itemType: 'material' });
    f.db.exec("CREATE TRIGGER fail_retry_line BEFORE INSERT ON sc_purchase_order_lines WHEN NEW.item_id='" + second.id + "' BEGIN SELECT RAISE(ABORT, 'INJECTED_RETRY_FAILURE'); END");
    const input = {
      supplierId: supplier.id,
      currency: 'USD',
      poNumber: 'PO-ATOMIC-RETRY',
      lines: [
        { itemId: first.id, quantity: 2, unitCost: 10 },
        { itemId: second.id, quantity: 3, unitCost: 20 }
      ]
    };
    assert.throws(() => f.supply.createPurchaseOrder(f.ctx, input), /INJECTED_RETRY_FAILURE/);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_purchase_orders WHERE organization_id=? AND po_number=?").get('org-a', input.poNumber).n, 0);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_purchase_order_lines WHERE organization_id=?").get('org-a').n, 0);
    f.db.exec('DROP TRIGGER fail_retry_line');
    f.supply.createPurchaseOrder(f.ctx, input);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_purchase_orders WHERE organization_id=? AND po_number=?").get('org-a', input.poNumber).n, 1);
    assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_purchase_order_lines WHERE organization_id=?").get('org-a').n, 2);
  } finally {
    f.db.close();
  }
});

test('purchase order creation rejects cross-tenant suppliers and items before writing a header', () => {
  const f = fixture();
  try {
    const now = new Date().toISOString();
    f.db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)').run('org-b','Other Group',now);
    f.db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-b','owner-b@example.test','not-a-login-hash','active',now);
    f.db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('user-b','org-b','owner',now);
    f.db.prepare('INSERT INTO sites (id,organization_id,name,created_at,updated_at) VALUES (?,?,?,?,?)').run('site-b','org-b','Tenant B Site',now,now);
    const adminB={organizationId:'org-b',userId:'user-b',role:'admin',sessionId:'session-b',source:'test'};
    const ctxB = { organizationId: 'org-b', userId: 'user-b', role: 'owner', sessionId:'session-b', source: 'api' };
    f.store.assignOrganizationSector(adminB,{sectorCode:'manufacturing_industrial'});
    f.store.grantMembershipSectorSite(adminB,{userId:'user-b',sectorCode:'manufacturing_industrial',siteId:null,reason:'Tenant B sector grant'});
    const supplierA = f.supply.createSupplier(f.ctx, { code: 'SUP-A', name: 'Tenant A Supplier' });
    const supplierB = f.supply.createSupplier(ctxB, { code: 'SUP-B', name: 'Tenant B Supplier' });
    const itemA = f.supply.createItem(f.ctx, { sku: 'TENANT-A', name: 'Tenant A Item', itemType: 'material' });
    const itemB = f.supply.createItem(ctxB, { sku: 'TENANT-B', name: 'Tenant B Item', itemType: 'material' });

    assert.throws(() => f.supply.createPurchaseOrder(f.ctx, {
      supplierId: supplierB.id, poNumber: 'PO-CROSS-SUPPLIER',
      lines: [{ itemId: itemA.id, quantity: 1, unitCost: 1 }]
    }), /SUPPLIER_NOT_FOUND/);
    assert.throws(() => f.supply.createPurchaseOrder(f.ctx, {
      supplierId: supplierA.id, poNumber: 'PO-CROSS-ITEM',
      lines: [{ itemId: itemB.id, quantity: 1, unitCost: 1 }]
    }), /ITEM_NOT_FOUND/);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM sc_purchase_orders WHERE organization_id=?').get('org-a').n, 0);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM sc_purchase_order_lines WHERE organization_id=?').get('org-a').n, 0);
  } finally {
    f.db.close();
  }
});


test('concurrent connections serialize purchase-order writes and leave no partial failed order', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { spawn } = require('node:child_process');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-po-concurrency-'));
  const dbPath = path.join(root, 'supply.sqlite');
  let db;
  try {
    db = openDb(dbPath);
    const now = new Date().toISOString();
    db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)').run('org-a','Sector Group',now);
    db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-a','owner-concurrent@example.test','not-a-login-hash','active',now);
    db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('user-a','org-a','owner',now);
    db.prepare('INSERT INTO sites (id,organization_id,name,created_at,updated_at) VALUES (?,?,?,?,?)').run('site-a','org-a','Test Site',now,now);
    const store = new Store(db,{storageProvider:'local'});
    const admin={organizationId:'org-a',userId:'user-a',role:'admin',sessionId:'session-a',source:'test'};
    const ctx={organizationId:'org-a',userId:'user-a',role:'owner',sessionId:'session-a',source:'api'};
    store.assignOrganizationSector(admin,{sectorCode:'manufacturing_industrial'});
    store.assignOrganizationSectorSite(admin,{sectorCode:'manufacturing_industrial',siteId:'site-a'});
    store.grantMembershipSectorSite(admin,{userId:'user-a',sectorCode:'manufacturing_industrial',siteId:null,reason:'Test sector grant'});
    store.grantMembershipSectorSite(admin,{userId:'user-a',sectorCode:'manufacturing_industrial',siteId:'site-a',reason:'Test site grant'});
    const supply = new EnterpriseSupplyChain(store);
    const createItem=supply.createItem.bind(supply);
    supply.createItem=(actor,data)=>createItem(actor,{...data,sectorCode:data.sectorCode||'manufacturing_industrial'});
    const createSupplier=supply.createSupplier.bind(supply);
    supply.createSupplier=(actor,data)=>createSupplier(actor,{...data,sectorCode:data.sectorCode||'manufacturing_industrial'});
    const supplier = supply.createSupplier(ctx,{code:'SUP-CONCURRENT',name:'Concurrent Supplier'});
    const first = supply.createItem(ctx,{sku:'CONCURRENT-1',name:'Concurrent First',itemType:'material'});
    const failing = supply.createItem(ctx,{sku:'CONCURRENT-2',name:'Concurrent Failing',itemType:'material'});
    db.exec("CREATE TRIGGER fail_concurrent_second_line BEFORE INSERT ON sc_purchase_order_lines WHEN NEW.item_id='" + failing.id + "' BEGIN SELECT RAISE(ABORT, 'INJECTED_CONCURRENT_FAILURE'); END");
    db.close();
    db = null;

    const worker = `
      const { DatabaseSync } = require('node:sqlite');
      const { Store } = require('./src/store');
      const { EnterpriseSupplyChain } = require('./src/enterprise-supply-chain');
      const db = new DatabaseSync(process.env.DB_PATH);
      db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 10000;');
      const supply = new EnterpriseSupplyChain(new Store(db,{storageProvider:'local'}));
      try {
        supply.createPurchaseOrder({organizationId:'org-a',userId:'user-a',role:'owner',sessionId:'session-a',source:'api'}, JSON.parse(process.env.ORDER));
        process.stdout.write('SUCCESS');
      } catch (error) {
        process.stdout.write(String(error.message || error));
        process.exitCode = 1;
      } finally { db.close(); }
    `;
    const launch = (order) => new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['-e', worker], {
        cwd: path.resolve(__dirname, '..'),
        env: {...process.env, DB_PATH:dbPath, ORDER:JSON.stringify(order)},
        stdio:['ignore','pipe','pipe']
      });
      let stdout='',stderr='';
      child.stdout.on('data',chunk=>{stdout+=chunk;});
      child.stderr.on('data',chunk=>{stderr+=chunk;});
      child.on('error',reject);
      child.on('close',code=>resolve({code,stdout,stderr}));
    });
    const ctxSupplier = supplier.id;
    const results = await Promise.all([
      launch({supplierId:ctxSupplier,poNumber:'PO-CONCURRENT-FAIL',lines:[
        {itemId:first.id,quantity:1,unitCost:5},
        {itemId:failing.id,quantity:1,unitCost:7}
      ]}),
      launch({supplierId:ctxSupplier,poNumber:'PO-CONCURRENT-OK',lines:[
        {itemId:first.id,quantity:2,unitCost:5}
      ]})
    ]);
    assert.equal(results.filter(result=>result.code===0).length,1,JSON.stringify(results));
    assert.ok(results.some(result=>result.stdout.includes('INJECTED_CONCURRENT_FAILURE')),JSON.stringify(results));

    db = openDb(dbPath);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sc_purchase_orders WHERE organization_id='org-a' AND po_number='PO-CONCURRENT-FAIL'").get().n,0);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sc_purchase_order_lines WHERE organization_id='org-a'").get().n,1);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sc_purchase_orders WHERE organization_id='org-a' AND po_number='PO-CONCURRENT-OK'").get().n,1);
  } finally {
    if (db) db.close();
    fs.rmSync(root,{recursive:true,force:true});
  }
});
