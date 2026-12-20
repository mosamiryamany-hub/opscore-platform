# Fleet telemetry API contract

This subsystem stores fleet GPS events inside OpsCore's tenant-scoped database. It does not forward customer, worker, or vehicle coordinates to an external map or routing provider.

## Device registration

An owner/admin/manager registers a device against an active vehicle:

- `POST /api/v1/fleet/telemetry/devices`
- authenticated same-tenant session with admin scope
- `Idempotency-Key` required
- JSON: `{ "vehicleId": "...", "deviceCode": "...", "deviceType": "gps" }`

The response includes a random 256-bit `deviceToken` once. Store it in the device gateway's secret store. OpsCore stores only SHA-256 of the token. Duplicate device codes are rejected. A device can be revoked through `POST /api/v1/fleet/telemetry/devices/{id}/revoke`.

## Event ingestion

- `POST /api/v1/fleet/telemetry/events`
- authenticated same-tenant signed session with write scope
- headers: `X-OpsCore-Telemetry-Token` and `Idempotency-Key`
- JSON fields: `eventId`, `observedAt` (ISO-8601), `latitude`, `longitude`, `accuracyMeters`, optional `speedKph`, optional `headingDeg`

The event ID is unique per tenant. Replays with the same device and payload are idempotent; a changed payload or a different device reusing the event ID is rejected. Coordinates, accuracy, speed, heading and timestamps are range-checked. Events are linked by composite tenant/device/vehicle foreign keys and are visible only to managers or the courier currently assigned to that vehicle.

## Trust and limits

`sourceProvenance=registered_device_credential` proves only that the sender possessed a credential issued to a registered device. It does not prove GPS sensor authenticity, device integrity, or hardware attestation. Do not label this data cryptographically trusted GPS until an attestation-capable gateway is deployed and verified.

The PostgreSQL migration applies forced tenant RLS. The SQLite migration adds immutable-update protection to telemetry events. Retention is tenant-scoped on PostgreSQL and defaults to 30 days through `OPSC_FLEET_TELEMETRY_RETENTION_DAYS`; the owner/admin privacy purge records the result. This feature is not live until a real gateway is provisioned, its credential is delivered securely, and accepted events are observed from that device.
