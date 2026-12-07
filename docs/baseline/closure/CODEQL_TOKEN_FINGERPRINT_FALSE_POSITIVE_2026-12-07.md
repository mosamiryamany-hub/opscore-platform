# CodeQL disposition: opaque-token fingerprints

Date: 2026-12-07

## Scope

This disposition is limited to CodeQL alerts **#18, #39 and #40** for
\`js/insufficient-password-hash\` in \`backend/src/security.js\`. No other CodeQL
alerts are dismissed by this change.

## Technical basis

- \`randomToken()\` creates opaque tokens from \`crypto.randomBytes(32)\` (256 bits
  of CSPRNG entropy). These values are API/session/reset/invitation/portal tokens,
  not human-selected passwords.
- New token fingerprints use HMAC-SHA-256 with the independent
  \`OPSC_TOKEN_FP_KEY\`.
- The legacy SHA-256 fingerprint is comparison-only for rows written before the
  HMAC fingerprint migration. It is not used for new writes; removing it would
  invalidate existing sessions and API/reset/invitation/portal tokens.
- Human passwords continue to use scrypt. Password verification remains
  scrypt-based.

## Enforcement

The three source suppressions are standalone CodeQL directives immediately
preceding only the reviewed opaque-token fingerprint statements. Regression
tests verify the directive placement, 256-bit token generation, and scrypt
password path.

On pushes to \`main\` only, the CodeQL workflow reads its local SARIF output,
requires exactly three suppressed findings in \`backend/src/security.js\`, and
then uses the GitHub Code Scanning REST API to dismiss only alert IDs 18, 39,
and 40 as \`false positive\`. The step fails closed if the SARIF suppression,
rule ID, file path, source lines, or alert IDs do not match. Pull-request runs
never dismiss alerts. Other findings are untouched.
