# Branch Harvest Report 012 — chore/internal-cleanup-gaps

- Branch head / PR #29: `db6afc53b4caaa499629e432c94602b0b0ce394c`
- Main comparison SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Merge base / PR base: `4b0424d2404c851500ede4fd23f53ea05ce4c244`
- Compare: 1 ahead / 1,187 behind; 10 changed paths.
- PR #29: closed unmerged as stale/superseded.
- Whole-branch disposition: `HOLD_FOR_EVIDENCE` because one unique i18n workflow specification remains unmerged.

## 1. Changed paths

| Path | Branch change | Current main result |
|---|---|---|
| `backend/RELEASE_COMPONENT_SHA256SUMS.txt` | modified | Main has a regenerated, later checksum inventory; branch snapshot is stale. |
| `backend/RELEASE_FILE_SHA256SUMS.txt` | modified | Main has a regenerated, later checksum inventory; branch snapshot is stale. |
| `backend/SALES_PACKAGE_MANIFEST.json` | modified | Branch generated 2026-11-11; main manifest generated 2026-12-11. Main is newer. |
| `backend/docs/contact-center/I18N_NATIVE_REVIEW_WORKFLOW.json` | added | **Absent on main**; unique workflow specification. |
| `backend/docs/verification/POSTGRES_HTTP_ACCEPTANCE_RESULT.json.sha256` | deleted | Current main has a regenerated checksum file; branch deletion must not be carried forward. |
| `backend/test/geomap.test.js` | modified | CSP-safe default regression is present on main in a later test file. |
| `backend/web/map-config.js` | modified | Byte-identical to main: `48293965dca906e648ea9cd3afb9c83d13d9f12f`. |
| `mobile/app.json` | modified | Branch version 0.1.16; main version 0.1.17 with newer iOS build metadata. |
| `mobile/eas.json` | modified | Main has stronger store distribution, Android app-bundle and iOS Release build configuration. |
| `mobile/package.json` | modified | Branch version 0.1.16; main 0.1.17 and newer scripts/configuration. |

No backend product service/API or SQL migration is added.

## 2. Feature-by-feature findings

### A. CSP-safe map defaults
**Classification: `DUPLICATE`.**

The map config is byte-identical to current main. The CSP regression test is present in current main's `backend/test/geomap.test.js`. PR #29 states these two map changes were ported via PR #92/#93; PR #93 was superseded by PR #96, which merged at `51c55fbba21fd06c871bab7efbc83cfe24d9a079`. PR #96 verified that external licensed tiles remain disabled by default and same-origin proxy mode stays internal.

### B. Native i18n review workflow
**Classification: `UNIQUE_PARTIAL`.**

The branch adds `backend/docs/contact-center/I18N_NATIVE_REVIEW_WORKFLOW.json`:
- MQM 2024 review threshold: zero major errors and at most two minor errors per 1,000 words.
- 89 keys, English source and Arabic target.
- Reviewer list is empty; Arabic status is `pending_native_review`.
- The file correctly prevents production qualification until a named native-speaker reviewer supplies reviewer ID, date and score.

This is a useful quality-governance specification but not an executed review, translation acceptance, workflow runner or completed feature. It is not present on main and should be retained pending a deliberate i18n owner/native-speaker review. Do not claim Arabic native review is complete.

### C. Mobile release/privacy configuration
**Classification: `MAIN_STRONGER`.**

The branch uses mobile version 0.1.16 and adds an empty `ios.privacyManifests.NSPrivacyAccessedAPITypes` block. PR #29 explicitly declined to merge this stale config because main already has `mobile/PrivacyInfo.xcprivacy` and the empty block could conflict with the native privacy manifest. Current main is 0.1.17 and has more complete EAS production settings (store distribution, AAB build type, Release iOS build configuration). No mobile config should be ported from this branch.

### D. Release checksums / package manifest
**Classification: `MAIN_STRONGER`.**

Branch checksums and package manifest were generated from an older source tree. Main contains later regenerated files; branch checksums must not be copied into a current release.

### E. Removed acceptance checksum
The branch removes `POSTGRES_HTTP_ACCEPTANCE_RESULT.json.sha256`, while current main contains a regenerated checksum file. Retain the main checksum and do not apply this deletion.

## 3. PR and evidence

PR #29 body states the branch was based on `4b0424d...`, not current main, and was closed as stale. It explicitly says:
- map changes were ported through PR #92/#93 and the merged replacement #96;
- the old mobile version/EAS config was not merged;
- current main's PrivacyInfo.xcprivacy is authoritative;
- release checksums/manifests must be regenerated from a reviewed current-main candidate;
- native-speaker review remains pending.

## 4. Decision

- Map CSP work: `DUPLICATE`, already on main.
- Mobile config/release artifacts: `MAIN_STRONGER`.
- Native i18n review JSON: `UNIQUE_PARTIAL`, retain pending review/decision.
- Whole branch: `HOLD_FOR_EVIDENCE`; do not delete until the unique i18n workflow specification is either deliberately ported/accepted or explicitly rejected and archived.
- No ledger, product source, release checksum or branch ref was changed by this report.

## 5. Evidence

- [Branch](https://github.com/mosamiryamany-hub/opscore-platform/tree/chore/internal-cleanup-gaps)
- [PR #29](https://github.com/mosamiryamany-hub/opscore-platform/pull/29)
- [Superseding map PR #96](https://github.com/mosamiryamany-hub/opscore-platform/pull/96)
- [Current main map config](https://github.com/mosamiryamany-hub/opscore-platform/blob/7124c7992e77a95e8ee3d20df51f1be61e7bd766/backend/web/map-config.js)
- [Current main mobile privacy manifest](https://github.com/mosamiryamany-hub/opscore-platform/blob/7124c7992e77a95e8ee3d20df51f1be61e7bd766/mobile/PrivacyInfo.xcprivacy)
