# Team 4 — owner approvals still required

Nothing in this file is granted. Each line names the input, the item it blocks, why it
cannot be produced from the repository, what is already prepared, and the owner of the
approval.

## Legal review — item 194

- Input: a lawyer's written review of the map/font/OSM licence obligations.
- Blocks: 194 (and keeps 191 at inventory-only scope).
- Why not here: licence clearance is a legal opinion; an SBOM and an inventory are
  evidence for a lawyer, never a substitute.
- Prepared: `docs/commercial/MAP_AND_FONT_LICENSE_INVENTORY.md`, corrected `NOTICE`,
  OpenFreeMap terms snapshot, SBOM bound to blob `f8965b37…`.
- Owner: you (external counsel).

## Independent security review — item 231

- Input: an external reviewer's signed report.
- Blocks: 231, and the "independent" half of 242.
- Why not here: an independent review cannot be self-issued.
- Prepared: CodeQL 0 open + 14 documented dismissals, secret scanning and push
  protection on, Trivy reports per image, ZAP baseline result, in-repo red-team evidence.
- Owner: you (choice of firm/reviewer).

## Attestation key rotation — item 198

- Input: a decision to rotate (or explicitly retain) the `#559` attestation key and the
  name of the person who signs off; rotation itself needs the store owners.
- Blocks: 198.
- Why not here: key custody lives in your GitHub/Vercel accounts; the runbook says the
  old Vercel key stays readable until an operator rotates both stores.
- Prepared: `docs/ops/RELEASE_ATTESTATION_KEY_MIGRATION.md` and a staged procedure that
  keeps the old key valid until the new one signs a release.
- Owner: you.

## Buyer-side acceptance — items 232, 235, 242

- Input: a buyer environment, hardware inventory, and the buyer's own final review.
- Blocks: 232, 235, 242, and the package-identity half of 241.
- Prepared: install/upgrade/restore scripts with acceptance runs on disposable hosts
  (items 224/225/233 evidence), signed release archive + Sigstore bundle, verifier
  scripts, and the ownership/ACL restore acceptance added this run.
- Owner: you (buyer relationship).

## Real alert channel — item 179

- Input: a production alert destination (email/Teams/webhook) and its credential.
- Blocks: 179.
- Why not here: sending to a real channel is an external side effect; the acceptance
  proves delivery only to a local sink.
- Prepared: `[opscore-backup-alert] ALERT_DELIVERY_PASS` in the DR acceptance run.
- Owner: you.

## Device items — 118, 119, 125, 126, 127, 128, 129, 130

- Input: physical Android and iOS devices (including a slow device), signing material
  for the release builds, and a screen-reader/keyboard pass.
- Blocks: all eight.
- Why not here: no device farm is attached to this environment and signing keys are not
  in the repository.
- Prepared: mobile contract suites (33/33), encrypted offline queue with tenant-scoped
  AAD, sync access policy tests, and the acceptance/install scripts.
- Owner: you.

## Secret-scanning hardening (not an item, a recommendation)

`secret_scanning_non_provider_patterns` and `secret_scanning_validity_checks` are
disabled at repository level. Enabling both raises coverage for custom credential shapes
and filters dead secrets. Owner: you (repository admin).
