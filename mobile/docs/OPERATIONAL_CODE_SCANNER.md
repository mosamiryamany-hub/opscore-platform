# Operational Asset and Material Code Scanner

## Purpose

The operational scanner is a read-only inventory lookup inside the mobile Mission Room. It is intentionally separate from the server-enrollment QR/deep-link flow in `LoginGate`.

## Supported identifiers

The scanner accepts an exact operational identifier and resolves it only within the signed-in organization:

- **Assets:** internal asset ID or exact external reference.
- **Materials:** canonical WMS item ID or exact material SKU; an older legacy part ID is accepted only when it has an explicit active mapping to that WMS item.

The backend returns one of three explicit outcomes:

- `matched`: exactly one asset or material record was found.
- `not_found`: no exact record exists in the current organization.
- `ambiguous`: the code identifies more than one record; the UI does not guess.

For a material match, the response includes canonical WMS available quantity and read-only quantities only for warehouses at the caller's exact granted sites.

## Security and data behavior

- The API is `GET /api/v1/operational-codes?code=...` and requires a real authenticated employee session plus read scope. Read-scoped API keys are rejected and the denial is auditable; customer portal tokens do not authenticate this WMS surface.
- Asset matches are limited to the caller's active, exact site grants. A sector-only grant does not reveal assets at every site.
- Material identity is resolved from canonical WMS `sc_items` records with an active sector assignment and a persisted sector or exact-site grant. Legacy part IDs resolve only through an explicit active `legacy_part_wms_item_mappings` row to that canonical WMS item. Unmapped legacy parts are not exposed as authoritative inventory.
- Available quantity is calculated from `sc_stock_balances` as on-hand minus reserved. Location rows are limited to active warehouses at the caller's exact granted sites and matching item sector; ungranted site stock is never aggregated.
- Lookup queries remain constrained by the authenticated organization. Duplicate asset references and asset/material code collisions fail closed as ambiguous.
- Server-setup/deep-link URLs, structured JSON payloads, control characters, and malformed/oversized codes are rejected. Plain text is treated only as an exact operational identifier; this scanner never calls invitation acceptance, account creation or server enrollment.
- Scanning does not create records, reserve stock, change quantities, or write inventory events.
- The endpoint uses the signed read path when the signed-assets read policy is enabled.

## Verification

Backend HTTP acceptance covers exact asset lookup under an active site grant, canonical WMS SKU and explicitly mapped legacy-ID lookup, on-hand-minus-reserved quantities, unmapped legacy rejection, API-key denial, malformed URL rejection, and cross-tenant non-disclosure. Mobile source tests cover scanner controls, payload normalization and the operational lookup contract. The PR acceptance run must pass on its exact head before this source-level evidence is considered merged.

## Device acceptance still required

The source and automated tests do not prove camera behavior on physical devices. Android and iOS acceptance must still verify camera permission prompts, QR and supported 1D/2D barcode recognition, app resume/cancel behavior, and the lookup experience on a real device. Network-loss behavior is currently explicit: lookup requires a server connection; offline operational-code lookup is not claimed or certified.


## V8 native gallery correction

Expo Camera 58's upstream iOS image scanner uses a QR-only CIDetector even when other barcode types are requested. The deterministic postinstall adapter `scripts/patch-expo-camera-gallery.js` replaces only that native image-scan handler with Apple Vision, requests the selected symbologies, preserves image orientation, normalizes UPC-A, and rejects remote URLs. Camera view, permissions, and concurrency settings are not changed. Unknown upstream structure or modified adapter output fails closed; repeated application is idempotent.

Camera and gallery now request the same barcode list on both platforms. Empty, corrupt, unsupported, multiple-code, denied-permission and cancelled selections do not invent results or mutate inventory. Native compilation and physical-device barcode fixtures remain separate evidence gates; source assertions are not device acceptance.


## Signed transaction coverage extension

The previous signed-assets predicate did not admit `/api/v1/operational-codes`, so merely calling that predicate did not enable the wrapper. V8 explicitly adds this exact GET to the policy and inventory, extends the bounded proof matrix from 67 to 68, and adds real per-tenant HTTP lookups of owned and foreign asset IDs, asserting the signed-transaction header and foreign-row non-disclosure. The new route cannot gain a PASS from a counter or an assets-list result. Production remains NOT_VERIFIED until this extended matrix is executed on its exact deployment; historical 67-route measurements are not rewritten or reused.
