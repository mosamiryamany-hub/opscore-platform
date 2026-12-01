# WS-00 Branch, Tag and Release Inventory — 2026-12-01

## Repository baseline

- Current `main`: `c9b3a5cc21990997cfa89a1e8625bb0a1170d076` (commit time 2026-11-30 19:22:08Z).
- Branch search returned **575 unique branch refs across 7 pages**. No branches were deleted.
- Open PR count at the latest inventory pass: **37**.
- Branch-prefix counts:

| Prefix | Count |
|---|---:|
| `fix/` | 318 |
| `ops/` | 84 |
| `docs/` | 51 |
| `feat/` | 42 |
| `chore/` | 14 |
| `dependabot/` | 8 |
| `security/` | 8 |
| `ci/` | 7 |
| `test/` | 7 |
| `hardening/` | 5 |
| `closeout/` | 4 |
| no prefix | 4 |
| `integration/` | 3 |
| `audit/` | 2 |
| `evidence/` | 2 |
| `integrate/` | 2 |
| `release/` | 2 |
| `work/` | 2 |
| `buyer/`, `close/`, `commercial/`, `debug/`, `diagnose/`, `maintenance/`, `manus/`, `preview/`, `selfhosted/`, `verify/` | 1 each |
| **Total** | **575** |

The 575 branch names were independently compared with a fresh 7-page branch search: 575 live names, 575 CSV rows, 575 unique names, exact set match (no missing or extra names). The CSV records a 40-hex head SHA, protected flag and open-PR association for each row; all 575 rows have valid SHA syntax and no duplicate branch names. Five live head refs were sampled: four matched the recorded SHA; the documentation branch moved after the snapshot and is therefore stale by one commit. Last-commit timestamps/freshness for every branch were not captured, and all 575 head SHAs were not individually re-fetched. This is a verified name/count inventory and a point-in-time head register, not a full freshness or deletion audit. The large `fix/` and `ops/` populations contain historical experiments and should not be bulk-deleted. No branch cleanup was performed.

## Tags

Git refs returned **16 tags**. Every tag was compared to current main.

| Tag | Tag target / comparison to current main | Finding |
|---|---|---|
| `v0.11.62` | main +597 / 0 behind | Historical baseline |
| `v0.11.62-personal-bcd919ae836f` | main +91 / 0 behind | Personal/non-commercial release tag |
| `v0.11.62.6-production-head` | main +566 / 0 behind | Historical production-head label |
| `v0.11.62.7-production-head` | main +469 / 0 behind | Historical production-head label |
| `v0.11.62.8-commercial-closure` | main +438 / 0 behind | Historical draft release |
| `v0.11.62.9-commercial-closure` | main +437 / 0 behind | Historical tag |
| `v0.11.62.10-commercial-closure` | main +437 / 0 behind | Historical tag |
| `v0.11.62.11-commercial-closure` | main +437 / 0 behind | Historical tag |
| `v0.11.62.12-commercial-closure` | main +436 / 0 behind | Historical tag |
| `v0.11.62.13-commercial-closure` | main +435 / 0 behind | Historical tag |
| `v0.11.62.15-seller-source-closeout` | main +396 / 0 behind | Historical tag |
| `v0.11.62.16-commercial-source-package` | main +381 / 0 behind | Historical tag |
| `v0.11.62.17-commercial-source-package` | diverged: main +381 / tag +7 | Draft release tag |
| `v0.11.62.18-commercial-source-package` | diverged: main +381 / tag +41 | Draft prerelease tag |
| `v0.11.62.19-commercial-source-license` | main +111 / 0 behind | Same target commit as .20 |
| `v0.11.62.20-commercial-licensed` | main +111 / 0 behind | Latest commercial label, stale against main |

Latest tag .20 and .19 both point to the exact same commit `d62ec709a61446f8a8598bd2d4d23d8be9065630` (2026-11-24 11:00:35Z). The .20 tag is a lightweight ref to a commit; the underlying commit signature is GPG-verified, but that does not make the tag itself an annotated signed tag. Current main is 111 commits ahead of that target. No tag points at current main.

The .17 and .18 tags are divergent from main, not simple ancestors. No tag was moved or deleted.

## GitHub Releases

GitHub returned **10 releases**:

