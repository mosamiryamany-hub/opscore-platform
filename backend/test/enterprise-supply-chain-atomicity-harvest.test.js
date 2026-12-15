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
  const store = new Store(db,{storageProvider:'local'});
  const supply = new EnterpriseSupplyChain(store);
  return {db,store,supply,ctx:{organizationId:'org-a',userId:'user-a',role:'owner',source:'api'}};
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
    const ctxB = { organizationId: 'org-b', userId: 'user-b', role: 'owner', source: 'api' };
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
