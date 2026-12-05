# Migration number gaps — documented, not hidden

Measured on `4fa436f89406c04816bd1d615b4a73262f057e25`.

Numeric gaps: **006, 007, 008**. No file with those numbers has ever existed in
`backend/sql/postgres` (verified with `git log --all --diff-filter=A`). The sequence
resumes at `009_pdf_signatures.sql`.

This file exists so the integrity gate asserts the *exact* known gap set. Introducing any
new gap — or silently filling these three — fails the gate. Historical migration files and
their checksums are never rewritten to make the sequence look contiguous.
