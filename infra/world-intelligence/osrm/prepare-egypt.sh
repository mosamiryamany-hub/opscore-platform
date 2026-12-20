#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA="$ROOT/data"
IMAGE="ghcr.io/project-osrm/osrm-backend:v5.27.1"
PBF="egypt-latest.osm.pbf"
mkdir -p "$DATA"
command -v docker >/dev/null || { echo "Docker is required" >&2; exit 1; }
command -v curl >/dev/null || { echo "curl is required" >&2; exit 1; }
command -v md5sum >/dev/null || { echo "md5sum is required" >&2; exit 1; }
if [[ ! -s "$DATA/$PBF" ]]; then
  curl --fail --location --retry 5 --retry-all-errors "https://download.geofabrik.de/africa/$PBF" -o "$DATA/$PBF"
  curl --fail --location --retry 5 --retry-all-errors "https://download.geofabrik.de/africa/$PBF.md5" -o "$DATA/$PBF.md5"
fi
(cd "$DATA" && md5sum --check "$PBF.md5")
docker pull "$IMAGE"
docker run --rm -v "$DATA:/data" "$IMAGE" osrm-extract -p /opt/car.lua "/data/$PBF"
docker run --rm -v "$DATA:/data" "$IMAGE" osrm-partition /data/egypt-latest.osrm
docker run --rm -v "$DATA:/data" "$IMAGE" osrm-customize /data/egypt-latest.osrm
echo "OSRM Egypt MLD dataset prepared. Keep ./data private; never commit the PBF or generated graph files."
