<!-- measured=2026-12-14 base_main=a12941a2b7d069f9de8f760b95451c0c6367e801 branches=251 -->
# Branch Harvest Decisions

| Decision code | Meaning | Count |
|---|---|---|
| `NO_UNIQUE_COMMITS` | no commits ahead of main; nothing to harvest | 0 |
| `ALREADY_ABSORBED_PATCH_ID` | every commit present on main by patch-id; source retained | 41 |
| `PARTIALLY_ABSORBED` | some commits on main, remainder needs module review | 16 |
| `UNEXAMINED_UNIQUE_WORK` | unique commits present, module review not yet performed | 194 |

## Standing constraints honoured

- No value-bearing branch in this 251-head harvest inventory was deleted as part of the harvest.
- A separate hygiene note reports 13 branch deletions outside this harvest; per-branch original head SHA, merge-base, and zero-ahead proof are still missing, so those deletions are not certified by this decision table.
- No force-push to `main` or any value-bearing branch.
- `UNIFIED_CLOSURE_LEDGER_242.json` untouched.
- Every branch head tagged `archive/harvest/<branch>` and pushed, so each is restorable by tag.
