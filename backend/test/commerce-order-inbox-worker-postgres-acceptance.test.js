'use strict';
/**
 * Live PostgreSQL acceptance for the commerce order inbox worker.
 * Requires a real OPSC_DATABASE_URL / DATABASE_URL. Never treats SQLite as PostgreSQL.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const path = require('node:path');
const crypto = require('node:crypto');

const workerPath = path.resolve(__dirname, '../scripts/commerce-order-inbox-worker.js');
const root = path.resolve(__dirname, '..');
const url = String(process.env.OPSC_DATABASE_URL || process.env.DATABASE_URL || '').trim();
const skipReason = url ? false : 'OPSC_DATABASE_URL/DATABASE_URL not set — PostgreSQL worker acceptance deferred';

function runWorker(organizationId) {
  const result = spawnSync(process.execPath, [workerPath, '--once', '--organization=' + organizationId], {
    cwd: root,
    env: {
      ...process.env,
      DATABASE_ENGINE: 'postgres',
      DATABASE_URL: url,
      OPSC_DATABASE_URL: url,
      NODE_ENV: 'test'
    },
    encoding: 'utf8',
    timeout: 60000
  });
  const combined = String(result.stdout || '') + String(result.stderr || '');
  assert.equal(result.status, 0, 'postgres worker --once failed: ' + combined.slice(0, 2500));
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.mode, 'once');
  assert.equal(payload.engine, 'postgres');
  assert.equal(payload.postgresRuntimeWired, true);
  assert.ok(Array.isArray(payload.report));
  return payload;
}
function runWorkerWithoutOrganization() {
  const result = spawnSync(process.execPath, [workerPath, '--once'], {
    cwd: root,
    env: {
      ...process.env,
      DATABASE_ENGINE: 'postgres',
      DATABASE_URL: url,
      OPSC_DATABASE_URL: url,
      NODE_ENV: 'test'
    },
    encoding: 'utf8',
    timeout: 60000
  });
  assert.equal(result.status, 1, 'PostgreSQL worker must fail closed without an explicit tenant');
  assert.match(String(result.stderr || ''), /OPSC_INBOX_WORKER_ORGANIZATION_REQUIRED/);
  assert.equal(String(result.stdout || ''), '');
}

function runWorkerAsync(organizationId) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [workerPath, '--once', '--organization=' + organizationId], {
      cwd: root,
      env: {
        ...process.env,
        DATABASE_ENGINE: 'postgres',
        DATABASE_URL: url,
        OPSC_DATABASE_URL: url,
        NODE_ENV: 'test'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '', stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', code => {
      if (code !== 0) return reject(new Error('concurrent postgres worker failed: ' + (stderr + stdout).slice(0, 2500)));
      try {
        const payload = JSON.parse(stdout);
        assert.equal(payload.engine, 'postgres');
        assert.equal(payload.postgresRuntimeWired, true);
        resolve(payload);
      } catch (error) { reject(error); }
    });
  });
}

test('postgres worker --once consumes real tenant-scoped outbox events and suppresses redelivery', { skip: skipReason }, async () => {
  const config = require('../src/config');
  const { openDatabase } = require('../src/db-open');
  const { runWithRequest } = require('../src/pg-database-sync');
  const { Store } = require('../src/store');
  const { EnterpriseSupplyChain } = require('../src/enterprise-supply-chain');
  const { CommerceOrderInboxConsumer } = require('../src/commerce-order-inbox-consumer');

  const opened = openDatabase({ ...config, databaseEngine: 'postgres', databaseUrl: url });
  assert.equal(opened.engine, 'postgres');
  assert.equal(opened.postgresRuntimeWired, true);
  const db = opened.db;
  const store = new Store(db, { ...config, storageProvider: 'local' });
  const supplyFlow = new EnterpriseSupplyChain(store);
  const cleanupUrl = String(process.env.OPSC_PG_ACCEPTANCE_CLEANUP_URL || '').trim();
  assert.ok(cleanupUrl, 'isolated PostgreSQL acceptance cleanup URL is required');
  const runtimeTarget = new URL(url);
  const cleanupTarget = new URL(cleanupUrl);
  assert.equal(cleanupTarget.hostname, runtimeTarget.hostname);
  assert.equal(cleanupTarget.pathname, runtimeTarget.pathname, 'cleanup must target the exact same disposable database');
  const { Pool } = require('pg');
  const admin = new Pool({ connectionString: cleanupUrl, max: 1, connectionTimeoutMillis: 15000, application_name: 'opscore-inbox-worker-acceptance-admin' });
  const tenants = [
    { organizationId: 'acceptance-' + crypto.randomUUID(), suffix: 'A' },
    { organizationId: 'acceptance-' + crypto.randomUUID(), suffix: 'B' },
    { organizationId: 'acceptance-' + crypto.randomUUID(), suffix: 'C' },
    { organizationId: 'acceptance-' + crypto.randomUUID(), suffix: 'D' }
  ];

  function withSystemScope(organizationId, fn) {
    return runWithRequest(() => {
      // This is a machine-owned fixture/bootstrap/read scope, not a user
      // session. Bind the signed system purpose to one tenant and do not invent
      // a persisted session ID or user principal.
      db.setSession({
        tenantId: organizationId,
        accessMode: 'system'
      });
      return fn();
    });
  }

  async function seedTenant(tenant) {
    // Organization provisioning is a control-plane operation. Use the isolated
    // acceptance admin connection for this bootstrap row; tenant runtime roles
    // must not bypass the organizations RLS policy to create their own tenant.
    await admin.query(
      'INSERT INTO organizations (id,name,created_at) VALUES ($1,$2,$3)',
      [tenant.organizationId, 'Inbox Acceptance ' + tenant.suffix, new Date().toISOString()]
    );
    return withSystemScope(tenant.organizationId, async () => {
      const now = new Date().toISOString();
      const org = tenant.organizationId;
      const userId = 'owner-' + tenant.suffix + '-' + crypto.randomUUID();
      const customerId = 'customer-' + tenant.suffix + '-' + crypto.randomUUID();
      const siteId = 'site-' + tenant.suffix + '-' + crypto.randomUUID();
      // User identity provisioning is also control-plane scoped under RLS.
      await admin.query(
        'INSERT INTO users (id,email,password_hash,status,created_at) VALUES ($1,$2,$3,$4,$5)',
        [userId, userId + '@acceptance.invalid', 'not-a-login-hash', 'active', now]
      );
      // Membership is part of identity/control-plane provisioning and is
      // intentionally created through the isolated acceptance admin connection.
      await admin.query(
        'INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES ($1,$2,$3,$4)',
        [userId, org, 'owner', now]
      );
      db.prepare('INSERT INTO customers (id,organization_id,name,email,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
        .run(customerId, org, 'Acceptance Buyer ' + tenant.suffix, customerId + '@acceptance.invalid', 'active', now, now);
      db.prepare('INSERT INTO sites (id,organization_id,name,customer_id,created_at,updated_at) VALUES (?,?,?,?,?,?)')
        .run(siteId, org, 'Acceptance Site ' + tenant.suffix, customerId, now, now);

      const tenantAdmin = { organizationId: org, userId, role: 'admin', sessionId: 'session-' + tenant.suffix, source: 'acceptance' };
      const ctx = { organizationId: org, userId, role: 'owner', sessionId: 'session-' + tenant.suffix, source: 'api' };
      store.assignOrganizationSector(tenantAdmin, { sectorCode: 'manufacturing_industrial' });
      store.assignOrganizationSectorSite(tenantAdmin, { sectorCode: 'manufacturing_industrial', siteId });
      store.grantMembershipSectorSite(tenantAdmin, {
        userId, sectorCode: 'manufacturing_industrial', siteId: null, reason: 'PostgreSQL inbox acceptance'
      });
      store.grantMembershipSectorSite(tenantAdmin, {
        userId, sectorCode: 'manufacturing_industrial', siteId, reason: 'PostgreSQL inbox acceptance'
      });

      const supply = new EnterpriseSupplyChain(store);
      const createItem = supply.createItem.bind(supply);
      supply.createItem = (actor, data) => createItem(actor, {
        ...data,
        sectorCode: data.sectorCode || 'manufacturing_industrial'
      });
      const item = supply.createItem(ctx, {
        sku: 'INBOX-' + tenant.suffix + '-' + crypto.randomUUID().slice(0, 8),
        name: 'PostgreSQL Acceptance Item ' + tenant.suffix,
        itemType: 'equipment',
        categoryCode: 'pumps',
        currency: 'USD',
        listPrice: 100,
        published: true,
        unit: 'EA'
      });
      const warehouse = supply.createWarehouse(ctx, {
        code: 'INBOX-' + tenant.suffix,
        name: 'Inbox Acceptance Warehouse ' + tenant.suffix,
        sectorCode: 'manufacturing_industrial',
        siteId
      });
      const openingBalance = supply.adjustStock(ctx, {
        warehouseId: warehouse.id,
        itemId: item.id,
        quantityDelta: 10,
        reason: 'PostgreSQL inbox acceptance opening stock'
      });
      // Exercise the customer-facing Store contract on the real PostgreSQL
      // database: issue and exchange a one-time customer invitation, read the
      // published catalogue, and create the order through the portal-scoped
      // commerce service with an idempotency key.
      const portalAccess = store.createPortalAccess(ctx, { customerId, ttlHours: 1 });
      const portalSession = store.exchangePortalAccess(portalAccess.token);
      assert.ok(portalSession.token, 'customer invitation must exchange to a scoped session');
      const catalog = supplyFlow.portalCatalog(portalSession.token);
      assert.ok(catalog.some(row => row.id === item.id), 'Store catalogue must expose the published tenant item');
      const portalIdempotencyKey = 'pg-inbox-' + tenant.suffix + '-' + crypto.randomUUID();
      const orderRequest = {
        currency: 'USD',
        lines: [{ itemId: item.id, quantity: 2 }]
      };
      const order = supplyFlow.createPortalOrder(portalSession.token, orderRequest, portalIdempotencyKey);
      const repeatedOrder = supplyFlow.createPortalOrder(portalSession.token, orderRequest, portalIdempotencyKey);
      assert.equal(repeatedOrder.id, order.id, 'Store retry with the same idempotency key must not create a duplicate order');
      const portalOrders = supplyFlow.portalOrders(portalSession.token);
      assert.ok(portalOrders.some(row => row.id === order.id), 'Customer Portal must list the Store-created order');
      const reservations = supply.reserveOrder(ctx, order.id);
      assert.equal(reservations.length, 1, 'WMS must reserve stock for the submitted commerce order');
      const outbox = db.prepare(
        "SELECT id,event_key,event_type,aggregate_id,payload_json,status FROM integration_outbox WHERE organization_id=? AND aggregate_id=? AND event_type='commerce.order.submitted.v1'"
      ).get(org, order.id);
      assert.ok(outbox, 'order creation must write a real commerce.order.submitted.v1 outbox event');
      const envelope = JSON.parse(outbox.payload_json);
      assert.equal(envelope.tenantId, org);
      assert.equal(envelope.aggregateId, order.id);
      return {
        organizationId: org,
        userId,
        customerId,
        orderId: order.id,
        itemId: item.id,
        warehouseId: warehouse.id,
        balanceId: openingBalance.id,
        reservationId: reservations[0].id,
        outboxId: outbox.id,
        eventId: outbox.event_key,
        correlationId: envelope.correlationId,
        portalSessionToken: portalSession.token
      };
    });
  }

  function readTenant(tenant) {
    return withSystemScope(tenant.organizationId, () => {
      const order = db.prepare('SELECT status FROM sc_customer_orders WHERE id=? AND organization_id=?')
        .get(tenant.orderId, tenant.organizationId);
      const outbox = db.prepare('SELECT status,delivered_at FROM integration_outbox WHERE id=? AND organization_id=?')
        .get(tenant.outboxId, tenant.organizationId);
      const inbox = db.prepare('SELECT id,status,attempts,event_id,aggregate_id,replay_count FROM integration_inbox WHERE organization_id=? AND dedupe_key=?')
        .get(tenant.organizationId, tenant.eventId);
      const balance = db.prepare('SELECT on_hand,reserved FROM sc_stock_balances WHERE id=? AND organization_id=?')
        .get(tenant.balanceId, tenant.organizationId);
      const reservation = db.prepare('SELECT status,quantity FROM sc_stock_reservations WHERE id=? AND organization_id=?')
        .get(tenant.reservationId, tenant.organizationId);
      const ledger = db.prepare("SELECT entry_type,quantity_delta,reference_type,reference_id FROM sc_inventory_ledger WHERE organization_id=? AND reference_type='customer_order' AND reference_id=? AND entry_type='reservation'")
        .get(tenant.organizationId, tenant.orderId);
      const acknowledgements = db.prepare(
        "SELECT COUNT(*) AS n FROM sc_customer_order_events WHERE organization_id=? AND order_id=? AND event_type='order_acknowledged'"
      ).get(tenant.organizationId, tenant.orderId);
      const portalOrders = supplyFlow.portalOrders(tenant.portalSessionToken);
      const portalDetails = supplyFlow.portalOrderDetails(tenant.portalSessionToken, tenant.orderId);
      return { order, outbox, inbox, balance, reservation, ledger, acknowledgements: Number(acknowledgements.n), portalOrders, portalDetails };
    });
  }

  try {
    const server = withSystemScope(tenants[0].organizationId, () => db.prepare(
      "SELECT current_setting('server_version') AS server_version, current_database() AS database_name"
    ).get());
    assert.match(String(server.server_version), /^18\./, 'acceptance server must be PostgreSQL 18');
    runWorkerWithoutOrganization();

    const a = await seedTenant(tenants[0]);
    const b = await seedTenant(tenants[1]);
    Object.assign(tenants[0], a);
    Object.assign(tenants[1], b);

    const first = runWorker(a.organizationId);
    assert.equal(first.report.length, 1);
    assert.equal(first.report[0].organizationId, a.organizationId);
    assert.equal(first.report[0].outcomes.submitted[0].outcome, 'processed');

    const aAfter = readTenant(a);
    const bAfter = readTenant(b);
    assert.equal(aAfter.order.status, 'accepted');
    assert.ok(aAfter.portalOrders.some(row => row.id === a.orderId && row.status === 'accepted'),
      'Customer Portal order history must show the Store order accepted after WMS inbox processing');
    assert.equal(aAfter.portalDetails.order.status, 'accepted',
      'Customer Portal detail must resolve the same canonical order state');
    assert.equal(bAfter.portalOrders.find(row => row.id === b.orderId)?.status, 'submitted',
      'Tenant B portal history must remain independent before its worker runs');
    assert.equal(aAfter.portalOrders.some(row => row.id === b.orderId), false,
      'Tenant A Customer Portal must never expose Tenant B orders');
    assert.equal(bAfter.portalOrders.some(row => row.id === a.orderId), false,
      'Tenant B Customer Portal must never expose Tenant A orders');
    assert.equal(aAfter.outbox.status, 'delivered');
    assert.ok(aAfter.outbox.delivered_at);
    assert.equal(aAfter.inbox.status, 'processed');
    assert.equal(aAfter.inbox.event_id, a.eventId);
    assert.equal(aAfter.inbox.aggregate_id, a.orderId);
    assert.equal(aAfter.acknowledgements, 1);
    assert.equal(String(aAfter.balance.on_hand), '10.000000');
    assert.equal(String(aAfter.balance.reserved), '2.000000');
    assert.equal(aAfter.reservation.status, 'active');
    assert.equal(String(aAfter.reservation.quantity), '2.000000');
    assert.equal(aAfter.ledger.entry_type, 'reservation');
    assert.equal(aAfter.ledger.reference_id, a.orderId);
    assert.equal(bAfter.order.status, 'submitted', 'worker scoped to tenant A must not mutate tenant B');
    assert.equal(bAfter.outbox.status, 'queued');
    // Driver adapters may represent an absent row as undefined or null; both mean no tenant-B inbox row.
    assert.equal(bAfter.inbox ?? null, null, 'tenant B must have no inbox row before its own worker run');
    assert.equal(bAfter.acknowledgements, 0);
    assert.equal(String(bAfter.balance.on_hand), '10.000000');
    assert.equal(String(bAfter.balance.reserved), '2.000000');
    assert.equal(bAfter.reservation.status, 'active');
    assert.equal(bAfter.ledger.entry_type, 'reservation');

    // Simulate broker redelivery after the business transaction committed.
    withSystemScope(a.organizationId, () => {
      db.prepare("UPDATE integration_outbox SET status='queued',delivered_at=NULL WHERE id=? AND organization_id=?")
        .run(a.outboxId, a.organizationId);
    });
    const duplicate = runWorker(a.organizationId);
    assert.equal(duplicate.report[0].outcomes.submitted[0].outcome, 'duplicate_suppressed');
    assert.equal(readTenant(a).acknowledgements, 1, 'redelivery must not acknowledge the order twice');

    const second = runWorker(b.organizationId);
    assert.equal(second.report[0].outcomes.submitted[0].outcome, 'processed');
    const bFinal = readTenant(b);
    assert.equal(bFinal.order.status, 'accepted');
    assert.equal(bFinal.portalDetails.order.status, 'accepted',
      'Tenant B Customer Portal must see its own Store order transition independently');
    assert.equal(bFinal.outbox.status, 'delivered');
    assert.equal(bFinal.inbox.status, 'processed');
    assert.equal(bFinal.acknowledgements, 1);
    assert.equal(String(bFinal.balance.reserved), '2.000000');
    assert.equal(bFinal.reservation.status, 'active');

    // Exercise transient failure, five-attempt DLQ, administrative replay and recovery.
    const c = await seedTenant(tenants[2]);
    Object.assign(tenants[2], c);
    await admin.query(`
      CREATE OR REPLACE FUNCTION public.opscore_inbox_acceptance_fail_ack()
      RETURNS trigger LANGUAGE plpgsql AS $opscore_inbox_acceptance$
      BEGIN
        IF NEW.event_type = 'order_acknowledged' THEN
          RAISE EXCEPTION 'ACK_FAIL';
        END IF;
        RETURN NEW;
      END
      $opscore_inbox_acceptance$`);
    await admin.query('CREATE TRIGGER opscore_inbox_acceptance_fail_ack BEFORE INSERT ON public.sc_customer_order_events FOR EACH ROW EXECUTE FUNCTION public.opscore_inbox_acceptance_fail_ack()');
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const result = runWorker(c.organizationId);
      const outcome = result.report[0].outcomes.submitted[0].outcome;
      assert.equal(outcome, attempt === 5 ? 'dead_letter' : 'retry_scheduled');
    }
    const cDead = readTenant(c);
    assert.equal(cDead.order.status, 'submitted', 'failed acknowledgement must roll back the order status');
    assert.equal(cDead.inbox.status, 'dead_letter');
    assert.equal(cDead.inbox.attempts, 5);
    assert.equal(cDead.inbox.replay_count, 0);
    const consumer = new CommerceOrderInboxConsumer(store);
    const replayed = withSystemScope(c.organizationId, () => consumer.replayDeadLetter({
      organizationId: c.organizationId,
      userId: 'system-inbox-acceptance',
      role: 'admin',
      sessionId: 'inbox-acceptance-replay:' + c.organizationId,
      source: 'acceptance'
    }, cDead.inbox.id));
    assert.equal(replayed.status, 'failed');
    assert.equal(replayed.attempts, 0);
    assert.equal(replayed.replay_count, 1);
    await admin.query('DROP TRIGGER opscore_inbox_acceptance_fail_ack ON public.sc_customer_order_events');
    await admin.query('DROP FUNCTION public.opscore_inbox_acceptance_fail_ack()');
    const recovered = runWorker(c.organizationId);
    assert.equal(recovered.report[0].outcomes.submitted[0].outcome, 'processed');
    const cFinal = readTenant(c);
    assert.equal(cFinal.order.status, 'accepted');
    assert.equal(cFinal.inbox.status, 'processed');
    assert.equal(cFinal.inbox.attempts, 1);
    assert.equal(cFinal.inbox.replay_count, 1);
    assert.equal(cFinal.acknowledgements, 1);

    // Two independent worker processes race on one event; exactly one acknowledges it.
    const d = await seedTenant(tenants[3]);
    Object.assign(tenants[3], d);
    const concurrent = await Promise.all([
      runWorkerAsync(d.organizationId),
      runWorkerAsync(d.organizationId)
    ]);
    const outcomes = concurrent.flatMap(result => result.report.flatMap(row => [...(row.outcomes.submitted || []), ...(row.outcomes.shipped || [])]));
    assert.equal(outcomes.filter(outcome => outcome.outcome === 'processed').length, 1);
    const dFinal = readTenant(d);
    assert.equal(dFinal.order.status, 'accepted');
    assert.equal(dFinal.inbox.status, 'processed');
    assert.equal(dFinal.acknowledgements, 1);

    // Complete the real PostgreSQL 18 business journey: accepted order ->
    // WMS picking -> shipment -> durable customer Portal notification.
    const aCtx = {
      organizationId: a.organizationId,
      userId: a.userId,
      role: 'owner',
      sessionId: 'session-A',
      source: 'api'
    };
    const portalAccess = withSystemScope(a.organizationId, () =>
      store.createPortalAccess(aCtx, { customerId: a.customerId, ttlHours: 1 })
    );
    const portalSession = withSystemScope(a.organizationId, () =>
      store.exchangePortalAccess(portalAccess.token)
    );
    const journeyCorrelationId = 'pg18-order-portal-' + crypto.randomUUID();

    withSystemScope(a.organizationId, () => {
      supplyFlow.transitionOrder(aCtx, a.orderId, { targetStatus: 'processing' });
      const pickReservations=supplyFlow.orderDetails(aCtx,a.orderId).reservations||[];
      if(pickReservations.length)supplyFlow.recordOrderPick(aCtx,a.orderId,{lines:pickReservations.map(r=>({reservationId:r.id,quantity:Number(r.quantity)}))},'pg18-picks-'+a.orderId);
      supplyFlow.completeOrderPicking(aCtx, a.orderId, {
        note: 'PostgreSQL 18 end-to-end acceptance pick',
        correlationId: journeyCorrelationId
      });
      const packageLines=supplyFlow.orderDetails(aCtx,a.orderId).lines.filter(line=>!['service','digital'].includes(line.item_type));
      if(packageLines.length)supplyFlow.completeOrderPacking(aCtx,a.orderId,{packages:[{packageNumber:'PG18-PKG-'+a.orderId.slice(-8),lines:packageLines.map(line=>({orderLineId:line.id,quantity:Number(line.quantity)}))}],correlationId:journeyCorrelationId});
      supplyFlow.transitionOrder(aCtx, a.orderId, { targetStatus: 'ready_to_ship' });
      supplyFlow.transitionOrder(aCtx, a.orderId, {
        targetStatus: 'shipped',
        carrier: 'DHL',
        trackingNumber: 'PG18-' + crypto.randomUUID().slice(0, 10),
        trackingUrl: 'https://tracking.example.test/pg18-acceptance'
      });
    });

    const picking = withSystemScope(a.organizationId, () => db.prepare(
      "SELECT event_type,metadata_json FROM sc_customer_order_events WHERE organization_id=? AND order_id=? AND event_type='picking_completed' ORDER BY created_at DESC,id DESC LIMIT 1"
    ).get(a.organizationId, a.orderId));
    assert.ok(picking, 'picking completion must be persisted before shipment');
    assert.equal(JSON.parse(picking.metadata_json).correlationId, journeyCorrelationId);

    const shippedOutbox = withSystemScope(a.organizationId, () => db.prepare(
      "SELECT id,event_key,event_type,aggregate_id,payload_json,status FROM integration_outbox WHERE organization_id=? AND aggregate_id=? AND event_type='commerce.order.shipped.v1'"
    ).get(a.organizationId, a.orderId));
    assert.ok(shippedOutbox, 'shipping must atomically enqueue commerce.order.shipped.v1');
    assert.equal(shippedOutbox.status, 'queued');
    const shippedEnvelope = JSON.parse(shippedOutbox.payload_json);
    assert.equal(shippedEnvelope.correlationId, journeyCorrelationId);
    assert.equal(shippedEnvelope.orderId, a.orderId);
    assert.equal(shippedEnvelope.organizationId, a.organizationId);

    // Simulate a worker process dying after claiming an event: leave a stale
    // processing lease, then start a fresh --once process and require recovery.
    const staleClaimAt = new Date(Date.now() - 6 * 60 * 1000).toISOString();
    withSystemScope(a.organizationId, () => db.prepare(
      "UPDATE integration_outbox SET status='processing',updated_at=? WHERE id=? AND organization_id=? AND status='queued'"
    ).run(staleClaimAt, shippedOutbox.id, a.organizationId));
    const restartedWorker = runWorker(a.organizationId);
    assert.equal(restartedWorker.report.length, 1);
    assert.equal(restartedWorker.report[0].outcomes.shipped.length, 1);
    assert.equal(restartedWorker.report[0].outcomes.shipped[0].outcome, 'processed');

    const portalDetails = withSystemScope(a.organizationId, () =>
      supplyFlow.portalOrderDetails(portalSession.token, a.orderId)
    );
    assert.equal(portalDetails.order.status, 'shipped');
    assert.equal(portalDetails.shipment.shipment_status, 'in_transit');
    assert.equal(portalDetails.notifications.length, 1);
    const notification = portalDetails.notifications[0];
    assert.equal(notification.event_type, 'commerce.order.shipped.v1');
    assert.equal(notification.correlation_id, journeyCorrelationId);
    assert.match(notification.body, /PG18-/);

    const shippedInbox = withSystemScope(a.organizationId, () => db.prepare(
      "SELECT status,event_id,aggregate_id,payload_json FROM integration_inbox WHERE organization_id=? AND consumer='commerce-order-shipped-v1.portal' AND dedupe_key=?"
    ).get(a.organizationId, shippedOutbox.event_key));
    assert.ok(shippedInbox, 'shipping notification must be recorded in the durable inbox');
    assert.equal(shippedInbox.status, 'processed');
    assert.equal(shippedInbox.event_id, shippedOutbox.event_key);
    assert.equal(shippedInbox.aggregate_id, a.orderId);

    const notificationEvent = withSystemScope(a.organizationId, () => db.prepare(
      "SELECT metadata_json FROM sc_customer_order_events WHERE organization_id=? AND order_id=? AND event_type='shipment_notification_created' ORDER BY created_at DESC,id DESC LIMIT 1"
    ).get(a.organizationId, a.orderId));
    assert.ok(notificationEvent);
    assert.equal(JSON.parse(notificationEvent.metadata_json).correlationId, journeyCorrelationId);

    const consumedReservation = withSystemScope(a.organizationId, () => db.prepare(
      "SELECT status FROM sc_stock_reservations WHERE organization_id=? AND reference_type='customer_order' AND reference_id=?"
    ).get(a.organizationId, a.orderId));
    assert.equal(consumedReservation.status, 'consumed');
    const consumptionLedger = withSystemScope(a.organizationId, () => db.prepare(
      "SELECT COUNT(*) AS n FROM sc_inventory_ledger WHERE organization_id=? AND reference_type='customer_order' AND reference_id=? AND entry_type='consumption'"
    ).get(a.organizationId, a.orderId));
    assert.equal(Number(consumptionLedger.n), 1);

    // Forced tenant RLS must hide tenant A's portal notification from tenant B
    // even when the query intentionally has no organization_id predicate.
    const tenantBNotifications = withSystemScope(b.organizationId, () =>
      db.prepare('SELECT id,organization_id FROM sc_customer_portal_notifications').all()
    );
    assert.equal(tenantBNotifications.length, 0);

    // Simulate broker redelivery after notification commit. The inbox must
    // suppress a second notification while allowing the outbox to settle.
    withSystemScope(a.organizationId, () => db.prepare(
      "UPDATE integration_outbox SET status='queued',delivered_at=NULL,updated_at=? WHERE id=? AND organization_id=?"
    ).run(new Date().toISOString(), shippedOutbox.id, a.organizationId));
    const redeliveredWorker = runWorker(a.organizationId);
    assert.equal(redeliveredWorker.report[0].outcomes.shipped[0].outcome, 'duplicate_suppressed');
    const portalAfterRedelivery = withSystemScope(a.organizationId, () =>
      supplyFlow.portalOrderDetails(portalSession.token, a.orderId)
    );
    assert.equal(portalAfterRedelivery.notifications.length, 1, 'duplicate shipped event must not duplicate the Portal notification');
  } finally {
    try { await admin.query('DROP TRIGGER IF EXISTS opscore_inbox_acceptance_fail_ack ON public.sc_customer_order_events'); } catch { /* preserve acceptance assertion */ }
    try { await admin.query('DROP FUNCTION IF EXISTS public.opscore_inbox_acceptance_fail_ack()'); } catch { /* preserve acceptance assertion */ }
    try { db.close(); } catch { /* preserve the acceptance assertion */ }
    await admin.end().catch(() => {});
  }
});

test('source gate remains free of hard postgres reject', () => {
  const source = require('node:fs').readFileSync(workerPath, 'utf8');
  assert.doesNotMatch(source, /OPSC_POSTGRES_INBOX_WORKER_NOT_IMPLEMENTED/);
  assert.match(source, /openDatabase/);
});
