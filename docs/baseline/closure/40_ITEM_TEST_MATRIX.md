# Forty-item closure test matrix

This matrix maps every non-CLOSED item in the 242-item ledger to executable repository tests/workflows and its remaining acceptance boundary. The accompanying backend/test/closure-forty-item-coverage.test.js creates one Node test per item and fails if a mapped suite or blocker record disappears.

**Evidence boundary:** a passing mapping/contract test proves that the test route and evidence boundary exist. It does not replace functional acceptance, customer-host/device testing, provider roundtrips, or independent human approval. No ledger status is promoted by this matrix.

| Item | Test route | Remaining acceptance boundary |
|---:|---|---|
| 41 | PostgreSQL financial numeric, FK-index and query-plan suites | Representative production workload/query-plan certification |
| 50 | External patch provenance record | Full commit SHA or exact PR/branch source |
| 64 | Restore fault contracts and fault harness | Physical host/VM power-loss interruption |
| 68 | Off-host S3 protocol suites and paired-offhost workflow | Owner B2 credentials, paired bundle upload/readback/restore |
| 69 | S3 integrity/WORM protocol suites | Designated bucket File Lock and retention proof |
| 70 | Scheduled backup workflow and schedule shell acceptance | Customer-host timer installation and observed lifecycle |
| 71 | Observability/outbox tests and alert gate | Customer-owned receiver receipt/arrival confirmation |
| 75 | Key custody/escrow runbook | Named alternate custodian, dual control and witnessed recovery |
| 78 | PITR evidence suite and WAL acceptance | Owner-approved RPO/RTO targets and representative production drill |
| 80 | Paired recovery journal and self-hosted restore acceptance | Current-main full paired restore evidence and customer process acceptance |
| 84 | Self-hosted runtime tests and blocker record | Actual host reboot on an operator-controlled host |
| 89 | Fault contracts and disposable Compose fault injection | Current-main full fault matrix on supported host runtime |
| 91 | Resource-limit tests and Compose acceptance | Measured stress limits, buyer percentiles and production thresholds |
| 97 | Self-hosted runtime suite and blocker record | Upgrade/rollback on supported operator host |
| 98 | Self-hosted runtime suite and blocker record | Registry/source digest provenance on actual release image |
| 99 | Self-hosted runtime suite and blocker record | Recovery from external dependency outage on operator host |
| 100 | Self-hosted runtime suite and blocker record | Multi-host portability matrix |
| 118 | Sync-scope isolation and offline queue suites | Two physical devices and two real tenant identities |
| 119 | Offline resend/idempotency suite | Physical network interruption and device reconnect acceptance |
| 125 | Browser accessibility suite and workflow | Native screen-reader/keyboard acceptance on real devices |
| 126 | Android signing policy suite and commercial workflow | Owner-provided keystore and signed commercial artifact |
| 127 | Android versioning suite and preview artifact workflow | Install/upgrade on physical Android device |
| 128 | Mobile section-7 suite and Team-3 workflow | Apple signing identity and physical iOS device |
| 129 | Mobile permission declarations and verification suites | Real OS permission prompts and device behavior |
| 130 | Mobile residual suite and verification-scope contract | Measured low-end hardware and throttled-network run |
| 159 | Telegram delivery and webhook idempotency suites | Real bot token and live send/receive roundtrip |
| 163 | Tenant branding isolation and white-label contract suites | Customer DNS/CNAME, TLS, QR/device and tenant onboarding |
| 179 | Alert rules/panel assertions and blocker record | Real receiver endpoint plus operator confirmation |
| 194 | Map/font inventory and licence framework | Independent qualified legal review and deployed-style/privacy reconciliation |
| 198 | Preview/production HMAC rotation workflow suites | Authorized owner rotation and review sign-off |
| 205 | Neon workflow guards and blocker record | Owner Neon organization credentials and final-main preview run |
| 206 | Neon PITR evidence suite and snapshot workflow | Hosted-plan PITR window and owner-authorized operational proof |
| 221 | Mobile verification and section-7 residual suites | Physical Android/iOS/PWA distribution and field-network matrix |
| 223 | Clean self-hosted install suite and blocker record | Operator-run fresh install on customer-controlled host |
| 231 | Cross-tenant and red-team suites | Independent external security review and signed report |
| 232 | Buyer acceptance harness and evidence-package tests | Actual buyer environment acceptance |
| 233 | Commercial HTTP acceptance and buyer checklist | Buyer-site install/upgrade/restore execution |
| 234 | Critical work-order E2E and commercial HTTP acceptance | Full customer/device business-flow acceptance |
| 235 | Hardware verification scope and blocker record | Measured minimum/recommended physical hardware |
| 242 | Final verification record | Independent human reviewer and signed final decision |

The suite is included in npm run test:node through the existing test/*.test.js glob. It does not call B2, Neon, customer endpoints, signing services, or production infrastructure.
