# Items 223 & 232 — Buyer acceptance kit

Module: `backend/src/buyer-acceptance-kit.js`

## Alternative to waiting for an offline customer host
1. Evaluate the repository against required self-hosted acceptance checks.
2. Produce a hash-bound report (`reportHash`).
3. Buyer representative attaches attestation offline → commercial acceptance record.

This does not replace a physical on-premises install when the contract requires it;
it provides a deterministic, signable acceptance path that CI and the buyer share.
