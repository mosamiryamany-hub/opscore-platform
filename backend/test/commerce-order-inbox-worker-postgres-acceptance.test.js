'use strict';
/**
 * Live PostgreSQL acceptance for the commerce order inbox worker.
 * Requires a real OPSC_DATABASE_URL / DATABASE_URL. Never treats SQLite as PostgreSQL.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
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

test('postgres worker --once consumes real tenant-scoped outbox events and suppresses redelivery', { skip: skipReason }, () => {
  const config = require('../src/config');
  const { openDatabase } = require('../src/db-open');
  const { runWithRequest } = require('../src/pg-database-sync');
  const { Store } = require('../src/store');
  const { EnterpriseSupplyChain } = require('../src/enterprise-supply-chain');

  const opened = openDatabase({ ...config, databaseEngine: 'postgres', databaseUrl: url });
  assert.equal(opened.engine, 'postgres');
  assert.equal(opened.postgresRuntimeWired, true);
  const db = opened.db;
  const store = new Store(db, { ...config, storageProvider: 'local' });
  const tenants = [
    { organizationId: 'acceptance-' + crypto.randomUUID(), suffix: 'A' },
    { organizationId: 'acceptance-' + crypto.randomUUID(), suffix: 'B' }
  ];

  function withSystemScope(organizationId, fn) {
    return runWithRequest(() => {
      db.setSession({
        tenantId: organizationId,
        userId: 'system-inbox-acceptance',
        sessionId: 'inbox-acceptance:' + organizationId,
        accessMode: 'system'
      });
      return fn();
    });
  }

  function seedTenant(tenant) {
    return withSystemScope(tenant.organizationId, () => {
      const now = new Date().toISOString();
      const org = tenant.organizationId;
      const userId = 'owner-' + tenant.suffix + '-' + crypto.randomUUID();
      const customerId = 'customer-' + tenant.suffix + '-' + crypto.randomUUID();
      const siteId = 'site-' + tenant.suffix + '-' + crypto.randomUUID();
      db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)')
        .run(org, 'Inbox Acceptance ' + tenant.suffix, now);
      db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)')
        .run(userId, userId + '@acceptance.invalid', 'not-a-login-hash', 'active', now);
      db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)')
        .run(userId, org, 'owner', now);
      db.prepare('INSERT INTO customers (id,organization_id,name,email,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
        .run(customerId, org, 'Acceptance Buyer ' + tenant.suffix, customerId + '@acceptance.invalid', 'active', now, now);
      db.prepare('INSERT INTO sites (id,organization_id,name,customer_id,created_at,updated_at) VALUES (?,?,?,?,?,?)')
        .run(siteId, org, 'Acceptance Site ' + tenant.suffix, customerId, now, now);

      const admin = { organizationId: org, userId, role: 'admin', sessionId: 'session-' + tenant.suffix, source: 'acceptance' };
      const ctx = { organizationId: org, userId, role: 'owner', sessionId: 'session-' + tenant.suffix, source: 'api' };
      store.assignOrganizationSector(admin, { sectorCode: 'manufacturing_industrial' });
      store.assignOrganizationSectorSite(admin, { sectorCode: 'manufacturing_industrial', siteId });
      store.grantMembershipSectorSite(admin, {
        userId, sectorCode: 'manufacturing_industrial', siteId: null, reason: 'PostgreSQL inbox acceptance'
      });
      store.grantMembershipSectorSite(admin, {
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
      const order = supply.createOrder(ctx, {
        customerId,
        orderNumber: 'SO-' + tenant.suffix + '-' + crypto.randomUUID().slice(0, 8),
        currency: 'USD',
        lines: [{ itemId: item.id, quantity: 2 }]
      });
      const outbox = db.prepare(
        "SELECT id,event_key,event_type,aggregate_id,payload_json,status FROM integration_outbox WHERE organization_id=? AND aggregate_id=? AND event_type='commerce.order.submitted.v1'"
      ).get(org, order.id);
      assert.ok(outbox, 'order creation must write a real commerce.order.submitted.v1 outbox event');
      const envelope = JSON.parse(outbox.payload_json);
      assert.equal(envelope.tenantId, org);
      assert.equal(envelope.aggregateId, order.id);
      return { organizationId: org, orderId: order.id, outboxId: outbox.id, eventId: outbox.event_key, correlationId: envelope.correlationId };
    });
  }

  function readTenant(tenant) {
    return withSystemScope(tenant.organizationId, () => {
      const order = db.prepare('SELECT status FROM sc_customer_orders WHERE id=? AND organization_id=?')
        .get(tenant.orderId, tenant.organizationId);
      const outbox = db.prepare('SELECT status,delivered_at FROM integration_outbox WHERE id=? AND organization_id=?')
        .get(tenant.outboxId, tenant.organizationId);
      const inbox = db.prepare('SELECT status,attempts,event_id,aggregate_id FROM integration_inbox WHERE organization_id=? AND dedupe_key=?')
        .get(tenant.organizationId, tenant.eventId);
      const acknowledgements = db.prepare(
        "SELECT COUNT(*) AS n FROM sc_customer_order_events WHERE organization_id=? AND order_id=? AND event_type='order_acknowledged'"
      ).get(tenant.organizationId, tenant.orderId);
      return { order, outbox, inbox, acknowledgements: Number(acknowledgements.n) };
    });
  }

  try {
    const server = withSystemScope(tenants[0].organizationId, () => db.prepare(
      "SELECT current_setting('server_version') AS server_version, current_database() AS database_name"
    ).get());
    assert.match(String(server.server_version), /^18\./, 'acceptance server must be PostgreSQL 18');

    const a = seedTenant(tenants[0]);
    const b = seedTenant(tenants[1]);
    Object.assign(tenants[0], a);
    Object.assign(tenants[1], b);

    const first = runWorker(a.organizationId);
    assert.equal(first.report.length, 1);
    assert.equal(first.report[0].organizationId, a.organizationId);
    assert.equal(first.report[0].outcomes[0].outcome, 'processed');

    const aAfter = readTenant(a);
    const bAfter = readTenant(b);
    assert.equal(aAfter.order.status, 'accepted');
    assert.equal(aAfter.outbox.status, 'delivered');
    assert.ok(aAfter.outbox.delivered_at);
    assert.equal(aAfter.inbox.status, 'processed');
    assert.equal(aAfter.inbox.event_id, a.eventId);
    assert.equal(aAfter.inbox.aggregate_id, a.orderId);
    assert.equal(aAfter.acknowledgements, 1);
    assert.equal(bAfter.order.status, 'submitted', 'worker scoped to tenant A must not mutate tenant B');
    assert.equal(bAfter.outbox.status, 'queued');
    assert.equal(bAfter.inbox, null);
    assert.equal(bAfter.acknowledgements, 0);

    // Simulate broker redelivery after the business transaction committed.
    withSystemScope(a.organizationId, () => {
      db.prepare("UPDATE integration_outbox SET status='queued',delivered_at=NULL WHERE id=? AND organization_id=?")
        .run(a.outboxId, a.organizationId);
    });
    const duplicate = runWorker(a.organizationId);
    assert.equal(duplicate.report[0].outcomes[0].outcome, 'duplicate_suppressed');
    assert.equal(readTenant(a).acknowledgements, 1, 'redelivery must not acknowledge the order twice');

    const second = runWorker(b.organizationId);
    assert.equal(second.report[0].outcomes[0].outcome, 'processed');
    const bFinal = readTenant(b);
    assert.equal(bFinal.order.status, 'accepted');
    assert.equal(bFinal.outbox.status, 'delivered');
    assert.equal(bFinal.inbox.status, 'processed');
    assert.equal(bFinal.acknowledgements, 1);
  } finally {
    try { db.close(); } catch { /* preserve the acceptance assertion */ }
  }
});

test('source gate remains free of hard postgres reject', () => {
  const source = require('node:fs').readFileSync(workerPath, 'utf8');
  assert.doesNotMatch(source, /OPSC_POSTGRES_INBOX_WORKER_NOT_IMPLEMENTED/);
  assert.match(source, /openDatabase/);
});
