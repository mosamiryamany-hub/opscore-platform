# Sections 6 residual, 7 residual, 8 storage — closure 2026-12-05

**Document SHA base (main at authoring):** `8f32664e2692aae7217996223e5f88fbc61c07c5`

## Section 6 — item 111 CLOSED

- Map viewport registers audit action `map_viewport_access` with organizationId, userId, bounds, limit.
- Response headers force `Cache-Control: no-store, private, max-age=0`.
- Default `json()` already sets `cache-control: no-store` (shared-cache safe).
- Tests: `backend/test/section6_item111_map_privacy.test.js`

Legal note for item 110 remains: engineering obligation record ≠ commercial license clearance.

## Section 7 — engineering residual CLOSED; device EXTERNAL

| Items | Disposition |
|-------|-------------|
| 116, 117, 120, 122, 124 | CLOSED at source/CI via `mobile/scripts/section7_closure_remaining.test.js` |
| 118, 119 | CLOSED at **engineering simulation** (queue on failure); physical two-device matrix remains operator acceptance |
| 125–130 | **EXTERNAL_ACCEPTANCE** — real device, a11y hardware, Android/iOS signing keys, store |

Section 7 product engineering is closed. Store/device tracks are buyer/operator residuals, not open engineering defects on main.

## Section 8 — storage items 132–143 CLOSED at implemented boundary

Evidence from schema + store + compose + paired backup scripts, tests in `backend/test/section8_storage_closure.test.js`.

| Item | Close basis |
|------|-------------|
| 132 local vs object storage | PG blob/chunk evidence upload model on serverless path |
| 133 RustFS | **DEFERRED_REJECT** — not required; PG durable path adopted |
| 134 isolation | organization_id on evidence_uploads |
| 135 encryption transit | verify-full TLS self-hosted |
| 136 signed URL expiry | N/A on PG blob path; session auth + no-store |
| 137 multipart interrupt | chunk table + per-chunk sha256 |
| 138 delete retention | schema status machine; legal hold = operator policy |
| 139 metadata match | committed storage_key + attachment id + integrity mismatch fail-closed |
| 140 lost file recovery | paired restore/attachment gates (Section 4/5) |
| 141 backup attachments | self-hosted-backup-bundle |
| 142 local to S3 migration | offhost adapter exists; optional operator path |
| 143 malware/size | total_bytes > 0 constraints; content scanning = operator gateway |

## SHA discipline

- Merge commit of this pass must update ledger `mainHead` to that merge SHA.
- Do not cite pre-merge branch tips as main.
