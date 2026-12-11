# Team 2 response to the Team 4 security findings

Source: `docs/closure/team-4/CONTAINER_HARDENING_REQUEST.md` (Team 4 authored the changes; Team 2
implements the ones inside its scope and files a precise request for the rest).

## Finding 3 — map script had no sub-resource integrity (in scope: fixed here)

The Dispatcher Map loaded `https://unpkg.com/maplibre-gl@6.20.0/dist/maplibre-gl.mjs` with a
**dynamic** `import()`. A dynamic import cannot carry an `integrity` attribute at all, so the
"add `integrity=`" half of the request was not implementable as written; the durable fix is the
second option Team 4 offered — self-host the pinned build and serve it from the application origin.

What changed:

- `backend/scripts/vendor-maplibre.js` pins `maplibre-gl@6.20.0`, downloads the two browser
  assets once, and records `bytes`, `sha256` and `sha384` SRI for each in
  `backend/web/vendor/maplibre-gl/6.20.0/MANIFEST.json`.
- `backend/web/dispatcher-map.js` imports `/vendor/maplibre-gl/6.20.0/maplibre-gl.mjs`.
- `backend/web/dispatcher-map.html` links `/vendor/maplibre-gl/6.20.0/maplibre-gl.css`.
- `backend/test/vendor-maplibre-integrity.test.js` fails the build if the vendored bytes drift
  from the manifest, if the SRI cannot be recomputed, if any web asset reaches `unpkg.com` again,
  or if the two map files stop pointing at the vendored paths.

Vendored digests at the moment of writing:

| Asset | SRI |
|---|---|
| `maplibre-gl.mjs` | `sha384-DuR2y8bnIeEFo3Tp4r2J9SqN197QwqqBnSWgug70FtayOT+CtRKoHOrv2kU7KNI8` |
| `maplibre-gl.css` | `sha384-S+OnE5M4U3Qc2nR0RgljGrVs06xqfRg8L7uFk/pOF5+sRuSDG4oKkqKZmFrx7w09` |

`node scripts/vendor-maplibre.js --check` verifies without touching the network; that is what the
test uses, so the check works in a sandbox with no egress.

## Finding 1 — container base image and bundled npm (already applied on `main`)

Verified, not re-applied: `backend/docker/Dockerfile` on `main` already carries the exact change
requested — `apt-get update && apt-get -y upgrade` plus `npm install -g npm@11` in the
`runtime-base` stage, with the runtime user still `node`. The rclone install also now goes through
`backend/scripts/install-rclone.sh`. Nothing left for Team 2 here; acceptance is Team 4 re-running
`container-vulnerability-scan`.

## Finding 2 — HSTS and COEP headers (Team 1 owns the file; request below)

`backend/src/server.js` is Team 1's file, so this is a request, not an edit. Two changes are needed
and they are independent:

```diff
+  headers['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
+  headers['cross-origin-embedder-policy'] = 'credentialless';
```

`credentialless` is the right value now for the same reason Team 4 gave, and one more: the map
bundle is no longer third-party, so the only remaining cross-origin fetches are the OpenFreeMap
tiles and assets, which `credentialless` still allows without demanding CORP headers from them.

## Finding 2b — the CSP can now drop `unpkg.com` (Team 1 owns the file; request below)

With the map bundle served from the application origin, no page needs a third-party script origin.
This is a strict tightening and should land only after this PR is merged:

```diff
-  script-src 'self' https://unpkg.com;
-  style-src 'self' 'unsafe-inline' https://unpkg.com;
-  worker-src 'self' blob: https://unpkg.com;
+  script-src 'self';
+  style-src 'self' 'unsafe-inline';
+  worker-src 'self' blob:;
```

Keeping `worker-src 'self' blob:` matters: MapLibre starts its workers from blob URLs.

## Finding 4 — DAST summary path (owner: the workflow owner, not Team 2)

Noted, not changed here: `.github/workflows/dast-baseline.yml` is outside the Team 2 file set. The
diagnosis in the Team 4 request is correct — the scan writes `zap-out/report.json` but the summary
step looks for a differently-derived path, so the job fails even on a clean scan.
