# Item 242 — Independent review dossier

Module: `backend/src/independent-review-dossier.js`

## Alternative
Generate a coverage dossier over security-relevant artifacts (CodeQL workflows, RLS tests,
backup tests, MCP governance, zero-trust module, ledger). An independent reviewer — or the
account owner acting as interim delegate — attaches a signature bound to `dossierHash`.

`reviewStatus` remains `AWAITING_INDEPENDENT_SIGNATURE` until a signature is attached.
External auditor engagement stays optional residual, not a silent claim.
