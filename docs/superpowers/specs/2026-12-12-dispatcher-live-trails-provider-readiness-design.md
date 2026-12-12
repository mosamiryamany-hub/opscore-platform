# Dispatcher GPS Trail and Provider Readiness — Design

Date: 2026-12-12

## Intent
Complete the existing foreground technician GPS trail path in the dispatcher map and surface the same persisted trail coverage in the Digital Twin room. Preserve tenant isolation, privacy-by-default, and evidence-first product claims.

## Current state
- The API already exposes tenant-scoped POST/GET trail routes and GeoJSON output.
- The mobile client records foreground-only GPS points.
- The Dispatcher Map renders appointment check-ins and tenant-scoped GIS viewport features, but did not render the technician trail GeoJSON.
- The Digital Twin room described continuous GPS/sensor limitations but did not show persisted trail coverage.
- Contact Center status already reports PSTN/SIP/WhatsApp/email as requiring adapters and credentials.
- No configured road-routing/ETA provider or physical sensor gateway was evidenced.

## Approaches
1. Duplicate trail APIs and storage: rejected because the existing API and persistence path already exist.
2. Render existing GeoJSON directly with no validation: rejected because it would expose unnecessary properties and trust arbitrary geometry.
3. Reuse the existing tenant-scoped endpoint, add a strict browser-side GeoJSON allowlist, opt-in map rendering, stale-response sequencing, and a factual Digital Twin coverage indicator: selected because it completes the missing application integration without widening the server's data boundary.

## Design
- Dispatcher Map adds an opt-in foreground GPS trail layer. It is off by default, uses the existing authenticated same-origin GeoJSON endpoint, and only displays Point/LineString geometry with a minimal property allowlist.
- Invalid coordinates, unsupported geometry, missing technician IDs, and oversized payloads are discarded. Turning the layer off invalidates pending responses and clears rendered data.
- Digital Twin adds a persisted trail count/feature coverage tile, refreshed with the room. It does not describe this as a live sensor stream.
- The map explicitly states that road routing/ETA is NOT CONNECTED. The Digital Twin boundary explicitly states that SCADA/IoT telemetry and PSTN telephony are NOT CONNECTED pending real provider configuration and acceptance tests.
- No vendor credentials, endpoints, sample telemetry, synthetic routes, or production claims are invented.

## Constraints and non-goals
- No changes to signed tenant-context route manifests or migration numbering.
- No new route or database schema is needed.
- This change does not implement PSTN/SIP, WhatsApp/email provider adapters, road routing/ETA, SCADA/IoT ingestion, or physical-world 3D synchronization. Those require customer-selected providers, credentials, contracts, data, and provider-specific live acceptance evidence.

## Acceptance
- Existing tenant-scoped trail API is used without bypassing authorization.
- Trail rendering is opt-in and has no synthetic fallback.
- Client validation strips all properties except technicianId and pointCount.
- Invalid geometry and out-of-range coordinates are not rendered.
- Digital Twin reports persisted foreground trail coverage and states the sensor/telephony/ETA boundaries honestly.
- CI and the focused test suite pass on the PR head before merge.
