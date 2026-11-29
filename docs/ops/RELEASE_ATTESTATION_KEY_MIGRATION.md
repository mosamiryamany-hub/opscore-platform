# Release attestation key migration

## State

**Code prepared; secret transfer remains an operator prerequisite.** This change does not rotate the HMAC key, alter Vercel variables, merge itself, or authorize a production release.

## Required one-time secret transfer

1. In GitHub, open **Settings → Environments → production → Environment secrets**.
2. Create the secret `OPSC_RELEASE_PACKAGE_ATTESTATION_KEY` using the exact current value of the Vercel Production variable with the same name.
3. Do not regenerate, trim, re-encode, or otherwise change the key. Existing release attestations and the runtime verifier depend on byte-for-byte key continuity.
4. After the Actions environment secret exists, the release workflow takes its signing key from that GitHub `production` environment secret. A missing or malformed value fails closed before attestation materialization.
5. Only after a controlled release verifies as `releaseArchiveAttestation.status=PASS` should the Vercel variable type be changed to **sensitive**, without changing its value. The deployed runtime must continue receiving the same value for independent HMAC verification.

## Why the transfer is required

The previous workflow retrieved the Vercel Production secret through the Vercel Environment API. That made the secret API-readable and caused the `readable-secret` security finding. The production runtime verifier still needs the value, so changing the Vercel variable to sensitive before transferring the exact value to GitHub Actions would break signing or verification. The new workflow removes the Vercel API read and consumes only the GitHub `production` environment secret.

## Signature verification model

The materialized evidence contains the HMAC signature and its commit, pipeline, and package-digest bindings. It no longer embeds `attestationVerified` or `signatureVerified` booleans. The deployed runtime recomputes HMAC-SHA256 from those exact bindings and uses a constant-time comparison with the supplied signature; it does not trust an embedded boolean.

## Explicit residuals

- An authorized repository/environment administrator must create the GitHub environment secret; the connected GitHub actions available to this execution cannot write GitHub Actions secrets.
- The Vercel variable remains unchanged and API-readable until the exact secret transfer is completed and independently verified.
- No Production environment value, alias, deployment, hold flag, or Neon resource is changed by this PR.
