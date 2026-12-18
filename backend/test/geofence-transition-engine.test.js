'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { reduceGeofenceTransition } = require('../src/geofence-transition-engine');

const base = { organizationId:'org-a', geofenceId:'fence-a', subjectId:'tech-a', config:{debounceSamples:2,debounceMs:1000,dwellMs:5000} };
const sample = (eventId, inside, observedAt) => ({eventId,inside,observedAt});

test('geofence transition requires consecutive samples and elapsed debounce', () => {
  let state = {};
  let out = reduceGeofenceTransition({...base,state,sample:sample('1',true,'2026-12-18T10:00:00.000Z')});
  state = out.state; assert.deepEqual(out.events, []);
  out = reduceGeofenceTransition({...base,state,sample:sample('2',true,'2026-12-18T10:00:00.500Z')});
  state = out.state; assert.deepEqual(out.events, []);
  out = reduceGeofenceTransition({...base,state,sample:sample('3',true,'2026-12-18T10:00:01.000Z')});
  state = out.state; assert.equal(out.events[0].type,'enter');
  assert.equal(state.inside,true);
});

test('geofence transition emits dwell once and exit with measured dwell duration', () => {
  let state = {};
  state = reduceGeofenceTransition({...base,state,sample:sample('1',true,'2026-12-18T10:00:00.000Z')}).state;
  state = reduceGeofenceTransition({...base,state,sample:sample('2',true,'2026-12-18T10:00:01.000Z')}).state;
  let out = reduceGeofenceTransition({...base,state,sample:sample('3',true,'2026-12-18T10:00:06.000Z')});
  state = out.state; assert.equal(out.events[0].type,'dwell');
  out = reduceGeofenceTransition({...base,state,sample:sample('4',true,'2026-12-18T10:00:07.000Z')});
  state = out.state; assert.deepEqual(out.events,[]);
  state = reduceGeofenceTransition({...base,state,sample:sample('5',false,'2026-12-18T10:00:08.000Z')}).state;
  out = reduceGeofenceTransition({...base,state,sample:sample('6',false,'2026-12-18T10:00:09.000Z')});
  assert.equal(out.events[0].type,'exit');
  assert.equal(out.events[0].dwellMs,8000);
});

test('geofence event replay is idempotent and out-of-order samples are rejected', () => {
  const first = reduceGeofenceTransition({...base,state:{},sample:sample('same',true,'2026-12-18T10:00:00.000Z')});
  const replay = reduceGeofenceTransition({...base,state:first.state,sample:sample('same',true,'2026-12-18T10:00:00.000Z')});
  assert.equal(replay.replayed,true);
  assert.deepEqual(replay.events,[]);
  assert.throws(() => reduceGeofenceTransition({...base,state:first.state,sample:sample('old',false,'2026-12-18T09:59:59.000Z')}),/GEOFENCE_SAMPLE_OUT_OF_ORDER/);
});

test('geofence transitions reject malformed configuration and sample identity', () => {
  assert.throws(() => reduceGeofenceTransition({...base,config:{debounceSamples:0},sample:sample('x',true,'2026-12-18T10:00:00Z')}),/GEOFENCE_TRANSITION_CONFIG_INVALID/);
  assert.throws(() => reduceGeofenceTransition({...base,sample:sample('',true,'2026-12-18T10:00:00Z')}),/GEOFENCE_SAMPLE_ID_INVALID/);
});


test('PostgreSQL 104 removes legacy single-column references and indexes tenant-composite FKs', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const sql = fs.readFileSync(path.resolve(__dirname, '../sql/postgres/104_geofence_transition_tenant_fk_indexes.sql'), 'utf8');
  for (const constraint of [
    'geofence_transition_states_geofence_id_fkey',
    'geofence_transition_states_subject_id_fkey',
    'geofence_transition_events_geofence_id_fkey',
    'geofence_transition_events_subject_id_fkey'
  ]) assert.match(sql, new RegExp('DROP CONSTRAINT IF EXISTS ' + constraint));
  assert.match(sql, /FOREIGN KEY \(organization_id, geofence_id\)\s+REFERENCES public\.geofences\(organization_id, id\)/);
  assert.match(sql, /FOREIGN KEY \(subject_id, organization_id\)\s+REFERENCES public\.memberships\(user_id, organization_id\)/);
  assert.match(sql, /idx_geofence_transition_states_subject_org\s+ON public\.geofence_transition_states\(subject_id, organization_id\)/);
  assert.match(sql, /idx_geofence_transition_events_subject_org\s+ON public\.geofence_transition_events\(subject_id, organization_id\)/);
  assert.match(sql.trim(), /^--[\s\S]*BEGIN;[\s\S]*COMMIT;$/);
});


test('Digital Twin PostgreSQL fixture includes the geofence transition relation queried by platformTwin', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const gate = fs.readFileSync(path.resolve(__dirname, '../scripts/twin-concurrency-postgis-gate.js'), 'utf8');
  assert.match(gate, /CREATE TEMP TABLE geofence_transition_events \(id text PRIMARY KEY, organization_id text NOT NULL, event_type text NOT NULL\)/);
});