| Release | Draft? | Prerelease? | Published date | Assets |
|---|---:|---:|---|---:|
| `v0.11.62.17-commercial-source-package` | Yes | No | not published | 2 |
| `v0.11.62.16-commercial-source-package` | Yes | No | 2026-11-18 | 2 |
| `v0.11.62.18-commercial-source-package` | Yes | Yes | not published | 18 |
| `v0.11.62.8-commercial-closure` | Yes | No | 2026-11-16 | 0 |
| `v0.11.62.7-production-head` | Yes | No | 2026-11-16 | 0 |
| `v0.11.62.6-production-head` | Yes | No | 2026-11-13 | 0 |
| `v0.11.62` | Yes | No | 2026-11-12 | 3 |
| `v0.11.62-personal-bcd919ae836f` | No | No | 2026-11-25 | 4 |
| `v0.11.62.20-commercial-licensed` | No | No | 2026-11-24 | 1 |
| `v0.11.62.19-commercial-source-license` | No | No | 2026-11-24 | 0 |

There are 10 releases total: 3 non-draft and 7 drafts. The .18 draft contains 18 alternative package/statement/checksum assets from different workflow runs; it is not a single immutable candidate. The .16 release has a published timestamp but remains marked Draft.

### Latest commercial package tag/release (.20)

- Source commit: `d62ec709a61446f8a8598bd2d4d23d8be9065630`, GPG commit verification `verified=true`.
- Package asset: `OpsCore-v0.11.62.20.zip`, 2,745,208 bytes, SHA-256 `9d71436ddee61ee097903ac5ab6f9e66796481d93f36603d90414e91baaa3d5c`.
- Release body says 909 files and 496 SBOM components.
- The tag's `docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json` says `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE`, 496 components, 15 license expressions and 2 unclassified components.
- The tag includes `NO_LICENSE_GRANT_NOTICE.txt`, which states that no sale, delivery, redistribution, sublicensing, hosting or commercial exploitation is authorized until a written License Schedule is executed with the named buyer.
- The release body calls the package a commercial source license with L1/L2/L3 tiers, but the existence of a template, package or tag does not itself execute a buyer-specific License Schedule.
- The .20 release asset list contains only the ZIP; no separate Sigstore bundle or SHA256SUMS asset is attached. The commit is GPG-verified; do not conflate that with a package Sigstore signature.
- Current main's SBOM/license inventory is dated 2026-11-29 and contains 491 components, 15 license expressions and 2 unclassified components. It remains `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE`, `COMMERCIAL_CLEARANCE NOT ESTABLISHED`, `EXTERNAL_LEGAL_REVIEW NOT PERFORMED`, and `NOTICE ... NOT COMPLETE`.
- Current main is 111 commits ahead of the .20 tag commit. The .20 package is not the current main source package and its 496-component inventory is stale against current main's 491-component inventory.

### Personal release (.11.62)

The published personal release explicitly says `productionCertification=false`, `distributionAuthorized=false`, and `licenseGrant=NONE_PENDING_RIGHTS_HOLDER_DECISION`; it discloses no fresh PITR restore proof and waives buyer remnants only for personal/non-commercial scope. It must not be presented as a commercial buyer-accepted release.

## Section 1 consequences

1. All 573 branch names and 16 tags have been enumerated, but 573 branch commit SHAs/last-activity dates are not yet inventoried.
2. The latest commercial tag .20 is 111 commits behind current main and is on the same source commit as .19.
3. The .20 tag name/release title must not be interpreted as proof that a buyer license was granted; the tag itself contains the no-grant notice and legal inventory says clearance is not established.
4. There are 10 GitHub releases, 7 drafts; .18 has multiple alternative artifacts and should not be treated as one canonical release.
5. Release/package manifests must be regenerated from an exact current-main candidate after security and legal gates. No release was created, edited, promoted or deleted during this audit.

## Scope and limitations

- Branch refs: names/counts and point-in-time head SHA/protection/open-PR association; last-commit freshness not fully audited; no mass branch mutation.
- Tags: refs and main-relative comparisons; no retagging.
- Releases: metadata and asset manifest only; no archive bytes were downloaded or unpacked in this pass.
- No merge, main write, Production mutation, AWS operation, Neon probe or buyer acceptance was performed.
