'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openPgDatabaseSync, runWithRequest } = require('../src/pg-database-sync');
const { EnterpriseSupplyChain } = require('../src/enterprise-supply-chain');

function requiredUrl() {
  const raw = String(process.env.OPSC_PG_TEST_URL || '').trim();
  if (!raw) throw new Error('OPSC_PG_TEST_URL_REQUIRED');
  const url = new URL(raw);
  if (!/^postgres(?:ql)?:$/.test(url.protocol)) throw new Error('OPSC_PG_TEST_URL_INVALID');
  const database = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  if (!/test|testing|ci|disposable|scratch|acceptance/i.test(database)) {
    throw new Error('DATABASE_NAME_NOT_MARKED_AS_DISPOSABLE');
  }
  return raw;
}

test('PostgreSQL adapter rolls back a purchase-order header and prior lines after an injected line failure', {
  skip: !process.env.OPSC_PG_TEST_URL ? 'OPSC_PG_TEST_URL is supplied only by the disposable PostgreSQL acceptance workflow' : false
}, (t) => {
  const db = openPgDatabaseSync(requiredUrl(), { max: 1 });
  t.after(() => db.close());

  runWithRequest(() => {
    db.exec('CREATE TEMP TABLE sc_suppliers (id text PRIMARY KEY, organization_id text NOT NULL, status text NOT NULL, sector_code text NOT NULL) ON COMMIT PRESERVE ROWS');
    db.exec('CREATE TEMP TABLE sc_items (id text PRIMARY KEY, organization_id text NOT NULL, active integer NOT NULL, sector_code text NOT NULL, sector_binding_status text NOT NULL) ON COMMIT PRESERVE ROWS');
    db.exec('CREATE TEMP TABLE sc_purchase_orders (id text PRIMARY KEY, organization_id text NOT NULL, po_number text NOT NULL, supplier_id text NOT NULL, status text NOT NULL, currency text NOT NULL, expected_delivery_at text, notes text, subtotal numeric NOT NULL, created_by text, approved_by text, created_at text, updated_at text, sector_code text NOT NULL, UNIQUE(organization_id,po_number)) ON COMMIT PRESERVE ROWS');
    db.exec('CREATE TEMP TABLE sc_purchase_order_lines (id text PRIMARY KEY, organization_id text NOT NULL, purchase_order_id text NOT NULL, item_id text NOT NULL, quantity_ordered numeric NOT NULL, quantity_received numeric NOT NULL, unit_cost numeric NOT NULL, currency text NOT NULL, created_at text NOT NULL) ON COMMIT PRESERVE ROWS');

    db.prepare('INSERT INTO sc_suppliers (id,organization_id,status,sector_code) VALUES (?,?,?,?)').run('supplier-a','org-a','active','manufacturing_industrial');
    db.prepare('INSERT INTO sc_suppliers (id,organization_id,status,sector_code) VALUES (?,?,?,?)').run('supplier-b','org-b','active','manufacturing_industrial');
    db.prepare('INSERT INTO sc_items (id,organization_id,active,sector_code,sector_binding_status) VALUES (?,?,?,?,?)').run('item-first','org-a',1,'manufacturing_industrial','assigned');
    db.prepare('INSERT INTO sc_items (id,organization_id,active,sector_code,sector_binding_status) VALUES (?,?,?,?,?)').run('item-fail','org-a',1,'manufacturing_industrial','assigned');
    db.prepare('INSERT INTO sc_items (id,organization_id,active,sector_code,sector_binding_status) VALUES (?,?,?,?,?)').run('item-b','org-b',1,'manufacturing_industrial','assigned');

    // The service now enforces persisted sector grants before every supplier/item
    // read. Keep the atomicity test focused on transaction behavior while using
    // a minimal explicit grant adapter for its isolated temporary tables.
    const store = {
      db,
      _txDepth: 0,
      authorizeSectorSite(context, { sectorCode, siteId }) {
        assert.equal(context.organizationId, 'org-a');
        assert.equal(context.userId, 'user-a');
        assert.equal(sectorCode, 'manufacturing_industrial');
        assert.equal(siteId, null);
        return { allowed: true };
      }
    };
    const supply = new EnterpriseSupplyChain(store);
    const ctx = { organizationId: 'org-a', userId: 'user-a', role: 'owner' };
    const input = {
      supplierId: 'supplier-a',
      poNumber: 'PO-PG-ATOMICITY',
      currency: 'USD',
      lines: [
        { itemId: 'item-first', quantity: 2, unitCost: 10 },
        { itemId: 'item-fail', quantity: 3, unitCost: 20 }
      ]
    };

    db.exec("CREATE FUNCTION pg_temp.reject_po_second_line() RETURNS trigger LANGUAGE plpgsql AS $fn$ BEGIN IF NEW.item_id = 'item-fail' THEN RAISE EXCEPTION 'INJECTED_PG_PO_LINE_FAILURE' USING ERRCODE='23514'; END IF; RETURN NEW; END; $fn$");
    db.exec('CREATE TRIGGER reject_po_second_line BEFORE INSERT ON sc_purchase_order_lines FOR EACH ROW EXECUTE FUNCTION pg_temp.reject_po_second_line()');

    assert.throws(
      () => supply.createPurchaseOrder(ctx, input),
      error => String(error.message || error).includes('INJECTED_PG_PO_LINE_FAILURE')
    );
    assert.equal(db.prepare("SELECT COUNT(*)::int AS n FROM sc_purchase_orders WHERE organization_id='org-a'").get().n, 0);
    assert.equal(db.prepare("SELECT COUNT(*)::int AS n FROM sc_purchase_order_lines WHERE organization_id='org-a'").get().n, 0);

    db.exec('DROP TRIGGER reject_po_second_line ON sc_purchase_order_lines');
    db.exec('DROP FUNCTION pg_temp.reject_po_second_line()');
    const created = supply.createPurchaseOrder(ctx, input);
    assert.equal(created.po_number, 'PO-PG-ATOMICITY');
    assert.equal(db.prepare("SELECT COUNT(*)::int AS n FROM sc_purchase_orders WHERE organization_id='org-a'").get().n, 1);
    assert.equal(db.prepare("SELECT COUNT(*)::int AS n FROM sc_purchase_order_lines WHERE organization_id='org-a'").get().n, 2);

    assert.throws(
      () => supply.createPurchaseOrder(ctx, {
        supplierId: 'supplier-b',
        poNumber: 'PO-PG-CROSS-SUPPLIER',
        lines: [{ itemId: 'item-first', quantity: 1, unitCost: 1 }]
      }),
      /SUPPLIER_NOT_FOUND/
    );
    assert.throws(
      () => supply.createPurchaseOrder(ctx, {
        supplierId: 'supplier-a',
        poNumber: 'PO-PG-CROSS-ITEM',
        lines: [{ itemId: 'item-b', quantity: 1, unitCost: 1 }]
      }),
      /ITEM_NOT_FOUND/
    );
    assert.equal(db.prepare("SELECT COUNT(*)::int AS n FROM sc_purchase_orders WHERE organization_id='org-a'").get().n, 1);
    assert.equal(db.prepare("SELECT COUNT(*)::int AS n FROM sc_purchase_order_lines WHERE organization_id='org-a'").get().n, 2);
  });
});
