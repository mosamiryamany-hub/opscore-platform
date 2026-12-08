# Buyer evidence signing and retention

- CI fails closed if the protected Actions secret BUYER_EVIDENCE_HMAC_KEY or repository variable BUYER_EVIDENCE_HMAC_KEY_ID is absent.
- Store the signing key only as a protected GitHub Actions secret. Store its non-secret identifier as the repository variable BUYER_EVIDENCE_HMAC_KEY_ID.
- Never place the key in source, workflow arguments, artifacts, command output, or logs. The verifier reports only the key ID and signature result.
- HMAC is a shared-secret integrity mechanism, not a public-key non-repudiation signature. A buyer must receive the same secret through an authenticated out-of-band channel to verify independently. Never send it in the evidence ZIP or CI logs. An asymmetric signing migration is preferable for independent public verification.
- CI retains the buyer package for 30 days. The artifact name binds commit SHA, workflow Run ID and Run Attempt. CI downloads the retained artifact and verifies the downloaded bytes before the job succeeds.
- A successful integrity check does not prove deployment, operational acceptance, legal clearance, or commercial acceptance. Item 241 remains PARTIAL until the recipient verifies the exact downloaded package and records buyer-side acceptance.
