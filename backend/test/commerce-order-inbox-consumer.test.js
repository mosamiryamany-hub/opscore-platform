'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { openDb } = require('../src/db');
const { Store } = require('../src/store');
const { EnterpriseSupplyChain } = require('../src/enterprise-supply-chain');
const { CommerceOrderInboxConsumer, INBOX_CONSUMER, MAX_ATTEMPTS } = require('../src/commerce-order-inbox-consumer');

function fixture() {
  const db = openDb(':memory:');
  const now = new Date().toISOString();
  for (const org of ['org-a', 'org-b']) {
    db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)').run(org, 'Sector Group ' + org, now);
    db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('user-' + org, 'owner@' + org + '.test', 'not-a-login-hash', 'active', now);
    db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('user-' + org, org, 'owner', now);
    db.prepare('INSERT INTO customers (id,organization_id,name,email,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').run('customer-' + org, org, 'Buyer ' + org, 'buyer@' + org + '.test', 'active', now, now);
    db.prepare('INSERT INTO sites (id,organization_id,name,customer_id,created_at,updated_at) VALUES (?,?,?,?,?,?)').run('site-' + org, org, 'Site ' + org, 'customer-' + org, now, now);
  }
  const store = new Store(db, { storageProvider: 'local' });
  const admin = { organizationId: 'org-a', userId: 'user-org-a', role: 'admin', sessionId: 'session-a', source: 'test' };
  const ctx = { organizationId: 'org-a', userId: 'user-org-a', role: 'owner', sessionId: 'session-a', source: 'api' };
  store.assignOrganizationSector(admin, { sectorCode: 'manufacturing_industrial' });
  store.assignOrganizationSectorSite(admin, { sectorCode: 'manufacturing_industrial', siteId: 'site-org-a' });
  store.grantMembershipSectorSite(admin, { userId: 'user-org-a', sectorCode: 'manufacturing_industrial', siteId: null, reason: 'Test sector grant' });
  store.grantMembershipSectorSite(admin, { userId: 'user-org-a', sectorCode: 'manufacturing_industrial', siteId: 'site-org-a', reason: 'Test sector site grant' });
  const supply = new EnterpriseSupplyChain(store);
  const cw = supply.createWarehouse.bind(supply);
  supply.createWarehouse = (a, d) => cw(a, { ...d, sectorCode: d.sectorCode || 'manufacturing_industrial', siteId: d.siteId || 'site-org-a' });
  const ci = supply.createItem.bind(supply);
  supply.createItem = (a, d) => ci(a, { ...d, sectorCode: d.sectorCode || 'manufacturing_industrial' });
  const consumer = new CommerceOrderInboxConsumer(store);
  const worker = { organizationId: 'org-a', userId: null, role: 'admin', sessionId: 'inbox-worker', source: 'worker' };
  const other = { organizationId: 'org-b', userId: null, role: 'admin', sessionId: 'inbox-worker', source: 'worker' };
  return { db, store, supply, consumer, ctx, admin, worker, other };
}

function seedOrder(f, sku, orderNumber) {
  const item = f.supply.createItem(f.ctx, { sku, name: 'Item ' + sku, itemType: 'equipment', sectorCode: 'manufacturing_industrial', categoryCode: 'pumps', currency: 'USD', listPrice: 100, published: true, unit: 'EA' });
  const order = f.supply.createOrder(f.ctx, { customerId: 'customer-org-a', orderNumber, currency: 'USD', lines: [{ itemId: item.id, quantity: 2 }] });
  const outbox = f.db.prepare("SELECT * FROM integration_outbox WHERE organization_id='org-a' AND aggregate_id=? AND event_type='commerce.order.submitted.v1'").get(order.id);
  return { item, order, outbox };
}

