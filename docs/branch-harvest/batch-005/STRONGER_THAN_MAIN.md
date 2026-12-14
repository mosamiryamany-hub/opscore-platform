# BATCH 005 — Branch Implementations Stronger Than Main

Strictly: **none proven byte-level stronger.** Two candidates documented:
- F-005-05 (branch 084 alert-delivery test + hardening): main lacks the test file entirely, so the branch implementation is *more complete* here — also listed under BRANCH_UNIQUE_NOT_ON_MAIN.
- F-005-01 (branch 083 Dockerfile npm-removal hardening): main has evolved the Dockerfile since; whether main retained that specific hardening step needs one targeted diff before any retirement decision.
