# Owner input requests — 2026-12-11

Every remaining PARTIAL item that cannot be closed from the repository alone, with
the exact input each one needs, why, and what is already prepared on our side.
Prepared by the closure run; nothing here is a claim that the input was received.

| Item | What is needed | Why it cannot be done from the repository | Prepared on our side |
|---|---|---|---|
| 199, 162, 234 | One production deployment from current `main` (Vercel) | The deploy job requires `AUTHORIZE_PRODUCTION_RELEASE` + `I_AUTHORIZE_PRODUCTION_DEPLOYMENT` and a Vercel credential that this agent does not hold | Release pipeline green, signed artifact + manifest produced (run 48776841317), acceptance evidence bound to the candidate head |
| 163 | The customer domains and the DNS records you want pointed at OpsCore, plus the TLS decision (per-domain or wildcard) | DNS zone control is with you; the platform cannot create records in your registrar | Multi-tenant host routing and certificate handling already in the codebase; only the live records are missing |
| 164 | The physical QR labels/devices intended for customers (or approval to generate printable sheets only) | A device-level QR test needs the actual printed/scanned label | QR rendering and per-customer payload generation exist; the visual/print spec is what we would set with you |
| 159 | A Telegram Bot token, the bot username, and the public webhook base URL | Bot creation is tied to your Telegram account | Receiver-side signature/timestamp/replay verification is now implemented and tested (item 157); the inbound HTTP wiring lands with the token |
| 194 | A lawyer's written review of the map/font/OSM licence obligations | Licence clearance is a legal opinion, not an engineering check | Source-linked inventory `docs/commercial/MAP_AND_FONT_LICENSE_INVENTORY.md`, corrected NOTICE, and the OpenFreeMap terms recorded |
| 231 | An independent external security review (firm or reviewer of your choice) and its signed report | An independent audit cannot be self-issued | In-repo red-team evidence, CodeQL + secret scanning clean, complete alert disposition, container scan with dated exceptions |
| 233, 241 | A buyer-side environment and the buyer-held key/material used to verify the delivered package | "Received equals tested" needs a second party | Verification scripts, tamper tests, signed release archive and Sigstore bundle |
| 221 | Physical Android and iOS devices on a field-like network | Device-matrix and store-install results cannot be simulated | Mobile contract suites green; device-only flows (biometrics, encrypted queue, store install) are the residual |
| 198 | A decision on the `#559` attestation key: rotate now or keep the current key, and who signs off | Key custody belongs to you | Migration runbook in `docs/ops/RELEASE_ATTESTATION_KEY_MIGRATION.md` |
| 148 | A window for a production-like concurrent worker/load test | Real concurrency needs a live target and your go-ahead on traffic | Lease/`SKIP LOCKED`, backoff and DLQ behaviour are implemented and unit-tested |

## Values that never belong in chat

For 199/162/234 the Vercel credential is requested through the secure-input card in
the conversation. If a Telegram bot token (159) or any other credential is needed,
it is requested the same way — never pasted into the chat.
