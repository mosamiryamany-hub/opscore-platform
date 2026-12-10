# OPSCORE BACKUP / B2 - FINAL REPORT (measurement only)

main SHA: a4ecd9a4551dd9fd61662ec81c1bfdd96834ebf5
Evidence head (PR #796): 922c5f41800cae4e7423c56b2880f86d0d5fc612
Measured at (UTC): 2026-12-10T07:58:47Z / 08:00:33Z
Environment: GitHub-hosted ubuntu-24.04 with real Docker and systemd (ISOLATED, not Production)

## Executed and verified
- Backup encryption/integrity contract tests executed in CI (run 48105912307, step "Run source-level scheduler and recovery contract checks" = success).
- Off-host S3 protocol acceptance script present and exercised against a local S3-compatible endpoint (run 48105912334 = success, no artifacts emitted).

## NOT executed (blocked, no evidence claimed)
- Any new write to Backblaze B2 (probe or paired bundle).
- Proof that remote storage is Backblaze B2 for a new object.
- Versioning / Object Lock / Retention mode and expiry verification.
- Download + decrypt + SHA-256 readback from B2.
- Restore from a B2-resident bundle into a clean isolated environment.

## Blocker (exact)
The owner rule requires the literal strings I_AUTHORIZE_ONE_B2_PROBE_WRITE and I_AUTHORIZE_ONE_PAIRED_BUNDLE_WRITE. Neither was received in this order. The workflow gates confirm this: steps "Install checksum-pinned rclone for explicit B2 qualification" and "Run paired-bundle upload, remote readback and restore against Backblaze B2" show conclusion = skipped in run 48105912307.

## Available but unused credentials (names only)
OPSC_B2_APPLICATION_KEY, OPSC_B2_APPLICATION_KEY_ID, OPSC_B2_BUCKET, OPSC_B2_ENDPOINT, OPSC_B2_REGION, OPSC_BACKUP_B2_* (9 names), OPSC_BACKUP_ENCRYPTION_KEY. Scope of the B2 key was previously flagged as over-broad and is still unremediated.

## Status
Section 4 items that require an off-site B2 cycle: BLOCKED (unchanged).
