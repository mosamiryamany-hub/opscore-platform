'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { Store } = require('../src/store');
const config = require('../src/config');
const { hashPassword } = require('../src/security');
const { tmpDbPath, cleanup } = require('./helpers');
const {
  SCHEMA_VERSION,
  ENTITY_TYPES,
  RELATIONSHIP_TYPES
} = require('../src/world-model-operational-phase3');

function seedOrg(store, db, label, { bootstrap = false, orgId, userId } = {}) {
  const stamp = new Date().toISOString();
  let bootOrgId = orgId;
  let bootUserId = userId;
  if (bootstrap) {
    const boot = store.bootstrap({
      orgName: `World ${label}`,
      email: `world-${label}@example.test`,
      password: 'long-secure-test-password'
    });
    bootOrgId = boot.orgId;
    bootUserId = boot.userId;
  } else {
    bootOrgId = bootOrgId || `org_world_${label}`;
    bootUserId = bootUserId || `usr_world_${label}`;
    db.prepare('INSERT INTO organizations(id,name,created_at) VALUES(?,?,?)').run(bootOrgId, `World ${label}`, stamp);
    db.prepare('INSERT INTO users(id,email,password_hash,status,created_at) VALUES(?,?,?,?,?)')
      .run(bootUserId, `world-${label}@example.test`, hashPassword('another-long-secure-password'), 'active', stamp);
    db.prepare('INSERT INTO memberships(user_id,organization_id,role,created_at) VALUES(?,?,?,?)')
      .run(bootUserId, bootOrgId, 'owner', stamp);
  }
  const ctx = { organizationId: bootOrgId, userId: bootUserId, role: 'owner' };
  db.prepare(
    'INSERT INTO customers(id,organization_id,name,status,created_at,updated_at) VALUES(?,?,?,?,?,?)'
  ).run(`cust_${label}`, bootOrgId, `Customer ${label}`, 'active', stamp, stamp);
  db.prepare(
    'INSERT INTO sites(id,organization_id,customer_id,name,latitude,longitude,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)'
  ).run(`site_${label}`, bootOrgId, `cust_${label}`, `Site ${label}`, 31.2, 30.0, stamp, stamp);
  db.prepare(
    'INSERT INTO assets(id,organization_id,name,asset_type,status,site_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)'
  ).run(`asset_${label}`, bootOrgId, `Pump ${label}`, 'pump', 'active', `site_${label}`, stamp, stamp);
  db.prepare(
    'INSERT INTO work_orders(id,organization_id,number,title,description,status,priority,customer_id,site_id,assigned_to,asset_id,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
  ).run(
    `wo_${label}`, bootOrgId, `WO-${label}`, 'Inspect pump', '', 'open', 'high',
    `cust_${label}`, `site_${label}`, bootUserId, `asset_${label}`, bootUserId, stamp, stamp
  );
  db.prepare(
    'INSERT INTO appointments(id,organization_id,work_order_id,technician_id,start_at,end_at,status,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)'
  ).run(
    `appt_${label}`, bootOrgId, `wo_${label}`, bootUserId,
    '2026-12-19T11:00:00.000Z', '2026-12-19T12:00:00.000Z', 'scheduled', bootUserId, stamp, stamp
  );
  try {
    db.prepare(
      'INSERT INTO activity_log(id,organization_id,actor_user_id,entity_type,entity_id,event_type,message,metadata_json,created_at) VALUES(?,?,?,?,?,?,?,?,?)'
    ).run(`act_${label}`, bootOrgId, bootUserId, 'asset', `asset_${label}`, 'status_changed', 'Asset inspected', '{}', stamp);
  } catch {
    /* optional */
  }
  return { orgId: bootOrgId, userId: bootUserId, ctx, stamp };
}

