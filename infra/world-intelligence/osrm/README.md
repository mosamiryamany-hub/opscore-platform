# OpsCore self-hosted routing service (Egypt)

This stack runs OSRM with Multi-Level Dijkstra (MLD) against a locally stored Geofabrik Egypt OpenStreetMap extract. OSRM and the map application are open-source; host compute, bandwidth, disk and RAM are not free infrastructure.

## Prepare the dataset

1. Provision an owner-controlled Linux host with Docker Compose, a public DNS name, inbound TCP 80/443 and enough memory/disk for an Egypt-wide OSRM graph. Start with at least 8 GB RAM and 30 GB free disk, then measure actual preprocessing peak memory before production sizing.
2. Copy `.env.example` to `.env`, point `OSRM_DOMAIN` at the host, set `ACME_EMAIL`, `OSRM_AUTH_USER`, and a strong password hash. Never commit `.env`.
3. Run `./prepare-egypt.sh`. It downloads the Egypt PBF, verifies the published MD5 checksum, and runs the pinned OSRM image's extract/partition/customize pipeline.
4. Generate a Caddy Basic Auth hash:
   ```sh
   docker run --rm caddy:2.10.2 caddy hash-password --plaintext 'REPLACE-WITH-A-LONG-RANDOM-PASSWORD'
   ```
5. Start with `docker compose up -d`. Only Caddy is exposed publicly; OSRM port 5000 remains on the private Docker network. Caddy terminates TLS and requires Basic Auth.
6. Verify externally:
   ```sh
   curl --fail --user 'opscore:YOUR_PASSWORD' 'https://route.example.com/route/v1/driving/31.2357,30.0444;31.2001,30.0136?overview=false'
   ```
7. Only after the service succeeds, configure encrypted Vercel Production variables `OSRM_BASE_URL=https://route.example.com`, `OSRM_AUTH_USER`, and `OSRM_AUTH_PASSWORD` through the protected owner-approved environment workflow. The backend adapter sends Basic Auth when both credentials are present and rejects partial credentials.

## Privacy and operational boundary

- Route coordinates go only to the owner-operated host; no customer/worker payload is sent to a third-party routing API.
- The host necessarily processes coordinates. Restrict access, rotate credentials, patch the host and monitor resource use.
- Update the Egypt extract through a staging download, checksum verification, graph rebuild and health-check before switching. Never overwrite the live graph in place.
- OSRM duration is a road-network estimate, not live traffic.
- Never commit `.env`, PBF extracts, OSRM graph files, TLS keys or credentials.

## Runtime acceptance required before closure

- TLS valid; Basic Auth rejects missing and invalid credentials.
- Route requests return valid GeoJSON for representative Egypt routes.
- Host health, memory, latency and disk monitored; concurrency/load test passed.
- OpsCore adapter success, timeout, breaker-open, invalid-coordinate, tenant isolation and no-provider fail-closed cases passed.
- Vercel Production endpoint and credentials encrypted, verified without echoing secrets, and tied to the protected deployment SHA.

## Optional owner-hosted 3D Tiles

The same Caddy host can serve generated OSM-derived 3D Tiles from `./3d-tiles` at `/world/3d-tiles/`. Run `./prepare-egypt-3dtiles.sh` after the Egypt PBF is prepared. The generated files remain outside Git and are served read-only without OSRM Basic Auth; this directory must contain only public OSM-derived geometry, never tenant/customer/worker data. CORS is restricted to `https://opscore-platform.vercel.app`. Set `OPSCORE_3D_TILES_ORIGIN` to the bare HTTPS origin in Vercel only after verifying the tileset is reachable. The Cesium viewer never falls back to a third-party scene.
