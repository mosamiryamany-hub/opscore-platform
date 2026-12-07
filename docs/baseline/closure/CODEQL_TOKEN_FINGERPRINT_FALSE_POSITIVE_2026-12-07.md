# CodeQL disposition: opaque-token fingerprints

Date: 2026-12-07

## Scope

This review concerns CodeQL rule `js/insufficient-password-hash` findings in
`backend/src/security.js`, currently tracked as alerts #18, #39 and #40.
No alert is dismissed by this change.

## Technical basis to validate

- `randomToken()` creates 32-byte values with `crypto.randomBytes(32)`
  (256 bits of cryptographic randomness).
- New token fingerprints use HMAC-SHA-256 with the independent
  `OPSC_TOKEN_FP_KEY`.
- Legacy SHA-256 is retained only for comparison against records created before
  the HMAC fingerprint migration. It is not used to create new stored
  fingerprints. Removing it without a migration would invalidate existing
  sessions and API/reset/invitation/portal tokens.
- Human-selected passwords continue to use scrypt for hashing and verification.

## Suppression policy

The source-level `codeql[js/insufficient-password-hash]` comments are
immediately before the individual token-fingerprint statements. They are not
used as a substitute for password hashing, and they do not authorize dismissal
of unrelated findings.

The CodeQL workflow preserves SARIF as an artifact for review. It does not call
the Code Scanning API to dismiss alerts automatically. Alert disposition must
be confirmed from the resulting SARIF and the current alert instances after
analysis on `main`. If a finding is not demonstrably limited to a 256-bit
opaque token, it must remain open and be fixed.

## Remaining verification

1. Confirm each of alerts #18, #39 and #40 maps to one of the reviewed
   token-fingerprint statements in the CodeQL SARIF for the exact main SHA.
2. Confirm there are no unsuppressed findings at those locations.
3. Confirm all human-password write and verification paths continue to use
   scrypt through tests and code review.
4. Confirm no other alert is suppressed or dismissed by this change.
