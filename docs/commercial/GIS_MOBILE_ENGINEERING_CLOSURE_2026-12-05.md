# GIS & Mobile Engineering Closure Attestation

**Date:** 2026-12-05  
**Repository:** mosamiryamany-hub/opscore-platform  
**Merge evidence:** PR #667 squash-merged as `104b97ca749558adcccccda7fe46d8deb3de6c06` on `main`  
**Scope rule:** Engineering/CI closure is independent of store submission, iOS device acceptance, and commercial legal grant.

## 1. GIS — ENGINEERING CLOSED

**Status:** `CLOSED` (engineering, security, and CI evidence)

Included and treated as closed for product engineering:

- MapLibre GL JS (web) and MapLibre Native path on Android
- PostGIS backend, signed viewport APIs, tenant/sector/role isolation
- RLS and PostgreSQL/HTTP acceptance paths exercised in CI
- Dispatcher map browser acceptance path
- Native map screen bound to authorized GIS contracts

**Explicit non-claims (remain open / external):**

- iOS native map build and device acceptance
- Field acceptance on every device model
- Offline basemap packs, commercial street-map license grant
- Production Routing/Geocoding provider contracts not proven in-repo

Modern reference stack (industry practice, 2025–2026): PostGIS + vector tiles / MapLibre; enterprise mobile GIS separates **engineering readiness** from **MDM / store / offline ops** acceptance.

## 2. Android — ENGINEERING & CI CLOSED

**Status:** `CLOSED` (engineering and CI)

Included:

- React Native implementation, MapLibre Native integration
- Command / Mission / Map / Sync surfaces
- Login, QR, biometric hooks, offline queue and sync
- Android Preview APK and commercial-release workflow validation in CI
- Package / bundle presence checks

**Explicit non-claims (buyer or operator tracks):**

- Production upload keystore + **Play App Signing** (Google-managed app signing key; upload key separate) — required for Play distribution
- Target API policy for Play (operators must track current Play target SDK requirements at submit time)
- Closed testing track, production listing, privacy policy URL, store metadata
- Loss of production signing material is treated as a release-blocking operational risk

## 3. iOS — EXTERNAL ACCEPTANCE BLOCKED

**Status:** `EXTERNAL_ACCEPTANCE_BLOCKED`

Requires: macOS, Xcode, native build, installable signing, physical iPhone, Face ID/Touch ID and permission flows, map verification on device.

## 4. Licenses — EXTERNAL LEGAL REVIEW BLOCKED

**Status:** `EXTERNAL_LEGAL_REVIEW_BLOCKED`

Automated SBOM / inventory gates are not a commercial license grant. NOTICE, redistribution, hosting, and resale rights remain legal review.

## 5. Final decision

| Track | Decision |
|-------|----------|
| GIS web/backend/security engineering | **CLOSED** — do not reopen for store/iOS/legal gaps |
| Android engineering/CI | **CLOSED** — do not reopen for Play/signing gaps |
| Android Play production | **OPEN** — operator/buyer |
| iOS native + device | **OPEN** — external |
| Commercial license grant | **OPEN** — legal |

Platform-wide `commercialClosure` on the live web domain is a **separate** production-deploy attestation and is not asserted by this document.
