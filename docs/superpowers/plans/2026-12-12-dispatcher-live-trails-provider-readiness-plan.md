# Implementation Plan — Dispatcher GPS Trail and Provider Readiness

Base: a79ece461d48fb8a826a882cc700975bc14d99a6
Branch: feat/dispatcher-live-trails-provider-readiness-20261212

1. Add failing contract and geometry-validation tests for trail rendering and Digital Twin coverage.
2. Implement strict GeoJSON allowlist validation and an opt-in MapLibre line/point source using the existing authenticated trail endpoint.
3. Add stale-response protection, off-by-default privacy behavior, and manual refresh handling.
4. Surface persisted foreground trail coverage in Digital Twin without implying sensor streaming.
5. State external integration blockers explicitly: road ETA, PSTN/SIP and IoT telemetry remain NOT CONNECTED absent real providers and credentials.
6. Run focused and full repository CI; inspect all results and do not merge on any failure, skip, or unresolved acceptance gate.
