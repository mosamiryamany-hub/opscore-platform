# CodeQL disposition: reviewed SHA-256 findings

Date: 2026-12-07

## Evidence baseline

A full JavaScript/TypeScript CodeQL scan completed in workflow run `47926442356`
for commit `7d7f594cdc668ebcddbbf5fa53b4a8cf28a38d5a`. Its SARIF contained
nine `js/insufficient-password-hash` results. None had a SARIF
`suppressions` entry. This established that the earlier source comments had
not yet been represented as in-source suppressions; it did not establish that
the nine findings were password-storage vulnerabilities.

The SARIF code-flow paths and the corresponding source statements were
reviewed. The three results in `backend/src/security.js` concern opaque
CSPRNG tokens. The six remaining results concern integrity/context digests:

| Location | Reviewed operation | Data being digested |
|---|---|---|
| `backend/src/2026-intelligence-core.js` | `sha256(context)` | A prediction context containing organization/work-order fields, deterministic signals and optional persistent-memory metadata |
| `backend/src/audit.js` | `eventHash` | Canonical audit-event fields: organization, actor, action, resource and timestamp |
| `backend/src/data-lineage.js` | `sha(value)` | Canonical lineage metadata: metric, source tables, filters, transformation and evidence |
| `backend/src/signature-chain.js` | `appendChain` | Canonical payload and previous chain hash |
| `backend/src/sync-atomic-journal.js` | `hash(value)` | Canonical journal/block data, actor ID and normalized events |
| `backend/src/store.js` | workflow `decision_hash` | Canonical workflow-transition decision fields |

The SARIF code-flow traces for these six locations traverse authenticated
request context, organization/actor/resource identifiers, work-order metadata,
and canonical integrity records. They do not show human-password values being
stored or verified by these digest operations. The query's password-source
model therefore over-approximates these integrity/context hashes.

## Opaque-token security boundary

- `randomToken()` creates 32-byte values with `crypto.randomBytes(32)`
  (256 bits of cryptographic randomness).
- New token fingerprints use HMAC-SHA-256 with the independent
  `OPSC_TOKEN_FP_KEY`.
- Legacy SHA-256 remains compare-only for records created before the HMAC
  fingerprint migration. It is not used to create new stored fingerprints.
  Removing it without a migration would invalidate existing sessions and
  API/reset/invitation/portal tokens.
- Human-selected passwords continue to use scrypt for hashing and verification.

## Source suppression and workflow policy

Each of the nine reviewed result locations now has an individual
`codeql[js/insufficient-password-hash]` comment immediately before the exact
reported line/function. The CodeQL workflow explicitly adds
`codeql/javascript-queries:AlertSuppression.ql` for JavaScript so the special
alert-suppression query can represent those comments in SARIF.

The workflow continues to preserve SARIF as a CI artifact. It has no
`security-events: write` permission and does not call the Code Scanning API to
dismiss alerts. No alert has been dismissed by this change.

## Required verification — pending

1. Inspect the new full-scan SARIF for the exact source-suppression run and
   confirm all nine reviewed results have `suppressions[].kind = IN_SOURCE`.
2. Confirm there are no additional or unsuppressed
   `js/insufficient-password-hash` results.
3. Confirm the main-only validator passes on the exact merge candidate.
4. Confirm all required PR checks pass on the exact final head.
5. Verify current Code Scanning alert instances on `main`; if an alert cannot
   be matched to the reviewed SARIF result, leave it open and investigate.

Until those checks complete, this disposition remains **implemented but
unverified**. The PR must remain Draft and must not be merged solely to make the
security dashboard green.
