'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('PostgreSQL geofence transition migration revokes default runtime grants before least-privilege grants', () => {
  const migration = fs.readFileSync(
    path.join(__dirname, '../sql/postgres/101_geofence_transition_persistence.sql'),
    'utf8'
  );
  assert.match(migration, /REVOKE ALL PRIVILEGES ON TABLE public\.geofence_transition_states FROM opscore_runtime/i);
  assert.match(migration, /REVOKE ALL PRIVILEGES ON TABLE public\.geofence_transition_events FROM opscore_runtime/i);
  assert.match(migration, /GRANT SELECT,INSERT,UPDATE ON public\.geofence_transition_states TO opscore_runtime/i);
  assert.match(migration, /GRANT SELECT,INSERT ON public\.geofence_transition_events TO opscore_runtime/i);
  assert.doesNotMatch(migration, /GRANT\s+[^;]*\b(?:UPDATE|DELETE|TRUNCATE)\b[^;]*ON public\.geofence_transition_events/i);
});
