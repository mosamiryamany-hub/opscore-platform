# Central Feature Parity Matrix — Batch 011 + Batch 012 Part 1

Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`

| # | Branch | Feature-only result | Main comparison |
|---:|---|---|---|
| 201 | `closure/final-blocked-22-item-205-evidence` | DOCS_ONLY | Evidence/log snapshot only |
| 202 | `closure/final-blocked-22-single-team` | MAIN_STRONGER | Neon wake-up exists on main with current project/branch IDs and broader triggers |
| 203 | `closure/item-109-111-external-map-default` | MAIN_STRONGER | Map opt-in and test already on main; main map/server evolved further |
| 204 | `closure/ledger-close-109-111` | HISTORICAL_ONLY / CONFLICT | Ledger-only |
| 205 | `closure/ledger-close-195` | HISTORICAL_ONLY / CONFLICT | Ledger-only |
| 206 | `closure/ledger-rebind-runs` | HISTORICAL_ONLY / CONFLICT | Ledger-only |
| 207 | `closure/partial-18-current-main-revalidation-20261212` | DOCS_ONLY | Evidence report only |
| 208 | `closure/status-doc-195` | DOCS_ONLY | Status documentation only |
| 209 | `closure/team-1-blocked-50-75` | DOCS_ONLY | Status documentation only |
| 210 | `closure/team-1-dast-disposition` | DOCS_ONLY / DUPLICATE | DAST workflow blob identical to main |
| 211 | `closure/team-2-blocked-hosting-84-206` | DOCS_ONLY | Status documentation only |
| 212 | `closure/team-2-product-deployment` | DOCS_ONLY | ADR/security response docs only |
| 213 | `closure/team1-wal-pitr-assertions-20261212` | MAIN_STRONGER | Main adds PostgreSQL 18 concurrent pg_dump acceptance |
| 214 | `closure/writable-evidence-191-167` | MAIN_STRONGER | License bundle exists on main; stricter matcher/newer workflow |
| 215 | `docs/close-224-225` | HISTORICAL_ONLY / CONFLICT | Closure reports and ledger only |
| 216 | `docs/close-47-deadlock` | HISTORICAL_ONLY / CONFLICT | Closure reports and ledger only |
| 217 | `docs/close-48-owner-acl` | HISTORICAL_ONLY / CONFLICT | Closure reports and ledger only |
| 218 | `docs/closure-live-acceptance-items-111-116-117-20261210` | HISTORICAL_ONLY / CONFLICT | Evidence report and ledger only |
| 219 | `docs/commercial-runtime-hold-buyer-2026-11-12` | DOCS_ONLY | Commercial/runtime audit docs only |
| 220 | `docs/rebind-ledger-main-1543` | HISTORICAL_ONLY / CONFLICT | Ledger pointer only |
| 221 | `docs/reconcile-after-898` | HISTORICAL_ONLY / CONFLICT | Closure docs and ledger only |
| 222 | `feat/closure-gates-items26-41-main-sync-20261210` | MAIN_STRONGER / DUPLICATE | Gates/migration/test files present; main parser is more robust |
| 223 | `feat/three-enterprise-control-systems-blueprint-20261212` | DOCS_ONLY | Blueprint only; no executable feature |
| 224 | `fix/closure-outbox-replay-20261211` | DUPLICATE / HISTORICAL_ONLY | Webhook verifier and replay tests byte-identical to main |
| 225 | `fix/closure-release-evidence-20261211` | HISTORICAL_ONLY / CONFLICT | Ledger-only |
| 226 | `fix/closure-restore-drill-20261211` | HISTORICAL_ONLY / CONFLICT | Ledger-only |
| 227 | `fix/codeql-sarif-upload-20261211` | MAIN_STRONGER | Main retains Advanced Setup upload guard |
| 228 | `fix/codeql-source-suppression-advanced-setup-20261210` | MAIN_STRONGER / DUPLICATE | Source test identical; main handles diff-informed SARIF safely |
| 229 | `fix/codeql-suppression-sarif-incremental-20261210` | DUPLICATE | CodeQL workflow blob identical to main |
| 230 | `fix/dr-rclone-bin-path-20261210` | MAIN_STRONGER / DUPLICATE | Correct path present on main with broader triggers |

## Result

- Branches inspected: 30/30.
- `UNIQUE_COMPLETE=0`; `UNIQUE_PARTIAL=0`; `BRANCH_STRONGER=0`.
- No product feature missing from main was identified.
- All potential implementation deltas are already present on main or main is stronger.
- Ledger-only changes were not copied or applied.
- Individual branch reports and CI run identifiers remain the detailed source of evidence.
