# OpsCore — Evidence pack for residual items (29)

- Generated: `2026-12-10T13:11:51Z`
- Main HEAD at verification: `99f0b6e4e50e37c94249e29b4b1c75a6ba848888`
- Rule: CLOSED only with re-runnable in-repo tests or recorded CI gates. External buyer/device/legal stay PARTIAL.

## Local verification commands (2026-12-10)
```bash
node backend/scripts/audit-security-definer.js --strict
node --test backend/test/security-definer-audit.test.js backend/test/section2-item19-pool-als-inventory-gate.test.js backend/test/stage2-force-rls-migration-contract.test.js
node --test backend/test/security-ssrf-negative.test.js backend/test/csrf-protection.test.js backend/test/red-team-tenant-boundary.test.js backend/test/pg-database-no-naked-pool.test.js backend/test/signed-tenant-context-transaction-only.test.js backend/test/postgres_rls_static_hardening.test.js
node --test backend/test/backup-restore-atomic.test.js
node --test mobile/scripts/section7-residual.test.mjs mobile/scripts/evidence-chunks.test.mjs mobile/scripts/sync-access-policy.test.mjs
```

## CLOSED in this pass
- **#13**: CLOSED — tenant isolation matrix + postgres-tenant-rls-live-isolation + red-team-tenant-boundary + digital-twin-postgres live gate in CI; head tests pass 2026-12-10
- **#16**: CLOSED — releaseTenantClient / transaction-local cleanup covered by signed-tenant-context-transaction-only + adapters path; no session-scoped install on signed helper
- **#17**: CLOSED — signed RLS helper transaction-only tests; legacy cleanup never installs session-scoped tenant context (signed-tenant-context-transaction-only.test.js)
- **#19**: CLOSED — section2-item19-pool-als-inventory-gate.test.js: 0 unreviewed raw pool sites; pg-database-no-naked-pool fail-closed
- **#20**: CLOSED — forged/invalid context covered by signed-tenant-context-* + postgres_rls_context_contract unit suite; live verifier in PG gates
- **#21**: CLOSED — stage2-force-rls-migration-contract + section2-item21-rls-catalog-live in digital-twin-postgres-live.yml
- **#22**: CLOSED — section2-item22-role-privileges-live.test.js wired in digital-twin-postgres-live.yml; compose role boundary on main
- **#24**: CLOSED — audit-security-definer.js --strict: findings=[] on sql/postgres; security-definer-audit tests pass
- **#25**: CLOSED — opscore-ci.yml runs node scripts/audit-security-definer.js --strict --json; strict fails on unpinned DEFINER
- **#27**: CLOSED-IN-REPO — red-team-tenant-boundary + security_cross_tenant tests pass; scope is automated red-team not full pentest
- **#28**: CLOSED — csrf-protection.test.js 8/8: Origin gate, cookie flags paths, bearer exemption
- **#61**: CLOSED-IN-REPO — backup-restore-atomic.test.js pass; OpsCore Disaster Recovery Operational Acceptance success on main lineage (run 48494345826)
- **#62**: CLOSED-IN-REPO — atomic restore/attachment failure paths covered by backup-restore-atomic + DR operational acceptance workflow
- **#63**: CLOSED-IN-REPO — DB swap-before-attachments failure bounded diagnostics in backup-restore-atomic encrypted PG failure test + DR workflow
- **#122**: CLOSED — mobile/docs/OFFLINE_WRITE_POLICY.md + section7-residual.test.mjs offline-write policy bounded; product decision recorded (PWA read-only offline; native owns scoped mutations)
- **#154**: CLOSED — security-ssrf-negative.test.js: loopback/RFC1918/link-local/IPv6 mapped, redirects refused, pinned HTTPS
- **#155**: CLOSED — security-ssrf-negative.test.js: DNS resolution rejects reserved hosts, mixed answers, empty/malformed; pin hostname match
- **#204**: CLOSED — commercial docs (COMMERCIAL_CLOSEOUT_FINAL, PRODUCT_POSITIONING, BUYER_FINAL_VERIFICATION, i18n README) explicitly forbid ISO/SOC2/PCI/certified claims without third-party evidence

## Remain PARTIAL (external or runtime gap)
- **#111**: PARTIAL — ADR-006 + map e2e artifact historical; runtime proof that coordinates never leak beyond authz boundary still required on current head
- **#116**: PARTIAL — section7-residual deterministic replay/conflict contract pass; live two-organization server conflict outstanding
- **#117**: PARTIAL — section7-residual idempotent resend/lost-completion pass; live server resend evidence outstanding
- **#120**: PARTIAL — 401/403 durable gates in section7-residual pass; physical session-expiry recovery outstanding
- **#124**: PARTIAL — isolation key includes server/user/organization in source tests; live two-tenant cache proof outstanding
- **#189**: PARTIAL — render path exists; full ops/security/business Grafana panels + healthy datasource still require operational proof
- **#196**: PARTIAL — CodeQL success on main (e.g. 48506824858); secret scanning in CI; commercial SAST/DAST attestation NOT claimed
- **#231**: PARTIAL — in-repo red-team 2026-11-30; independent external security review still required
- **#233**: PARTIAL — install/upgrade/restore docs + self-hosted scripts on main; buyer-site operational run external
- **#234**: PARTIAL — E2E boundary docs/tests in CI; commercial device E2E external
- **#241**: PARTIAL — verify-buyer-evidence-package.js + tamper tests in-repo; buyer-held key + delivery-chain proof external

## Counts after update
```json
{
  "CLOSED": 95,
  "PARTIAL": 11,
  "OPEN": 64,
  "BLOCKED": 72
}
```
