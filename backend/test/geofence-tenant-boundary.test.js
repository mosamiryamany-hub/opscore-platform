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

 
test('persisted transition events are tenant scoped, replay safe and emitted after debounce', () => {
  const f = fixture();
  try {
    const { store, db } = f;
    store.bootstrap({ orgName: 'Transition Tenant A', email: 'transition-a@geofence.test', password: 'Owner-strong-pass-2026' });
    const ownerA = store.login('transition-a@geofence.test', 'Owner-strong-pass-2026');
    const stamp = new Date().toISOString();
    db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)').run('org_transition_b', 'Transition Tenant B', stamp);
    db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('usr_transition_b', 'transition-b@geofence.test', hashPassword('Owner-strong-pass-2026'), 'active', stamp);
    db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('usr_transition_b', 'org_transition_b', 'owner', stamp);
    const ownerB = store.login('transition-b@geofence.test', 'Owner-strong-pass-2026');
    const geometry = { type:'Polygon', coordinates:[[[31.2,30.0],[31.3,30.0],[31.3,30.1],[31.2,30.1],[31.2,30.0]]] };
    const fence = store.createGeofence(ownerA, { name:'Transition zone', geometry });
    assert.throws(()=>store.createGeofence(ownerA,{name:'Invalid transition policy',geometry,transitionConfig:{enterBufferM:30,exitBufferM:10}}),/GEOFENCE_TRANSITION_CONFIG_INVALID/);
    assert.throws(()=>store.createGeofence(ownerA,{name:'Malformed transition policy',geometry,transitionConfig:[]}),/GEOFENCE_TRANSITION_CONFIG_INVALID/);
    const customFence=store.createGeofence(ownerA,{name:'Custom transition zone',geometry,transitionConfig:{enterBufferM:25,exitBufferM:40,debounceSamples:3,debounceMs:1500,dwellMs:10000,replayWindow:512}});
    assert.equal(customFence.transitionConfig.enterBufferM,25);
    assert.equal(store.listGeofences(ownerA).find(item=>item.id===customFence.id).transitionConfig.exitBufferM,40);

    const observe = (eventId, observedAt) => {
      const payload={geofenceId:fence.id,eventId,observedAt,longitude:31.25,latitude:30.05};
      return store.idempotentWrite(ownerA,'geofence_observation',eventId,payload,()=>store.recordGeofenceObservation(ownerA,payload)).payload;
    };
    assert.deepEqual(observe('sample-1','2026-12-18T10:00:00.000Z').events,[]);
    assert.deepEqual(observe('sample-2','2026-12-18T10:00:00.500Z').events,[]);
    const entered=observe('sample-3','2026-12-18T10:00:01.000Z');
    assert.equal(entered.events.length,1);
    assert.equal(entered.events[0].type,'enter');
    assert.equal(entered.state.inside,true);
    const replay=store.recordGeofenceObservation(ownerA,{geofenceId:fence.id,eventId:'sample-3',observedAt:'2026-12-18T10:00:01.000Z',longitude:31.25,latitude:30.05});
    assert.equal(replay.replayed,true);
    assert.deepEqual(replay.events,[]);
    const nearBoundary=store.recordGeofenceObservation(ownerA,{geofenceId:fence.id,eventId:'sample-near-inside',observedAt:'2026-12-18T10:00:01.100Z',longitude:31.20005,latitude:30.05});
    assert.equal(nearBoundary.rawInside,true);
    assert.equal(nearBoundary.inside,true);
    const justOutside=store.recordGeofenceObservation(ownerA,{geofenceId:fence.id,eventId:'sample-just-outside',observedAt:'2026-12-18T10:00:02.000Z',longitude:31.19995,latitude:30.05});
    assert.equal(justOutside.rawInside,false);
    assert.equal(justOutside.inside,true);
    store.recordGeofenceObservation(ownerA,{geofenceId:fence.id,eventId:'sample-far-outside-1',observedAt:'2026-12-18T10:00:03.000Z',longitude:31.1997,latitude:30.05});
    const exited=store.recordGeofenceObservation(ownerA,{geofenceId:fence.id,eventId:'sample-far-outside-2',observedAt:'2026-12-18T10:00:04.000Z',longitude:31.1997,latitude:30.05});
    assert.equal(exited.inside,false);
    assert.equal(exited.events.some(event=>event.type==='exit'),true);
    assert.throws(()=>db.prepare('INSERT INTO geofence_transition_states (organization_id,geofence_id,subject_id,state_json,state_sha256,version,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').run(ownerA.organizationId,fence.id,ownerB.userId,'{}','a'.repeat(64),1,stamp,stamp),/GEOFENCE_TRANSITION_TENANT_MEMBERSHIP_REQUIRED/);
    const eventsA=store.listGeofenceTransitionEvents(ownerA,{geofenceId:fence.id});
    assert.equal(eventsA.count,2);
    assert.deepEqual(eventsA.events.map(event=>event.event_type).sort(),['enter','exit']);
    const twin=store.platformTwin(ownerA,{persist:false});
    assert.equal(twin.counts.geofenceTransitions.enter,1);
    assert.equal(twin.counts.geofenceTransitions.exit,1);
    assert.equal(twin.signals.geofenceEnterEvents,1);
    assert.equal(twin.signals.geofenceExitEvents,1);
    const twinB=store.platformTwin(ownerB,{persist:false});
    assert.equal(twinB.counts.geofenceTransitions.enter,0);
    assert.equal(twinB.counts.geofenceTransitions.exit,0);

    db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)').run('usr_transition_member','transition-member@geofence.test',hashPassword('Member-strong-pass-2026'),'active',stamp);
    db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)').run('usr_transition_member',ownerA.organizationId,'member',stamp);
    const memberA=store.login('transition-member@geofence.test','Member-strong-pass-2026');
    assert.equal(store.listGeofenceTransitionEvents(memberA,{geofenceId:fence.id}).count,0);
    assert.throws(()=>store.listGeofenceTransitionEvents(memberA,{geofenceId:fence.id,subjectId:ownerA.userId}),/FORBIDDEN/);
    assert.throws(()=>store.listGeofenceTransitionEvents(ownerB,{geofenceId:fence.id}),/GEOFENCE_NOT_FOUND/);
    db.prepare('UPDATE geofence_transition_events SET payload_json=? WHERE id=?').run('{}',eventsA.events[0].id);
    assert.throws(()=>store.listGeofenceTransitionEvents(ownerA,{geofenceId:fence.id}),/GEOFENCE_TRANSITION_EVENT_HASH_MISMATCH/);
  } finally { close(f); }
});