test('inbox consumer acknowledges a submitted order once and marks the outbox row delivered', () => {
  const f = fixture();
  const { order, outbox } = seedOrder(f, 'INB-001', 'SO-INB-001');
  const outcomes = f.consumer.consumeBatch(f.worker, { limit: 10 });
  assert.equal(outcomes.length, 1);
  assert.equal(outcomes[0].outcome, 'processed');
  assert.equal(outcomes[0].acknowledged, true);
  const updated = f.db.prepare('SELECT status FROM sc_customer_orders WHERE id=?').get(order.id);
  assert.equal(updated.status, 'accepted');
  const events = f.db.prepare("SELECT event_type,from_status,to_status,actor_type,actor_user_id FROM sc_customer_order_events WHERE order_id=?").all(order.id);
  assert.equal(events.filter(e => e.event_type === 'order_acknowledged').length, 1);
  const ack = events.find(e => e.event_type === 'order_acknowledged');
  assert.equal(ack.from_status, 'submitted'); assert.equal(ack.to_status, 'accepted'); assert.equal(ack.actor_type, 'system'); assert.equal(ack.actor_user_id, null);
  const ob = f.db.prepare('SELECT * FROM integration_outbox WHERE id=?').get(outbox.id);
  assert.equal(ob.status, 'delivered'); assert.ok(ob.delivered_at);
  const inbox = f.db.prepare('SELECT * FROM integration_inbox WHERE organization_id=? AND dedupe_key=?').get('org-a', outbox.event_key);
  assert.equal(inbox.status, 'processed'); assert.equal(inbox.consumer, INBOX_CONSUMER); assert.equal(inbox.attempts, 1);
  assert.equal(inbox.aggregate_id, order.id);
  // a second drain finds nothing left to claim and never re-acknowledges
  assert.deepEqual(f.consumer.consumeBatch(f.worker, { limit: 10 }), []);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_customer_order_events WHERE order_id=? AND event_type='order_acknowledged'").get(order.id).n, 1);
});

test('duplicate delivery of the same event is suppressed by the inbox dedupe key', () => {
  const f = fixture();
  const { order, outbox } = seedOrder(f, 'INB-002', 'SO-INB-002');
  assert.equal(f.consumer.consumeOne(f.worker, outbox.id).outcome, 'processed');
  // simulate a redelivery (e.g. crash after processing, before the broker ack)
  f.db.prepare("UPDATE integration_outbox SET status='queued', delivered_at=NULL WHERE id=?").run(outbox.id);
  const again = f.consumer.consumeOne(f.worker, outbox.id);
  assert.equal(again.outcome, 'duplicate_suppressed');
  assert.equal(f.db.prepare('SELECT status FROM integration_outbox WHERE id=?').get(outbox.id).status, 'delivered');
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sc_customer_order_events WHERE order_id=? AND event_type='order_acknowledged'").get(order.id).n, 1);
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM integration_inbox WHERE organization_id=?').get('org-a').n, 1);
  assert.equal(f.db.prepare('SELECT status FROM sc_customer_orders WHERE id=?').get(order.id).status, 'accepted');
});

test('failure injection keeps the order submitted, records the failure, and a retry succeeds', () => {
  const f = fixture();
  const { order, outbox } = seedOrder(f, 'INB-003', 'SO-INB-003');
  f.db.exec("CREATE TRIGGER fail_ack BEFORE INSERT ON sc_customer_order_events BEGIN SELECT RAISE(ABORT,'ACK_FAIL'); END;");
  const failed = f.consumer.consumeOne(f.worker, outbox.id);
  assert.equal(failed.outcome, 'retry_scheduled');
  assert.match(failed.error, /ACK_FAIL/);
  assert.equal(f.db.prepare('SELECT status FROM sc_customer_orders WHERE id=?').get(order.id).status, 'submitted');
  assert.equal(f.db.prepare('SELECT status FROM integration_outbox WHERE id=?').get(outbox.id).status, 'failed');
  const inbox = f.db.prepare('SELECT * FROM integration_inbox WHERE organization_id=? AND dedupe_key=?').get('org-a', outbox.event_key);
  assert.equal(inbox.status, 'failed'); assert.equal(inbox.attempts, 1); assert.match(inbox.last_error, /ACK_FAIL/);
  f.db.exec('DROP TRIGGER fail_ack');
  const ok = f.consumer.consumeOne(f.worker, outbox.id);
  assert.equal(ok.outcome, 'processed');
  assert.equal(ok.acknowledged, true);
  assert.equal(f.db.prepare('SELECT status FROM sc_customer_orders WHERE id=?').get(order.id).status, 'accepted');
  const done = f.db.prepare('SELECT * FROM integration_inbox WHERE organization_id=? AND dedupe_key=?').get('org-a', outbox.event_key);
  assert.equal(done.status, 'processed'); assert.equal(done.attempts, 2); assert.equal(done.last_error, null); assert.ok(done.processed_at);
});

