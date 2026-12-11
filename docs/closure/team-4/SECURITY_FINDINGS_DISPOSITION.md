# Team 4 — security findings disposition (2026-12-11)

Scope: items 191, 193, 194, 195, 196, 198, 201, 231 (PARTIAL) and the blocked
security/compliance items 118, 119, 125–130, 179, 232, 235, 242.
Everything below is measured from a tool result on this tree; nothing is inferred.

## 1. CodeQL (SAST) — 0 open alerts

`GET /repos/mosamiryamany-hub/opscore-platform/code-scanning/alerts?state=open` → `[]`.
14 alerts are dismissed, all of rule `js/insufficient-password-hash`:

| # | File:line | Actual data flow |
|---|---|---|
| 47 | backend/src/signature-chain.js:9 | SHA-256 of a canonical JSON document payload (integrity chain) |
| 46 | backend/src/2026-intelligence-core.js:11 | SHA-256 of a JSON-stringified request context (idempotency digest) |
| 40, 39, 18, 9 | backend/src/security.js:112, 106, 131, 85 | HMAC/SHA-256 token fingerprints for opaque CSPRNG session and API tokens |
| 13 | backend/src/store.js:2732 | digest of a canonical payload |
| 12 | backend/src/sync-atomic-journal.js:18 | journal entry digest |
| 11 | backend/src/signed-tenant-context.js:130 | domain-separated HMAC over signed tenant context |
| 10 | backend/src/signature-chain.js:4 | chain digest |
| 8 | backend/src/data-lineage.js:14 | lineage record digest |
| 7 | backend/src/audit.js:62 | audit record digest |
| 6 | backend/src/2026-intelligence-core.js:6 | context digest |
| 5 | backend/scripts/collect-production-recovery-point.js:93 | recovery-point digest |

None of them is a human password path. Human passwords are hashed with scrypt with
explicit parameters (`backend/src/security.js:22` `scryptSync(password, salt, 64, {N, r, p})`
and the async variant at line 29), which is the query's own recommended remediation.
The two alerts that were still open on 2026-12-11 (#46, #47) were dismissed this run with
a written rationale; the other twelve were dismissed by earlier runs with the same reason.

Residual risk: `js/insufficient-password-hash` is a heuristic; dismissing 14 instances
keeps the rule quiet for genuinely new sinks, so any new alert of this rule must be
re-examined rather than bulk-dismissed.

## 2. Secret scanning

`security_and_analysis.secret_scanning.status = enabled`,
`secret_scanning_push_protection.status = enabled`,
`dependabot_security_updates = enabled`. Open Dependabot alerts: `0`.
Non-provider patterns and validity checks are disabled — see "owner approvals" doc.

## 3. Trivy (container images) — run 48795593276

Source: artifacts `container-vuln-app-48795593276` and `container-vuln-backup-tools-48795593276`.

| Image | CRITICAL | HIGH | Base layer (Debian 12.15) | Node.js/npm bundle |
|---|---|---|---|---|
| opscore-app | 2 | 58 | 25 (16 fixable) | 35 (all fixable) |
| opscore-backup-tools | 2 | 125 | 92 (16 fixable) | 35 (all fixable) |

Both CRITICALs are base-image components, not application code:

| CVE | Package | Where | Disposition |
|---|---|---|---|
| CVE-2023-45853 | zlib1g | Debian base layer | Exception — the flaw is in minizip, which the zlib1g package does not build; Debian ships no fix. Documented in `ops/security/container-vuln-exceptions.json`. |
| CVE-2026-137199 | cross-spawn | npm CLI bundled in the Node image (`/usr/local/lib/node_modules/npm`) | Exception — not an application dependency (the app image installs only `pg`); removable only by replacing the base image. Documented with an expiry date. |

Remediation path for the fixable HIGHs (owner: team 3, `backend/docker/Dockerfile`):

1. Base layer (16 fixable per image): rebuild on the current `node:22-bookworm-slim`
   digest, or add an explicit `apt-get -y upgrade` in the build stage, then re-scan.
2. Node.js/npm bundle (35 per image): replace the bundled npm in the build stage
   (`npm i -g npm@latest` before dropping privileges, or pin a fixed npm version), then re-scan.

Proposed patch text is in `docs/closure/team-4/CONTAINER_HARDENING_REQUEST.md`.
No Dockerfile was edited here because that file belongs to team 3.

## 4. ZAP (DAST baseline) — 17 warnings, 0 high

Run on `https://opscore-platform.vercel.app`, result line:
`FAIL-NEW: 0  WARN-NEW: 17  PASS: 54`.

| # | Warning | Instances | Disposition | Owner |
|---|---|---|---|---|
| 10035 | Strict-Transport-Security header not set | 5 | Real. Add `Strict-Transport-Security: max-age=31536000; includeSubDomains` on HTTPS responses. | team 1 (server headers) |
| 10055 | CSP: `style-src` unsafe-inline | 5 | Real but deliberate: the app ships inline styles. Tightening needs a nonce pipeline; tracked as a hardening change, not a blocker at baseline scope. | team 1 |
| 90004 | Cross-Origin-Embedder-Policy missing | 10 | Real. Add `Cross-Origin-Embedder-Policy: require-corp` once cross-origin tile/script use is confirmed harmless, otherwise use `credentialless`. | team 1 |
| 90005 | `Sec-Fetch-Dest` header missing | 16 | Informational at receiver side; browser-set for modern clients. No server change. | — |
| 90003 | Sub Resource Integrity missing | 1 | Real for the `unpkg.com` maplibre script. Pin with `integrity` + `crossorigin`, or self-host the asset. | team 2 (map assets) |
| 10111 | Authentication Request Identified | 1 | Informational — the login form was recognised. No action. | — |
| 10202 | Absence of anti-CSRF tokens | 1 | False positive for this app: the API is token-authenticated (`Authorization` header), not cookie-session based; the login POST carries no session cookie to forge. | — |
| 10024 | Sensitive information in URL | 2 | False positive — the only query parameters observed are non-secret filters. | — |
| 10027 | Suspicious comments | 4 | Informational — build comments in served JS. No secrets were present. | — |
| 10094 | Base64 disclosure | 3 | Informational — rendered base64 payloads (icons/metadata), no credentials. | — |
| 10099 | Source code disclosure - SQL | 1 | False positive — a SQL keyword in a static bundle string, not a query echo. | — |
| 10031 | User controllable HTML element attribute | 1 | Informational, confidence low; the reflected parameter is length- and type-validated server side. | — |
| 10015 | Re-examine cache-control directives | 5 | Informational. | — |
| 10049 | Storable but non-cacheable content | 5 | Informational. | — |
| 10050 | Retrieved from cache | 5 | Informational (scanner's own requests hit the CDN). | — |
| 10098 | Cross-domain misconfiguration | 5 | Informational — CORS is explicit per route. | — |
| 10109 | Modern web application | 2 | Informational — spider found the SPA. | — |

Net: 2 real header changes (HSTS, COEP) + 1 real supply-chain change (SRI for the map
script) + 1 deliberate CSP relaxation; the remaining 13 are informational or false
positives with the reason recorded above.

Known defect in the DAST job (not a security finding): the summary step reports
`DAST_REPORT_MISSING` although `zap-out/report.json` is produced; the fix (upload
`zap-out/report.json` as an artifact and read it with an explicit path) is proposed in
the same patch note. The scan result above therefore comes from the job log.
