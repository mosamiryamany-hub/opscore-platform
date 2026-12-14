# BATCH 005 — Duplicates and Overlaps

| Family | Branches | Overlap |
|---|---|---|
| Ledger rebind churn (F-005-09) | 091, 093, 094, 095, 096, 097, 098, 099 | same `UNIFIED_CLOSURE_LEDGER_242` + root closure docs at older intermediate states; 099 alone contains 8 identical rebind commits |
| Container scan (F-005-01) | 083, 087 | exceptions register touched by both; the finalized workflow lives on main |
| DAST chain (F-005-02) | 088→089→090 | one workflow evolved in 3 steps; main holds the end state |
| License bundle (F-005-03) | 085, 086 | 085 documents state; 086 ships generator + artifacts |
| Cross-batch | 095 (vs earlier-batch harvest report) | same branch already covered in a prior batch — not double-counted |