test('repeated failures dead-letter at MAX_ATTEMPTS and replay re-arms the event for processing', () => {
  const f = fixture();
  const { order, outbox } = seedOrder(f, 'INB-004', 'SO-INB-004');
  f.db.exec("CREATE TRIGGER fail_ack2 BEFORE INSERT ON sc_customer_order_events BEGIN SELECT RAISE(ABORT,'ACK_FAIL'); END;");
  let last = null;
  for (let i = 1; i <= MAX_ATTEMPTS; i += 1) last = f.consumer.consumeOne(f.worker, outbox.id);
  assert.equal(last.outcome, 'dead_letter');
  const dl = f.consumer.deadLetters(f.worker);
  assert.equal(dl.length, 1); assert.equal(dl[0].attempts, MAX_ATTEMPTS); assert.match(dl[0].last_error, /ACK_FAIL/);
  // further drains do not hammer a dead-lettered event
  const dlReason = f.consumer.consumeOne(f.worker, outbox.id);
  assert.equal(dlReason.outcome, 'dead_letter');
  // replay requires an admin role
  assert.throws(() => f.consumer.replayDeadLetter({ ...f.worker, role: 'member' }, dl[0].id), /FORBIDDEN/);
  const rearmed = f.consumer.replayDeadLetter(f.worker, dl[0].id);
  assert.equal(rearmed.status, 'failed'); assert.equal(rearmed.replay_count, 1); assert.equal(rearmed.attempts, 0);
  assert.equal(f.db.prepare('SELECT status FROM integration_outbox WHERE id=?').get(outbox.id).status, 'queued');
  f.db.exec('DROP TRIGGER fail_ack2');
  const ok = f.consumer.consumeOne(f.worker, outbox.id);
  assert.equal(ok.outcome, 'processed');
  assert.equal(f.db.prepare('SELECT status FROM sc_customer_orders WHERE id=?').get(order.id).status, 'accepted');
});

test('a tampered / cross-tenant envelope is a permanent failure and never mutates another tenant', () => {
  const f = fixture();
  const { order, outbox } = seedOrder(f, 'INB-005', 'SO-INB-005');
  const payload = JSON.parse(f.db.prepare('SELECT payload_json FROM integration_outbox WHERE id=?').get(outbox.id).payload_json);
  payload.tenantId = 'org-b';
  f.db.prepare('UPDATE integration_outbox SET payload_json=? WHERE id=?').run(JSON.stringify(payload), outbox.id);
  const res = f.consumer.consumeOne(f.worker, outbox.id);
  assert.equal(res.outcome, 'dead_letter');
  assert.equal(res.error, 'EVENT_TENANT_MISMATCH');
  assert.equal(f.db.prepare('SELECT status FROM sc_customer_orders WHERE id=?').get(order.id).status, 'submitted');
  // tenant B cannot see or replay tenant A's inbox rows
  assert.deepEqual(f.consumer.listInbox(f.other), []);
  assert.equal(f.consumer.deadLetters(f.other).length, 0);
  assert.throws(() => f.consumer.replayDeadLetter(f.other, res.inboxId), /INBOX_NOT_FOUND/);
  assert.equal(f.consumer.listInbox(f.worker).length, 1);
});

test('migration 098 forces tenant RLS on the inbox and never grants DELETE to the runtime role', () => {
  const root = path.resolve(__dirname, '..');
  const pg = fs.readFileSync(path.join(root, 'sql', 'postgres', '098_commerce_order_inbox.sql'), 'utf8');
  const sq = fs.readFileSync(path.join(root, 'sql', 'sqlite', '098_commerce_order_inbox.sql'), 'utf8');
  assert.match(pg, /ALTER TABLE public\.integration_inbox ENABLE ROW LEVEL SECURITY/);
  assert.match(pg, /ALTER TABLE public\.integration_inbox FORCE ROW LEVEL SECURITY/);
  assert.match(pg, /CREATE POLICY opscore_tenant_isolation ON public\.integration_inbox/);
  assert.match(pg, /CREATE POLICY opscore_tenant_boundary_guard ON public\.integration_inbox AS RESTRICTIVE/);
  assert.match(pg, /REVOKE ALL PRIVILEGES ON TABLE public\.integration_inbox FROM PUBLIC/);
  assert.match(pg, /GRANT SELECT, INSERT, UPDATE ON TABLE public\.integration_inbox TO opscore_runtime/);
  assert.ok(!/GRANT[^;]*DELETE[^;]*integration_inbox/i.test(pg), 'runtime role must not receive DELETE on the inbox');
  assert.match(pg, /UNIQUE \(organization_id, consumer, dedupe_key\)/);
  assert.match(sq, /CREATE TABLE IF NOT EXISTS integration_inbox/);
  assert.match(sq, /UNIQUE \(organization_id, consumer, dedupe_key\)/);
  const f = fixture();
  const cols = f.db.prepare('PRAGMA table_info(integration_inbox)').all().map(c => c.name);
  for (const col of ['id', 'organization_id', 'consumer', 'event_id', 'dedupe_key', 'payload_sha256', 'status', 'attempts', 'last_error', 'replay_count', 'processed_at']) assert.ok(cols.includes(col), 'column ' + col);
});


