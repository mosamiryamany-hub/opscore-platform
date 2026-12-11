# Team 4 — SBOM and licensing state (items 191, 193, 194, 201)

All numbers below are from the committed artefacts on this tree, not estimates.

## What is already proven

| Check | Result | Evidence |
|---|---|---|
| SBOM generation is deterministic | PASS (same 7b0a2020…593554B digest twice) | `node scripts/sbom-release-gate.js` on current main |
| Committed SBOM equals a fresh regeneration | PASS (593554 B = 593554 B) | same run |
| License inventory equals a fresh regeneration | PASS, only `source.commit` normalised | same run |
| Inventory binds to the SBOM blob | PASS — `f8965b376f137f0b06d370a18b4f43590634c47d` | same run |
| Inventory status | `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE` | inventory `status` field |

Component totals: **534 components, 15 distinct licence expressions**.

| Expression | Count |
|---|---|
| MIT | 466 |
| ISC | 28 |
| MPL-2.0 | 12 |
| BSD-3-Clause | 5 |
| Apache-2.0 | 4 |
| BSD-2-Clause | 4 |
| BlueOak-1.0.0 | 3 |
| 0BSD | 2 |
| (MIT OR CC0-1.0) | 2 |
| Unlicense | 2 |
| **NONE** | **2** |
| (BSD-3-Clause OR GPL-2.0) | 1 |
| (MIT OR Apache-2.0) | 1 |
| CC-BY-4.0 | 1 |
| Python-2.0 | 1 |

## Item 193 — the two components without a licence expression

`opscore-mobile@0.1.17` and `opscore-starter@0.11.62` are first-party packages with no
licence expression in their package metadata. They are not third-party software, so this
is a metadata gap, not an unknown obligation.

Change request (owner: team 3 for `mobile/package.json`, team 1 for `backend/package.json` —
the latter already carries `"license": "UNLICENSED"`, so only the SBOM generator's handling
of that value needs review):

- give `opscore-mobile` an explicit `"license": "UNLICENSED"` (or `LicenseRef-…` if you
  prefer a proprietary identifier) so the inventory reports an expression instead of `NONE`;
- re-run `node scripts/sbom-release-gate.js` afterwards; the committed SBOM and inventory
  must be regenerated in the same commit or the gate fails closed.

Only the rights holder can decide the actual grant; this change records the current
reality ("no licence granted") without creating one.

## Item 191 — NOTICE and licence texts

The `NOTICE` file already carries the map/font attributions (OpenFreeMap, OpenMapTiles,
OSM Liberty, Roboto) and `docs/commercial/MAP_AND_FONT_LICENSE_INVENTORY.md` records the
source-linked obligations. What is still missing is a machine-collected bundle of every
component's licence text (534 components) and the qualified legal review.

Recommended automation (owner: build tooling, not team 3's deployment files): a script that
walks the installed dependency trees and writes `THIRD_PARTY_LICENSES.txt`, failing when a
component has no discoverable licence file. It must run in CI where `node_modules` exists —
the repository checkout alone does not contain 534 package trees. Until it runs, 191 stays
at inventory scope.

## Item 194 — commercial licence review

Not possible here: a legal opinion about OpenFreeMap's terms, OpenMapTiles' design licence
(CC-BY-4.0) and font licences is the lawyer's call. The prepared material is the inventory
above, the corrected NOTICE and the terms snapshot referenced in
`docs/commercial/MAP_AND_FONT_LICENSE_INVENTORY.md`.

## Item 201 — reproducible builds

Proven at artefact level for the SBOM and the licence inventory (both byte-identical on
regeneration, above). Not proven for: signed Android/iOS binaries (needs signing material)
and Docker images (the build is not bit-reproducible because of timestamps and package
mirror drift; the container scan measures content, not reproducibility). The mobile
document `mobile/docs/REPRODUCIBLE_BUILDS.md` already states the device/signing limits.
