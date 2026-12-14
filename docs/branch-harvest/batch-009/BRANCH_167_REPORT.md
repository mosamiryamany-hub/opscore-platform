# Branch 167 — feat/restore-owner-acl-proof

- **Live head:** `63cb047c98551fed7c2148edcdf74f4facc52bee` (inventory prefix matches)
- **Main:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/behind:** 2 / 144; **merge base:** `cf72706b370da4653b24e95abfdb1cc7d86998ea`
- **Files (13):** `.github/workflows/digital-twin-postgres-live.yml`; `POSTGRES_PARITY_RESULT.json`; `PRE_INFRASTRUCTURE_READINESS.json`; release component/file SHA manifests; sales package manifest; pre-infra/Red Team/i18n/release evidence JSON; `backend/scripts/backup-postgres-encrypted.js`; `backend/test/postgres-restore-owner-acl.test.js`.

## Finding

The branch's owner/ACL restore test blob is identical to main (`c45bea8415fb6f03c2036487c9682a632612ca79`). Main backup script is longer and already contains `OPSC_BACKUP_ACL_MODE=preserve` with preserved ownership/GRANT/REVOKE flags; branch script is shorter/older. The two added docs merely trigger acceptance workflows. Generated parity/readiness/release artifacts are snapshots and must not be used to overwrite current main evidence.

**Classification:** `FULLY_ON_MAIN` for owner/ACL test capability; `MAIN_STRONGER` for backup implementation; docs `NO_ADDITIONAL_VALUE`.

**CI:** offhost S3 protocol, S3-S5, DR acceptance, OpsCore CI, Security and CodeQL SUCCESS; Vercel FAILURE. **Local tests:** not run. No real production restore is claimed by this harvest.