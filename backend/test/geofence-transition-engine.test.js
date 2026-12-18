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
  assert.equal(out.events[0].dwellMs,9000);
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
