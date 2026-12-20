# OpsCore IoT / SCADA MQTT bridge

This bridge accepts normalized OGC SensorThings-style Observation messages over MQTT/TLS and maps only alarm transitions (`hazard`, `restriction`, `clear`) into OpsCore's existing tenant-scoped dynamic geofence event API. Those active high/critical events are included in the operational-fabric signal set and the `geofence-anomalies` scenario detector. It does not auto-execute remediation: existing OpsCore approval/guardrail workflows remain authoritative.

## Setup

1. Copy `.env.example` to `.env`, set one tenant-specific topic, API origin, two unique MQTT credentials, and a dedicated service-account session cookie. Use a service account bound to exactly one tenant with only the role/scope needed to write dynamic geofence events. Do not use a human owner's interactive session. The bridge must be deployed once per tenant/service account.
2. Generate two independent 64-hex secrets (`openssl rand -hex 32` twice), and copy `.env.example` to `.env` with a single tenant topic `opscore/<tenant-id>/observations`, HTTPS OpsCore API origin and a dedicated tenant service-account session cookie. Run `sudo ./setup.sh`. It creates a local CA and hostname-bound TLS server certificate, broker password database, and topic ACL. Distribute `certs/ca.crt` to authorized devices; keep `certs/ca.key` offline and never mount it into the broker.
3. Start with `docker compose up -d --build`. Only MQTT/TLS port 8883 is exposed. Device credentials are write-only for the configured tenant topic; the bridge identity is read-only.
4. Publish one JSON SensorThings-style observation to the configured topic. Required mapped values: eventType (`hazard`, `restriction`, or `clear`), severity, latitude/longitude (or GeoJSON FeatureOfInterest coordinates), radiusM, reason, expiresAt, and a stable `@iot.id`/messageId. For a `clear`, set `result.clearOfSourceEventId` to the original hazard's sourceEventId and use a new `@iot.id` for idempotency.
5. Verify the event through OpsCore's dynamic geofence read/evaluation endpoints and inspect `/api/v1/autopilot/evidence-center` / operational fabric signals. Confirm `sensorHazards` and `detected.geofenceAnomaly` for active high/critical alarms. Clear/expired events must no longer trigger the signal.

## Security / limits

- The session cookie binds every API write to one OpsCore tenant. The MQTT topic string is not treated as tenant authorization; the session is the tenant boundary. Never reuse a session across tenants.
- Session cookies expire. Rotate the dedicated service session through the approved authentication flow and restart the bridge. The bridge never logs the cookie or observation body.
- The gateway only maps spatial alarm events; it does not ingest arbitrary SCADA commands, write PLC registers, or actuate equipment. No control-plane write/actuation is exposed.
- Sensor values and event coordinates are not sent to map tile providers. MQTT/TLS, API session, tenant isolation, idempotency, geofence validation and scenario detection require acceptance testing before production use.
- This repo contains no physical device credentials or live SCADA endpoint. The broker and adapter are deployable infrastructure, but actual source connectivity is not certified until an owner-authorized device publishes real test observations.
