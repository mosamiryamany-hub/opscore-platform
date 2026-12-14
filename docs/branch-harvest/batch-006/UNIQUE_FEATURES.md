# Batch 006 — Unique features not fully on main

## BRANCH_UNIQUE_NOT_ON_MAIN (content not found on main under same paths)

1. **B6-F101-HOLD** — `docs/commercial/COMMERCIAL_HOLD_DECISION.md` and `backend/docs/verification/PRODUCTION_RUNTIME_ROLE_AUDIT.json` from branch 101. Pure documentation/audit artifacts; no runtime code.
2. **B6-F102-TRUST** — Version-pinned trust packs:
   - `docs/commercial/CLIENT_TRUST_PACK_v0.11.62.18.md`
   - `docs/commercial/CLIENT_TRUST_PACK_FINAL_v0.11.62.18.md`
   - `docs/security/OPSC_APP_SECURITY_DISPOSITION.md`
   Historical commercial packaging; supersession risk high vs current main closeout docs.

## PARTIALLY_ON_MAIN with residual branch value to review later

- **B6-F116-SUPPLY**: `backend/test/enterprise-supply-chain.test.js` is longer on branch (279 vs 256 lines). Core SQL 090/092 + web UI identical on main. **No cherry-pick in this batch** (docs-only mandate).
- Doc variants 101 residuals, 102 release scripts, 106/107/108 audits — historical; main generally advanced.

No BRANCH_COMPLETE_MAIN_INCOMPLETE product runtime feature was proven in this batch via blob comparison.
