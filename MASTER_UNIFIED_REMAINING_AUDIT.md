# MASTER UNIFIED REMAINING AUDIT
Generated: 2026-12-10T21:08:52+00:00 · main observed: `99ce46a0c59e5642959389486b18be1baa4baff6`

Counts recomputed by script from `UNIFIED_CLOSURE_LEDGER_242.json` — not hand-written:

| Status | Count |
|---|---|
| CLOSED | 96 |
| PARTIAL | 10 |
| OPEN | 64 |
| BLOCKED | 72 |
| **Total** | **242** |

## The 64 OPEN items

| ID | Sec | Title | Ledger evidence |
|---|---|---|---|
| 14 | 2 | Pool poisoning test | No Docker/PG in auditor env |
| 15 | 2 | Crash mid bind test | — |
| 26 | 2 | EXECUTE/PUBLIC/CREATE privileges review | — |
| 29 | 2 | HMAC rotation/key id lifecycle | — |
| 30 | 2 | Vercel sensitive HMAC publish | PR #575 open only |
| 31 | 2 | Signing/backup keys not in logs/API | — |
| 32 | 2 | No secret leak in errors/artifacts | — |
| 33 | 2 | GHA OIDC/permissions/env protection | — |
| 34 | 2 | Least-privilege cannot read secrets | — |
| 35 | 2 | Admin entrypoints RBAC audit trail | — |
| 38 | 3 | No migration numbering gaps | — |
| 39 | 3 | Mid-migration failure consistency | — |
| 40 | 3 | FK/composite/unique/check review | — |
| 41 | 3 | Types/indexes/query plans | — |
| 42 | 3 | Ownership after install/upgrade/restore | — |
| 44 | 3 | Migration 063 schema ownership | — |
| 45 | 3 | Upgrade from prior versions | — |
| 46 | 3 | Rollback on migration failure | — |
| 49 | 3 | System ops respect tenant bounds | — |
| 144 | 9 | Rebuild webhook PR family on fresh base | Webhook admin PRs not merged |
| 145 | 9 | Idempotency-Key all send paths | Webhook admin PRs not merged |
| 146 | 9 | Transactional outbox | Webhook admin PRs not merged |
| 147 | 9 | Message+audit single txn | Webhook admin PRs not merged |
| 148 | 9 | Worker crash lease concurrent delivery | Webhook admin PRs not merged |
| 149 | 9 | Backoff jitter max attempts | Webhook admin PRs not merged |
| 150 | 9 | DLQ admin replay redrive | Webhook admin PRs not merged |
| 151 | 9 | Admin-only replay authz | Webhook admin PRs not merged |
| 152 | 9 | Tenant ownership before replay | Webhook admin PRs not merged |
| 153 | 9 | No duplicate on DLQ redrive | Webhook admin PRs not merged |
| 156 | 9 | Egress policy internet services | Webhook admin PRs not merged |
| 157 | 9 | Webhook sig timestamp anti-replay | Webhook admin PRs not merged |
| 158 | 9 | External destination failures | Webhook admin PRs not merged |
| 159 | 9 | Telegram only after webhook foundation | Webhook admin PRs not merged |
| 160 | 10 | Review #497 branding API mobile origin | — |
| 161 | 10 | Complete white-label assets | — |
| 162 | 10 | No branding bleed | — |
| 163 | 10 | Domains certs multi-tenant | — |
| 164 | 10 | QR mobile setup per customer | — |
| 165 | 10 | Demo sandbox isolated | — |
| 166 | 10 | Tenant A/B isolation demo | — |
| 167 | 10 | Realistic reseedable data | — |
| 168 | 10 | Wipe/seed demo only | — |
| 169 | 10 | No global wipe to prod data | — |
| 170 | 10 | Isolate users roles files maps notify | — |
| 171 | 10 | Document onboard/offboard tenant | — |
| 190 | 12 | Regenerate final CycloneDX SBOM | CodeQL runs in CI; commercial claims rem |
| 191 | 12 | License NOTICE attributions | CodeQL runs in CI; commercial claims rem |
| 192 | 12 | SBOM != legal clearance | CodeQL runs in CI; commercial claims rem |
| 193 | 12 | Components without license expression | CodeQL runs in CI; commercial claims rem |
| 194 | 12 | Commercial license review maps fonts | CodeQL runs in CI; commercial claims rem |
| 195 | 12 | Dep + container vuln scan | CodeQL runs in CI; commercial claims rem |
| 197 | 12 | Signed artifacts provenance | CodeQL runs in CI; commercial claims rem |
| 198 | 12 | Review #559 attestation key | CodeQL runs in CI; commercial claims rem |
| 199 | 12 | Commit→build→artifact→deploy chain | CodeQL runs in CI; commercial claims rem |
| 200 | 12 | Fresh release manifest | CodeQL runs in CI; commercial claims rem |
| 201 | 12 | Reproducible/verifiable builds | CodeQL runs in CI; commercial claims rem |
| 202 | 12 | Download package verify signatures | CodeQL runs in CI; commercial claims rem |
| 203 | 12 | Release support policy | CodeQL runs in CI; commercial claims rem |
| 220 | 14 | Full backend tests | — |
| 221 | 14 | Full mobile/PWA tests | — |
| 227 | 14 | Security regression CodeQL deps | — |
| 228 | 14 | All required checks final candidate | — |
| 229 | 14 | No hide failures via skip | — |
| 230 | 14 | Re-run tests after overlapping fixes | — |

No status was changed by this commit.
