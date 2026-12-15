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
