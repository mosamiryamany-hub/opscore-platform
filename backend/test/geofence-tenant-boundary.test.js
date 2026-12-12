'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openDb } = require('../src/db');
const { Store } = require('../src/store');
const { hashPassword } = require('../src/security');

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-geofence-tenant-'));
  const db = openDb(path.join(dir, 'test.sqlite'));
  return { dir, db, store: new Store(db, { sessionTtlHours: 24 }) };
}
function close(f) {
  try { f.db.close(); } catch {}
  fs.rmSync(f.dir, { recursive: true, force: true });
}

test('geofence persistence, evaluation and assignment remain isolated by organization', () => {
  const f = fixture();
  try {
    const { store, db } = f;
    store.bootstrap({ orgName: 'Geofence Tenant A', email: 'owner-a@geofence.test', password: 'Owner-strong-pass-2026' });
    const ownerA = store.login('owner-a@geofence.test', 'Owner-strong-pass-2026');
    const stamp = new Date().toISOString();
    db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)').run('org_geofence_b', 'Geofence Tenant B', stamp);
    db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run(
      'usr_geofence_b', 'owner-b@geofence.test', hashPassword('Owner-strong-pass-2026'), 'active', stamp
    );
    db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run(
      'usr_geofence_b', 'org_geofence_b', 'owner', stamp
    );
    const ownerB = store.login('owner-b@geofence.test', 'Owner-strong-pass-2026');

    const geometry = { type: 'Polygon', coordinates: [[[31.2,30.0],[31.3,30.0],[31.3,30.1],[31.2,30.1],[31.2,30.0]]] };
    const fence = store.createGeofence(ownerA, { name: 'Tenant A service zone', geometry });
    assert.equal(fence.organizationId, ownerA.organizationId);
    assert.match(fence.geometrySha256, /^[a-f0-9]{64}$/);
    assert.equal(store.evaluateGeofences(ownerA, { longitude:31.25, latitude:30.05 }).insideAny, true);
    assert.equal(store.evaluateGeofences(ownerA, { longitude:31.5, latitude:30.5 }).insideAny, false);

    const assigned = store.assignTechnicianToGeofence(ownerA, {
      geofenceId: fence.id, technicianId: ownerA.userId
    });
    assert.equal(assigned.length, 1);
    assert.equal(assigned[0].id, fence.id);
    assert.equal(assigned[0].geometry.type, 'Polygon');
    assert.deepEqual(store.listTechnicianGeofences(ownerA, ownerA.userId).map(row => row.id), [fence.id]);

    assert.deepEqual(store.listGeofences(ownerB), []);
    const foreignEvaluation = store.evaluateGeofences(ownerB, { longitude:31.25, latitude:30.05 });
    assert.equal(foreignEvaluation.organizationId, ownerB.organizationId);
    assert.deepEqual(foreignEvaluation.matches, []);
    assert.throws(() => store.assignTechnicianToGeofence(ownerB, {
      geofenceId: fence.id, technicianId: ownerB.userId
    }), /GEOFENCE_NOT_FOUND/);
    assert.throws(() => store.evaluateGeofences(ownerA, { longitude:181, latitude:30 }), /GEOFENCE_POINT_INVALID/);
    assert.throws(() => store.createGeofence(ownerA, {
      name: 'Invalid bow tie',
      geometry: { type:'Polygon', coordinates:[[[0,0],[4,4],[0,4],[4,0],[0,0]]] }
    }), /GEOFENCE_RING_SELF_INTERSECTION/);
  } finally { close(f); }
});
