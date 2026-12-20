# Owner-hosted Cesium 3D Tiles

The Cesium viewer expects `tileset.json` at the configured owner-hosted URL `/world/3d-tiles/tileset.json`. This folder is intentionally not populated with invented geometry.

## Generate public OSM context tiles

1. Run `../osrm/prepare-egypt.sh` to download and checksum the Egypt OSM PBF.
2. Run `../osrm/prepare-egypt-3dtiles.sh`. It pins the MIT-licensed `map-zero@0.5.0` CLI and generates 3D Tiles locally from the Egypt extract.
3. Inspect the generated `tileset.json`, geographic bounds, tile count, and height-quality metadata. OSM building heights can be inferred when source height/levels tags are absent; these are contextual massing only, not verified building heights or customer BIM.
4. The generated `3d-tiles/` folder is mounted read-only into Caddy and served at `/world/3d-tiles/`. The Caddy rule serves only this public OSM-derived dataset and does not expose the PBF source or OSRM graph.
5. Configure Vercel `OPSCORE_3D_TILES_ORIGIN` to the bare HTTPS origin after the endpoint is live and CORS has been verified.

## Real enterprise 3D models

For facilities, warehouses, industrial plants, and customer assets, replace or augment OSM context with owner-authorized BIM/IFC/CityGML/photogrammetry exports. Validate CRS, vertical datum, units, source provenance, update date, coordinate precision, LOD, and license before tiling. Never publish customer/worker/asset-sensitive models to the public OSM tiles path. Sensitive 3D assets require a tenant-authorized signed tile gateway and per-tenant authorization; this public static path is only for public context.
