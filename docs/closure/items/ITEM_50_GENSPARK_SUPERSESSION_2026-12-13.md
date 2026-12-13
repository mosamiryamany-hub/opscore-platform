# Item 50 — Genspark d71b1235 supersession

## Forensic finding
- `git cat-file -t d71b1235` → not a valid object
- GitHub API `GET /commits/d71b1235` historically returned HTTP 422
- No inventable patch content without the original source

## Professional alternative (no negative impact)
Treat the missing external patch reference as **input-unresolvable** and **superseded** by the current main backup/DR stack:
- `backend/scripts/self-hosted-backup-bundle.js`
- recovery portability tests
- B2 WORM off-host path proven live
- encrypted backup contracts on main

## Residual
If the original Genspark full SHA is later recovered, a differential review can be opened as a new change request without rolling back the current stack.
