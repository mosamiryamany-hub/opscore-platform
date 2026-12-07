# Unified ledger main-pointer rebind — 2026-12-07

## Purpose

Align the authoritative unified closure ledger metadata pointer and its Markdown projection with the current repository `main` after PR #768.

## Exact pointer evidence

| Field | Previous | Current |
|---|---|---|
| JSON `main` pointer | `59cb1a1d744078aaabec52e0f4191089b094c990` | `35bcfd923d5edf5994d23a1232dbf51bdb9b1fba` |
| Markdown main pointer | `69460fbaf182d23d884f6af5a1e67e0de9c826c9` | `35bcfd923d5edf5994d23a1232dbf51bdb9b1fba` |

The previous JSON and Markdown pointers disagreed. This change corrects both to the exact current-main SHA.

## Ledger invariants checked

- Item count: 242; IDs are unchanged.
- Status counts are unchanged: CLOSED 77, PARTIAL 26, OPEN 64, BLOCKED 75.
- Item status changes: **0**.
- Evidence-row changes: **0**.
- Per-item revalidated count: **0**.
- CLOSED promotions: **0**.
- JSON continues to report `PENDING_ITEM_BY_ITEM_REVALIDATION`.
- No code, migrations, deployment config, secrets, PR status, or Git history were changed by this ledger-only branch.

## Interpretation

This is a metadata-pointer correction only. It does not certify any historical CLOSED row against the current main SHA, and it does not authorize treating CI success or a new main pointer as closure evidence. Each item still needs the evidence specified by its acceptance requirements.

The authoritative JSON also records the `latestPointerRebind` object with the previous JSON pointer, previous Markdown pointer, current main SHA, timestamp, and explicit zero-status-change assertions.
