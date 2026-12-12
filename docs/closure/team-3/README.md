# Team 3 — mobile, clients and deployment closure

Scope owner: Team 3 (mobile, clients, deployment). This directory holds the evidence for the
Team 3 items only. It does not edit the authoritative closure ledger
(`docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`), the database files (Team 1), the
maps/integrations (Team 2) or the security and licensing policies (Team 4).

## What this evidence set proves

| Area | Evidence | Boundary |
| --- | --- | --- |
| Prior mobile implementation inventoried and reused | `01-prior-mobile-implementation-audit.md` | Reads `main` only; no rebuild |
| Reproducible install and byte-identical JS/asset bundles for Android, iOS and web | `02-reproducible-build-evidence.md`, `reproducible-build-evidence.json` | Hermes bytecode, signing and store builds are **not** claimed |
| Offline sessions, sync and network-loss behaviour | `03-offline-sync-and-network-loss.md` | Source and contract level only; physical interruption is `DEVICE_REQUIRED` |
| Device permissions, accessibility and compatibility | `04-native-permissions-accessibility-compatibility.md`, `native-acceptance-audit.json` | Static declarations and source conformance only |
| What production is actually running | `05-deployed-release-verification.md`, `deployed-release-identity.json` | Point-in-time; re-run the verifier to refresh |
| Buyer acceptance and delivery requirements | `06-buyer-acceptance-and-delivery.md` | No buyer acceptance is claimed |
| Blocked items, dependency, owner and next step | `07-blocked-dependency-register.md`, `team-3-item-status.json` | Items stay `BLOCKED`/`PARTIAL` until the named evidence exists |

## Reproduce everything in this directory

```bash
git clone https://github.com/mosamiryamany-hub/opscore-platform.git && cd opscore-platform
cd mobile && npm ci --ignore-scripts && npm run verify
node --test scripts/audit-native-acceptance.test.mjs scripts/reproducible-bundle.test.mjs
node scripts/audit-native-acceptance.mjs --out ../docs/closure/team-3/native-acceptance-audit.json
cd .. && node --test backend/test/verify-deployed-release.test.js
node scripts/verify-deployed-release.js --out docs/closure/team-3/deployed-release-identity.json
```

The two long-running proofs run in CI on every pull request that touches `mobile/**`:
`OpsCore Team 3 mobile and deployment acceptance` → `reproducible-build`. It installs the package
graph three times from the committed lockfile, compares the two clean installs file by file, then
exports each platform twice from a cleared cache and compares the bytes.

## Evidence identity

Every JSON file in this directory records the commit or the capture time it belongs to. A CI pass is
not deployment proof and a contract test is not device proof: those two substitutions are exactly
what the items below are waiting on.
