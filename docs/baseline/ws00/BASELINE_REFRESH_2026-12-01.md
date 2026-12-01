# WS-00 Source Baseline Refresh — 2026-12-01

**Observed:** 2026-12-01 (UTC)  
**Repository:** `mosamiryamany-hub/opscore-platform`  
**Method:** GitHub REST metadata and recursive Git tree reads. Read-only inspection; no runtime, Neon, Vercel, customer-host, or Production mutations.

## 1. Canonical source reference

| Field | Observed value |
|---|---|
| Default branch | `main` |
| Main SHA | `c9b3a5cc21990997cfa89a1e8625bb0a1170d076` |
| Prior closure-ledger main SHA | `10108717133b834d10f8a3457dc5b0c701e6ad7c` |
| Relationship | Current main is 4 commits ahead of the ledger's recorded SHA; the ledger SHA is its merge base |
| Recursive Git tree | 1,082 entries; `truncated=false` |

## 2. Current source-tree counts

| Inventory | Measured count |
|---|---:|
| PostgreSQL SQL migration files under `backend/sql/postgres/` | 76 |
| GitHub Actions workflow YAML files under `.github/workflows/` | 41 |
| Paths containing a `test` or `tests` directory segment | 218 |

The migration set observed on this main tip spans `000_canonical_schema.sql` through `077_webhook_retry_dlq.sql`. The count is a file count, not a claim that every migration has been executed successfully on a clean PostgreSQL 18 database.

## 3. Stale baseline PRs identified

These existing read-only inventory PRs are not current against today's main and must not be treated as accepted current-tip evidence:

| PR | Branch | Merge base | Ahead | Behind | Compare status |
|---:|---|---|---:|---:|---|
| #569 | `docs/ws00-source-baseline-20261130` | `54023cd9ec46594a36c696e033c9f1a38a83dc6f` | 1 | 7 | diverged |
| #570 | `docs/ws01-infrastructure-audit-20261130` | `54023cd9ec46594a36c696e033c9f1a38a83dc6f` | 1 | 7 | diverged |
| #571 | `docs/ws01-neon-ws02-compat-20261130` | `54023cd9ec46594a36c696e033c9f1a38a83dc6f` | 1 | 7 | diverged |

The PR #569 report records main as `54023cd9...`; PRs #570 and #571 likewise bind their evidence to that old tip. Their contents require re-verification after rebasing or regeneration; this refresh does not rebase or merge them.

## 4. Active backup/recovery stack observed

| PR | State | Base | Head SHA | Classification |
|---:|---|---|---|---|
| #581 | Open, Draft | `main` | `a2f8d45ae51695f425cf4649a713c5653b5771c4` | Paired encrypted DB + attachment recovery |
| #586 | Open, Draft | PR #581 branch | `f10961660acf6f627ef186e68134c5fdaa1b0ee1` | Off-host paired backup/restore |
| #593 | Open, Draft | PR #586 branch | `9586e94a71819cb1d4848be08d8e76155316d7d9` | Schedule, freshness watchdog, alerting |

**Metadata discrepancy:** PR #593's live head metadata reports `9586e94a...`, while its PR description contains a stale line identifying `9ff70b7e...` as the current head. The description must be reconciled before the PR is accepted.

PRs #575 and #558 (production HMAC visibility alternatives) are both closed and not merged. Their closure does not itself prove that the intended behavior exists on current main; the current workflow source still requires direct inspection.

## 5. Android preview status

The Android preview workflow associated with the #593 head was still in progress on attempt 2 at the last read. Job `142479743232` had completed dependency installation and native project generation, while `Build installable preview APK` remained in progress. No APK artifact or successful build is claimed by this baseline note.

## 6. Closure-ledger freshness warning

The current `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` was generated on 2026-11-30 and records main as `10108717133b...` with counts:

- CLOSED: 2
- PARTIAL: 23
- OPEN: 150
- BLOCKED: 67
- Total: 242

Because current main is four commits ahead, these counts are a **historical snapshot**, not a verified 2026-12-01 status. Do not carry the 2/242 closure ratio forward as current without reviewing changed code, open PR states, and new evidence against `c9b3a5cc...`.

## 7. What this refresh does and does not close

This addendum establishes a current main SHA, measured source-tree counts, identifies three stale baseline PRs, and records the active backup stack and metadata inconsistency.

It does **not** close WS-00. Remaining WS-00 work includes:
1. Reconcile the full open/closed PR inventory and branch relationships against current main.
2. Review overlapping implementation families and determine one canonical path per capability.
3. Regenerate dependency and release inventories from the current tip.
4. Reconcile every one of the 242 closure items against the current tree and current CI evidence.
5. Replace stale baseline claims only after their source evidence is rechecked.

**Safety boundary:** no merge, no main write, no Production mutation, no Neon mutation, no AWS/provider operation, and no buyer-acceptance claim was performed.


## 8. Current-main CI blockers observed on the refresh PR

The refresh PR (#594) is documentation-only (one changed file), but current-main CI still executes the full repository gates. The latest observed run has:

- `verify`: failed at the mobile dependency audit gate; preceding backend, release, provenance, security, and mobile source-contract steps passed.
- `digital-twin-postgres-18-postgis-acceptance / isolated-postgres-rls-and-http-acceptance`: passed on disposable PostgreSQL 18.
- `self-hosted-compose-fresh-db-acceptance`: skipped; this is not a pass.
- `vercel-source-verify`: failed at the same mobile dependency audit gate.
- `vercel-contract-verify`: failed because its source/deploy-bound acceptance dependency failed; the underlying disposable PostgreSQL acceptance itself passed.

The mobile audit log identifies the unaccepted root advisory as `cross-spawn <- GHSA-ghv9-86vm-4v8m` in both full and production dependency trees. The checked-in `mobile/audit-allowlist.json` has no entries. This is a real release-gate blocker and must be investigated in the dependency remediation/security workstream; it must not be bypassed by adding an undocumented or indefinite allowlist entry.

## 9. Android preview retry result

The second attempt of workflow run `46599110750` completed successfully on PR #593 head `9586e94a71819cb1d4848be08d8e76155316d7d9`:

- `android-preview`: `success`.
- Build and upload steps both completed successfully.
- Artifact: `opscore-mobile-android-preview`, 60,936,855 bytes.
- Artifact digest: `sha256:9ca8b8bf833de1789ac1e0e5c58b25285e04f9cee17f4c68e31e45f7317f8104`.
- Artifact ID: `15462909220`, not expired at the time checked.

This proves that a preview APK artifact was produced by that exact PR #593 workflow attempt. It does not prove Play Store signing, production release configuration, device-matrix acceptance, or mobile production readiness.

## 10. PR #593 metadata correction required

The PR body still states the obsolete head SHA `9ff70b7e3498604ee12e634ecd6d43517e934393`, while GitHub PR metadata and workflow evidence identify the actual head as `9586e94a71819cb1d4848be08d8e76155316d7d9`. Correct the PR description before independent review. This is metadata reconciliation only; it does not alter the branch code.
