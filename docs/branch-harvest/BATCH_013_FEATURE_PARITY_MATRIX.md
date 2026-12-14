# Batch 013 — Feature Parity Matrix (245–258)

Reference: `main` at `7124c7992e77a95e8ee3d20df51f1be61e7bd766`.

| Branch | Feature / layer | Present on branch | Current main comparison | Evidence gap | Feature decision |
|---|---|---|---|---|---|
| 245 | GitHub OIDC request-host validation | Exact allowlist for 3 named hosts + tests/workflow | Main uses constrained subdomain matching and allows push/workflow_dispatch | Official runner host inventory + regional compatibility test | UNIQUE_PARTIAL security candidate; review before port |
| 246 | Encrypted backup/restore, PITR, B2/WORM evidence | 124 relevant paths compared: all present on main; 120/124 blobs identical; main backup script and root report are stronger/current | Entire package integrated, but evidence index stale; 8 SHA256SUMS binary payload paths absent from both trees; item 69 error reason unsupported; item 71 external and item 75 custodian blockers | MAIN_STRONGER / INTEGRATED WITH EVIDENCE GAPS; historical only |
| 247 | Team-1 PG18 tests | Six tests + bootstrap | Main's merged #863 tests supersede; item14 main test causes real DB abort | Per-test comparison for all six | MAIN_STRONGER |
| 248 | HMAC key table FORCE RLS + PG18 gates | Migration 086, six tests, workflow | PR #863 merged; integrated on main | Preview migration skipped; production apply not shown | INTEGRATED; no extraction |
| 249 | White-label tenant/demo | Branch test + evidence/matrix docs | Main test now asserts authenticated tenant-scoped branding and is strictly stronger; main matrix is current; evidence doc is identical | External buyer/DNS/TLS/device evidence remains open | MAIN_STRONGER / SUPERSEDED |
| 250 | Legal/release verification | Historical docs/commits | Compare endpoint reports zero changed paths | Complete consumer sweep for PR #862/release evidence | HISTORICAL_ONLY |
| 251 | Dispatcher map tenant-B diagnostics | Branch adds tenant-B console/request/readiness failure artifacts; main has stronger E2E and forged-tenant API test plus robust pixel detector | No actual tenant-B browser run/artifacts verified | UNIQUE_PARTIAL diagnostic-only candidate; main test must not be replaced |
| 252 | PG18 archive acceptance | Workflow + shell harness | Both paths are present on current main; shell harness identical except main's rebinding comment, workflow adds concurrent-dump path filter | Dedicated main run #48989812886 SUCCESS; items 53/54 documented CLOSED | MAIN_STRONGER / INTEGRATED; historical only |
| 253 | Mobile mission cache isolation | Narrow test assertion | Main prior mobile audit explicitly says superseded by PR #842; keep as history | No physical-device acceptance inferred | MAIN_STRONGER / SUPERSEDED |
| 254 | Mobile sync/replay conflicts | Test-only delta in PG HTTP acceptance suite | Main prior mobile audit says replay-conflict coverage landed through Section 7; current main test harness is newer | No separate live replay/device evidence from branch | MAIN_STRONGER / SUPERSEDED |
| 255 | Exact-ref release attestation | Narrow test/doc delta | Both branch paths have exactly identical blob SHAs on current main | Already integrated; no missing assertion identified | MAIN_STRONGER / INTEGRATED |
| 256 | Signed tenant context, 67 operational routes | Older gate script | Main has source-bound route manifest, route-template matcher and per-route proof requirements | No branch Actions runs returned | MAIN_STRONGER |
| 257 | Live PG acceptance CI | 14 paths / 28 commits | Main has newer CI and narrower two-DB allowlist; branch adds explicit `-pooler` host rejection and test | CI failure; stale Neon IDs; `matrix_test` no longer allowed | UNIQUE_PARTIAL pooler guard/test candidate; no full transplant |
| 258 | Closure ledger consistency | 9 audit/ledger/signoff paths | Main remains sole authority; branch snapshot is historical and conflicts with harvest scope | Reconcile PR #882 effects against current main; do not copy ledger | CONFLICT / no port |

## Extraction shortlist (not approval)

- 245: evaluate only the OIDC host validation policy after verifying GitHub runner host coverage.
- 246: preserve raw evidence and harness; reconcile item 71/75 and provenance before reuse.
- 252: run the archive acceptance workflow against an isolated PostgreSQL 18 target.
- 253/254/255: compare and potentially port isolated assertions only, never replace the newer main test files wholesale.

No unique complete product feature is confirmed. This matrix does not authorize merge, extraction, deletion, ledger edits or release.
