# Item 38 — Migration numbering review (2026-12-17)

## Gate measurement (HEAD of this change set)

```
node backend/scripts/migration-numbering-gate.js
→ migrations=98 uniquePrefixes=96 range=000..098
  knownDuplicates=2 knownGaps=3 newViolations=0
```

## Known structural anomalies (frozen baseline)

| Kind | Values | Files / notes |
|------|--------|----------------|
| Gaps | 006, 007, 008 | Historical; no files ever numbered 006–008 in tree |
| Duplicate prefixes | 031, 081 | `031_digital_twin_chain_hardening.sql` + `031b_sessions_organization_id.sql`; `081_attachment_legal_holds.sql` + `081a_attachment_legal_holds_signed_rls.sql` |

## Engineering decision

- **Do not renumber** applied migrations on environments that already recorded these filenames in `schema_migrations`. Renumbering would break ledger parity and install-from-scratch vs upgrade paths.
- The gate **blocks any NEW gap or NEW duplicate** relative to `.numbering-baseline.json`.
- `newViolations=0` is a control signal, **not** commercial closure of item 38 by itself.

## Closure criteria remaining

1. Product/owner acceptance that the three gaps and two suffix-pair duplicates are permanent historical exceptions, **or**
2. A coordinated multi-environment renumber + ledger rewrite (explicit high-risk change, not in this PR).

Until (1) or (2): item 38 stays **PARTIAL** / not CLOSED.