test('shipped event creates one customer-scoped portal notification and preserves correlation', () => {
  const f = fixture();
  try {
    const { order } = seedOrder(f, 'INB-SHIP-001', 'SO-INB-SHIP-001');
    const t = new Date().toISOString();
    f.db.prepare("UPDATE sc_customer_orders SET status='shipped',updated_at=? WHERE id=? AND organization_id=?").run(t, order.id, 'org-a');
    f.db.prepare("INSERT INTO sc_shipments (id,organization_id,order_id,carrier,tracking_number,tracking_url,shipment_status,shipped_at,delivered_at,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,'in_transit',?,NULL,?,?,?)")
      .run('shipment-a', 'org-a', order.id, 'DHL', 'DHL-TRACK-001', 'https://track.example.test/DHL-TRACK-001', t, 'user-org-a', t, t);
    const eventKey = 'commerce.order.shipped:' + order.id;
    const payload = {
      schemaVersion: 'commerce.order.shipped.v1',
      eventType: 'commerce.order.shipped.v1',
      organizationId: 'org-a',
      orderId: order.id,
      customerId: 'customer-org-a',
      status: 'shipped',
      correlationId: 'corr-shipping-001',
      shipment: { carrier: 'DHL', trackingNumber: 'DHL-TRACK-001' },
      occurredAt: t
    };
    f.db.prepare("INSERT INTO integration_outbox (id,organization_id,event_key,event_type,aggregate_type,aggregate_id,actor_user_id,payload_json,status,attempts,last_error,created_at,updated_at,delivered_at) VALUES (?,?,?,?,?,?,?,?, 'queued',0,NULL,?,?,NULL)")
      .run('out-shipped-a', 'org-a', eventKey, 'commerce.order.shipped.v1', 'customer_order', order.id, 'user-org-a', JSON.stringify(payload), t, t);

    f.db.prepare("UPDATE integration_outbox SET status='processing',updated_at=? WHERE id=?").run('2000-01-01T00:00:00.000Z', 'out-shipped-a');
    const recovered = f.consumer.consumeShippingBatch(f.worker, { limit: 10 });
    const result = recovered[0];
    assert.equal(result.outcome, 'processed');
    assert.equal(result.orderId, order.id);
    const notification = f.db.prepare('SELECT * FROM sc_customer_portal_notifications WHERE organization_id=? AND customer_id=? AND order_id=?')
      .get('org-a', 'customer-org-a', order.id);
    assert.ok(notification);
    assert.equal(notification.event_id, eventKey);
    assert.equal(notification.correlation_id, 'corr-shipping-001');
    assert.match(notification.body, /DHL-TRACK-001/);
    assert.equal(f.db.prepare('SELECT status FROM integration_outbox WHERE id=?').get('out-shipped-a').status, 'delivered');

    const access = f.store.createPortalAccess(f.ctx, { customerId: 'customer-org-a', ttlHours: 1 });
    const session = f.store.exchangePortalAccess(access.token);
    const details = f.supply.portalOrderDetails(session.token, order.id);
    assert.equal(details.notifications.length, 1);
    assert.equal(details.notifications[0].id, notification.id);

    f.db.prepare("UPDATE integration_outbox SET status='queued',delivered_at=NULL WHERE id=?").run('out-shipped-a');
    assert.equal(f.consumer.consumeShippingOne(f.worker, 'out-shipped-a').outcome, 'duplicate_suppressed');
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM sc_customer_portal_notifications WHERE organization_id=? AND event_id=?').get('org-a', eventKey).n, 1);
    assert.deepEqual(f.consumer.consumeShippingBatch(f.other, { limit: 10 }), []);
  } finally { f.db.close(); }
});

