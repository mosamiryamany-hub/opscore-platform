# Branch 178 — fix/neon-pitr-sequential-branch-capacity

- **Live head:** `3076045a029d05fe4832408900a2cd7c162d84f3` (inventory prefix matches)
- **Main:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/behind:** 2 / 578; **merge base:** `54023cd9ec46594a36c696e033c9f1a38a83dc6f`
- **Files (2):** `backend/scripts/collect-production-recovery-point.js`; `backend/test/production-recovery-point-collector.test.js`.

## Finding

The branch head is exactly the same full SHA as branch 180. Main already implements sequential reference-clone creation, inspection, cleanup, then recovery-clone creation, and its collector has since evolved with more checks. The branch's one-slot test/collector snapshot is not a stronger replacement.

**Classification:** `DUPLICATE` + `MAIN_STRONGER`.

**CI:** OpsCore CI and Vercel SUCCESS for the shared head. Local tests not run. No live Neon capacity or PITR guarantee is inferred.