test('entity catalog exposes Phase 3 types and relationships', () => {
  assert.ok(ENTITY_TYPES.includes('warehouse'));
  assert.ok(ENTITY_TYPES.includes('order'));
  assert.ok(ENTITY_TYPES.includes('risk'));
  assert.ok(RELATIONSHIP_TYPES.includes('asset_located_at_site'));
  assert.ok(RELATIONSHIP_TYPES.includes('shipment_fulfills_order'));
  assert.equal(SCHEMA_VERSION, 'opscore.world-model.operational.v3');
});

test('operational graph builds FK relationships with unified state and tenant isolation', () => {
  const dbPath = tmpDbPath('world-model-p3-graph');
  let db;
  try {
    db = openDb(dbPath);
    const store = new Store(db, { ...config, sqlitePath: dbPath });
    const a = seedOrg(store, db, 'a', { bootstrap: true });
    const b = seedOrg(store, db, 'b', { bootstrap: false });

    const graphA = store.worldModelOperationalGraph(a.ctx, { limit: 50 });
    assert.equal(graphA.schemaVersion, SCHEMA_VERSION);
    assert.equal(graphA.organizationId, a.orgId);
    assert.ok(graphA.nodes.some((n) => n.id === 'asset:asset_a'));
    assert.ok(graphA.nodes.some((n) => n.id === 'work_order:wo_a'));
    assert.ok(graphA.edges.some((e) => e.type === 'asset_located_at_site'));
    assert.ok(graphA.edges.some((e) => e.type === 'work_order_on_asset'));
    assert.ok(graphA.edges.some((e) => e.type === 'work_order_assigned_to_technician'));
    const assetNode = graphA.nodes.find((n) => n.id === 'asset:asset_a');
    assert.equal(assetNode.state.sourceOfTruth, 'assets');
    assert.equal(assetNode.state.currentState, 'active');
    assert.equal(graphA.nodes.some((n) => n.id === 'asset:asset_b'), false);

    const graphB = store.worldModelOperationalGraph(b.ctx, { limit: 50 });
    assert.ok(graphB.nodes.some((n) => n.id === 'asset:asset_b'));
    assert.equal(graphB.nodes.some((n) => n.id === 'asset:asset_a'), false);

    const edgeIds = graphA.edges.map((e) => e.id);
    assert.equal(edgeIds.length, new Set(edgeIds).size);
  } finally {
    try { db?.close(); } catch {}
    cleanup(require('node:fs'), dbPath);
  }
});

test('entity state returns source-of-truth snapshot without cross-tenant leakage', () => {
  const dbPath = tmpDbPath('world-model-p3-state');
  let db;
  try {
    db = openDb(dbPath);
    const store = new Store(db, { ...config, sqlitePath: dbPath });
    const a = seedOrg(store, db, 's', { bootstrap: true });
    const b = seedOrg(store, db, 't', { bootstrap: false });
    const state = store.worldModelEntityState(a.ctx, { entityType: 'asset', entityId: 'asset_s' });
    assert.equal(state.entity.id, 'asset:asset_s');
    assert.equal(state.state.sourceOfTruth, 'assets');
    assert.equal(state.organizationId, a.orgId);
    assert.throws(
      () => store.worldModelEntityState(a.ctx, { entityType: 'asset', entityId: 'asset_t' }),
      /WORLD_MODEL_ENTITY_NOT_FOUND/
    );
    const stateB = store.worldModelEntityState(b.ctx, { entityType: 'work_order', entityId: 'wo_t' });
    assert.equal(stateB.entity.id, 'work_order:wo_t');
  } finally {
    try { db?.close(); } catch {}
    cleanup(require('node:fs'), dbPath);
  }
});