test('shipment notification migration enforces tenant RLS and customer/event idempotency', () => {
  const root = path.resolve(__dirname, '..');
  const pg = fs.readFileSync(path.join(root, 'sql', 'postgres', '099_customer_portal_shipment_notifications.sql'), 'utf8');
  const sq = fs.readFileSync(path.join(root, 'sql', 'sqlite', '099_customer_portal_shipment_notifications.sql'), 'utf8');
  assert.match(pg, /ENABLE ROW LEVEL SECURITY/);
  assert.match(pg, /FORCE ROW LEVEL SECURITY/);
  assert.match(pg, /CREATE POLICY opscore_tenant_boundary_guard/);
  assert.match(pg, /UNIQUE \(organization_id,event_id\)/);
  assert.match(pg, /FOREIGN KEY \(organization_id,customer_id\)/);
  assert.match(sq, /UNIQUE\(organization_id,event_id\)/);
});


test('shipment notification and inbox commit atomically when the timeline write fails', () => {
  const f = fixture();
  try {
    const { order } = seedOrder(f, 'INB-SHIP-002', 'SO-INB-SHIP-002');
    const t = new Date().toISOString();
    f.db.prepare("UPDATE sc_customer_orders SET status='shipped',updated_at=? WHERE id=? AND organization_id=?").run(t, order.id, 'org-a');
    f.db.prepare("INSERT INTO sc_shipments (id,organization_id,order_id,carrier,tracking_number,tracking_url,shipment_status,shipped_at,delivered_at,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,'in_transit',?,NULL,?,?,?)")
      .run('shipment-b', 'org-a', order.id, 'DHL', 'DHL-TRACK-002', null, t, 'user-org-a', t, t);
    const eventKey = 'commerce.order.shipped:' + order.id;
    const payload = { eventType: 'commerce.order.shipped.v1', organizationId: 'org-a', orderId: order.id, customerId: 'customer-org-a', status: 'shipped', correlationId: 'corr-atomic-002' };
    f.db.prepare("INSERT INTO integration_outbox (id,organization_id,event_key,event_type,aggregate_type,aggregate_id,actor_user_id,payload_json,status,attempts,last_error,created_at,updated_at,delivered_at) VALUES (?,?,?,?,?,?,?,?, 'queued',0,NULL,?,?,NULL)")
      .run('out-shipped-b', 'org-a', eventKey, 'commerce.order.shipped.v1', 'customer_order', order.id, 'user-org-a', JSON.stringify(payload), t, t);
    f.db.exec("CREATE TRIGGER fail_shipment_timeline BEFORE INSERT ON sc_customer_order_events WHEN NEW.event_type='shipment_notification_created' BEGIN SELECT RAISE(ABORT,'SHIPMENT_TIMELINE_FAIL'); END");
    const failed = f.consumer.consumeShippingOne(f.worker, 'out-shipped-b');
    assert.equal(failed.outcome, 'retry_scheduled');
    assert.match(failed.error, /SHIPMENT_TIMELINE_FAIL/);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM sc_customer_portal_notifications WHERE organization_id=? AND order_id=?').get('org-a', order.id).n, 0);
    assert.equal(f.db.prepare('SELECT status FROM integration_outbox WHERE id=?').get('out-shipped-b').status, 'failed');
    const failedInbox = f.db.prepare("SELECT status,attempts,last_error FROM integration_inbox WHERE organization_id=? AND consumer=? AND dedupe_key=?")
      .get('org-a', 'commerce-order-shipped-v1.portal', eventKey);
    assert.equal(failedInbox.status, 'failed');
    assert.equal(failedInbox.attempts, 1);
    assert.match(failedInbox.last_error, /SHIPMENT_TIMELINE_FAIL/);
    f.db.exec('DROP TRIGGER fail_shipment_timeline');
    assert.equal(f.consumer.consumeShippingOne(f.worker, 'out-shipped-b').outcome, 'processed');
    const recoveredInbox = f.db.prepare("SELECT status,attempts,last_error FROM integration_inbox WHERE organization_id=? AND consumer=? AND dedupe_key=?")
      .get('org-a', 'commerce-order-shipped-v1.portal', eventKey);
    assert.equal(recoveredInbox.status, 'processed');
    assert.equal(recoveredInbox.attempts, 2);
    assert.equal(recoveredInbox.last_error, null);
    assert.equal(f.db.prepare('SELECT COUNT(*) n FROM sc_customer_portal_notifications WHERE organization_id=? AND order_id=?').get('org-a', order.id).n, 1);
  } finally { f.db.close(); }
});
