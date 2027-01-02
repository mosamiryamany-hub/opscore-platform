# GIS / Digital Twin audit — 2027-01-02

Branch: `audit/gis-digital-twin-evidence-20270102`  
Base MapTiler work: PR #1341 (`fix/maptiler-full-streets-style-20270101` @ `f24f942f1835`)

## Source tests executed (no mocks)

| Suite | Result |
|-------|--------|
| `backend/test/map-geocode.test.js` | 9/9 PASS |
| `backend/test/dispatcher-map-layer-controls.test.js` | PASS |
| `backend/test/dispatcher-map-geofence-layer.test.js` | PASS |
| `backend/test/dispatcher-map-geojson.test.js` | PASS |
| `backend/test/dispatcher-live-trail-contract.test.js` | PASS |

## What is proven in source

- Geocode route is session + `read` scoped; credentials never return to the client.
- MapTiler key stays server-side; browser uses same-origin proxy paths.
- OSRM is owner-operated only; no public demo fallback in UI copy or contracts.
- `queryRenderedFeatures` is wired in `dispatcher-map.js` for feature, point, box, trails, and geofences.
- Layer toggles are label-associated; buttons now carry explicit `aria-label`s.

## What is NOT proven in this audit (honest gaps)

| Item | Status |
|------|--------|
| Browser E2E Tenant A vs B isolation with screenshots | **NOT RUN** — requires authenticated Production/Preview sessions and a headed browser harness against a live deploy of this SHA |
| `queryRenderedFeatures` screenshots / HTML report | **NOT RUN** — same dependency |
| GiST P50/P95/P99 under signed tenant context | **NOT RUN** — `gis-spatial-concurrency-postgis-gate.js` needs `OPSC_PG_TEST_URL` with PostGIS and a disposable database name; not available in this session |
| Live MapTiler tiles / glyphs / sprites | **NOT RUN** against Production with a real key in this session |
| Live OSRM routing + ETA | **NOT RUN** — requires `OSRM_BASE_URL` + owner allowlist |
| Digital Twin BIM/3D/SCADA live sensors | **NOT CLAIMED** — UI states owner-hosted 3D tiles only |

`productionCertification` remains false until the PostGIS concurrency gate and browser isolation reports are attached to the same SHA.

## Accessibility follow-up (2027-01-02)

- Root cause of browser-a11y failure: axe label-content-name-mismatch on dispatcher-map buttons where aria-label did not contain the visible button text.
- Fix: removed redundant aria-label from text buttons; retained aria-label only on the icon-only direction toggle.
- Live Tenant A/B isolation and GiST latency remain Unresolved in this branch.