test('impact analysis walks relationships from a failed asset seed', () => {
  const dbPath = tmpDbPath('world-model-p3-impact');
  let db;
  try {
    db = openDb(dbPath);
    const store = new Store(db, { ...config, sqlitePath: dbPath });
    const a = seedOrg(store, db, 'i', { bootstrap: true });
    const impact = store.worldModelImpactAnalysis(a.ctx, {
      seedType: 'asset',
      seedId: 'asset_i',
      depth: 3,
      limit: 50
    });
    assert.equal(impact.seed.id, 'asset:asset_i');
    assert.ok(impact.impactedCount >= 1);
    assert.ok(impact.impacted.some((n) => n.id === 'site:site_i' || n.id === 'work_order:wo_i'));
  } finally {
    try { db?.close(); } catch {}
    cleanup(require('node:fs'), dbPath);
  }
});

test('event correlation clusters activity without rewriting outbox', () => {
  const dbPath = tmpDbPath('world-model-p3-events');
  let db;
  try {
    db = openDb(dbPath);
    const store = new Store(db, { ...config, sqlitePath: dbPath });
    const a = seedOrg(store, db, 'e', { bootstrap: true });
    const correlated = store.worldModelCorrelateEvents(a.ctx, { limit: 20 });
    assert.equal(correlated.organizationId, a.orgId);
    assert.ok(Array.isArray(correlated.clusters));
    assert.match(correlated.semantics, /not statistical causality/i);
    assert.match(correlated.idempotencyNote, /never rewrites/i);
  } finally {
    try { db?.close(); } catch {}
    cleanup(require('node:fs'), dbPath);
  }
});

test('map bridge returns coordinate-bearing operational records for Phase 2 projection', () => {
  const dbPath = tmpDbPath('world-model-p3-map');
  let db;
  try {
    db = openDb(dbPath);
    const store = new Store(db, { ...config, sqlitePath: dbPath });
    const a = seedOrg(store, db, 'm', { bootstrap: true });
    const bridge = store.worldModelMapBridge(a.ctx, { limit: 50 });
    assert.equal(bridge.counts.sites, 1);
    assert.equal(bridge.sites[0].latitude, 31.2);
    assert.equal(bridge.counts.assets, 1);
    assert.equal(bridge.counts.workOrders, 1);
    assert.equal(bridge.workOrders[0].id, 'wo_m');
  } finally {
    try { db?.close(); } catch {}
    cleanup(require('node:fs'), dbPath);
  }
});

test('legacy worldModelGraph remains callable and phase3 opt-in returns operational schema', () => {
  const dbPath = tmpDbPath('world-model-p3-compat');
  let db;
  try {
    db = openDb(dbPath);
    const store = new Store(db, { ...config, sqlitePath: dbPath });
    const a = seedOrg(store, db, 'c', { bootstrap: true });
    const legacy = store.worldModelGraph(a.ctx, { limit: 20 });
    assert.ok(legacy.nodes);
    assert.ok(legacy.edges);
    const operational = store.worldModelGraph(a.ctx, { limit: 20, phase: 3 });
    assert.equal(operational.schemaVersion, SCHEMA_VERSION);
    assert.ok(operational.nodes.some((n) => n.state));
  } finally {
    try { db?.close(); } catch {}
    cleanup(require('node:fs'), dbPath);
  }
});

test('graph truncation reports bounded response', () => {
  const dbPath = tmpDbPath('world-model-p3-trunc');
  let db;
  try {
    db = openDb(dbPath);
    const store = new Store(db, { ...config, sqlitePath: dbPath });
    const a = seedOrg(store, db, 'z', { bootstrap: true });
    for (let i = 0; i < 5; i += 1) {
      db.prepare(
        'INSERT INTO assets(id,organization_id,name,asset_type,status,site_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)'
      ).run(`asset_z_${i}`, a.orgId, `Pump ${i}`, 'pump', 'active', 'site_z', a.stamp, a.stamp);
    }
    const limited = store.worldModelOperationalGraph(a.ctx, { limit: 1 });
    assert.equal(limited.truncated, true);
  } finally {
    try { db?.close(); } catch {}
    cleanup(require('node:fs'), dbPath);
  }
});
