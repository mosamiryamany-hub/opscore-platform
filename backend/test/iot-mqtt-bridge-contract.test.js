'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('MQTT ingestion is TLS-only, authenticated and limited to one tenant observation topic', () => {
  const broker = read('infra/world-intelligence/iot/mosquitto.conf');
  const compose = read('infra/world-intelligence/iot/docker-compose.yml');
  const setup = read('infra/world-intelligence/iot/setup.sh');
  assert.match(broker, /listener 8883/);
  assert.match(broker, /allow_anonymous false/);
  assert.match(broker, /cafile \/mosquitto\/certs\/ca\.crt/);
  assert.match(broker, /certfile \/mosquitto\/certs\/server\.crt/);
  assert.match(broker, /keyfile \/mosquitto\/certs\/server\.key/);
  assert.match(broker, /password_file .*passwords/);
  assert.match(broker, /acl_file .*acl/);
  assert.doesNotMatch(compose, /ca\.key/);
  assert.match(compose, /8883:8883/);
  assert.doesNotMatch(compose, /1883:1883/);
  assert.match(setup, /opscore\/\[A-Za-z0-9_-\]\{1,128\}\/observations/);
  assert.match(setup, /MQTT_DEVICE_PASSWORD.*64/);
  assert.match(setup, /MQTT_DEVICE_PASSWORD.*MQTT_BRIDGE_PASSWORD/);
  assert.match(setup, /OPSC_IOT_API_ORIGIN/);
  assert.match(setup, /__Host-opscore_session/);
  execFileSync('bash', ['-n', path.join(root, 'infra/world-intelligence/iot/setup.sh')]);
  execFileSync('sh', ['-n', path.join(root, 'infra/world-intelligence/iot/bridge/bridge.sh')]);
});

test('MQTT bridge uses verified TLS, constrained event identifiers and tenant-scoped OpsCore writes', () => {
  const bridge = read('infra/world-intelligence/iot/bridge/bridge.sh');
  const sourceIdentity = bridge.indexOf('as $sourceEventId');
  const idempotencyBinding = bridge.indexOf('as $rawIdempotencyKey');
  const idempotencyUse = bridge.indexOf('idempotencyKey: ("mqtt-observation:" + $rawIdempotencyKey)');
  assert.ok(sourceIdentity > -1 && idempotencyBinding > sourceIdentity && idempotencyUse > idempotencyBinding);
  assert.match(bridge, /--cafile \/certs\/ca\.crt/);
  assert.match(bridge, /-h "\$MQTT_DOMAIN"/);
  assert.match(bridge, /-t "\$OPSC_IOT_TOPIC"/);
  assert.match(bridge, /\/api\/v1\/geofences\/dynamic-events/);
  assert.match(bridge, /Cookie: \$OPSC_IOT_SESSION_COOKIE/);
  assert.match(bridge, /Origin: \$API_ORIGIN/);
  assert.match(bridge, /Idempotency-Key: \$event_key/);
  assert.match(bridge, /sourceEventId != "null"/);
  assert.match(bridge, /idempotencyKey != "mqtt-observation:null"/);
  assert.match(bridge, /enqueue_event/);
  assert.match(bridge, /flush_pending/);
  assert.match(bridge, /flush_worker/);
  assert.match(bridge, /sleep 5/);
  assert.match(bridge, /CRITICAL: durable IoT spool write failed/);
  assert.match(bridge, /sha256sum/);
  assert.match(bridge, /next_sequence/);
  assert.match(bridge, /queue-warning/);
  assert.match(bridge, /delivery continues while disk monitoring alerts the operator/);
  assert.match(read('infra/world-intelligence/iot/README.md'), /receive-to-spool window/);
  assert.match(bridge, /OPSC_IOT_QUEUE_WARN_FILES/);
  assert.match(bridge, /mqtt-observation:\[A-Za-z0-9/);
  assert.doesNotMatch(bridge, /echo .*OPSC_IOT_SESSION_COOKIE/);
  assert.doesNotMatch(bridge, /echo .*\$payload/);
});

test('sensor alarm observations feed only the tenant-scoped geofence scenario signal', () => {
  const fabric = read('backend/src/operational-intelligence-fabric.js');
  const tests = read('backend/test/operational_intelligence_fabric.test.js');
  assert.match(fabric, /FROM dynamic_geofence_events e[\s\S]*WHERE e\.organization_id=\?/);
  assert.match(fabric, /sensorHazards/);
  assert.match(fabric, /geofenceAnomaly: geofenceAnomalies\.length > 0 \|\| sensorHazards\.length > 0/);
  assert.match(tests, /high-severity MQTT-ingested dynamic geofence alarms feed operational scenario detection/);
  assert.match(tests, /sensor-alarm-001/);
  assert.match(tests, /cleared\.detected\.geofenceAnomaly,false/);
});
