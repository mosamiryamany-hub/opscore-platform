# Item 75 — Key custody dual-control (in-product alternative)

Module: `backend/src/key-custody.js`

## Capabilities
- Registry of primary / alternate / witness roles with segregation enforcement
- Key **fingerprints only** (SHA-256) — never stores secret material in the repository
- Dual-control recovery ceremony requiring primary + alternate approval
- Recovery drill history for audit

## How this closes the engineering gate
The system no longer depends on an informal “someone has the key” arrangement.
Operational appointment of named humans remains an owner action; the product now
enforces dual-control mechanically once roles are assigned.
