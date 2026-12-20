#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DATA="$ROOT/data"
WORK="$ROOT/3dtiles-work"
OUT="$ROOT/3d-tiles"
PBF="$DATA/egypt-latest.osm.pbf"
command -v node >/dev/null || { echo "Node.js 22+ is required" >&2; exit 1; }
[[ -s "$PBF" ]] || { echo "Run ./prepare-egypt.sh first; missing $PBF" >&2; exit 1; }
node -e "if (Number(process.versions.node.split('.')[0]) < 22) process.exit(1)" || { echo "Node.js 22+ is required" >&2; exit 1; }
mkdir -p "$WORK"
npx --yes map-zero@0.5.0 build "$PBF" --out "$WORK/egypt.mapzero"
npx --yes map-zero@0.5.0 3dtiles "$WORK/egypt.mapzero"
[[ -s "$WORK/egypt.mapzero/3dtiles/tileset.json" ]] || { echo "3D Tiles generation did not produce tileset.json" >&2; exit 1; }
mkdir -p "$OUT"
STAGING="$ROOT/3d-tiles.staging"
rm -rf "$STAGING"
mkdir -p "$STAGING"
cp -a "$WORK/egypt.mapzero/3dtiles/." "$STAGING/"
cp "$PBF" "$STAGING/source-egypt-latest.osm.pbf"
printf '%s\n' '© OpenStreetMap contributors. Data is distributed under the Open Database License (ODbL).' > "$STAGING/ATTRIBUTION.txt"
printf '%s\n' 'Building heights may be inferred where source height/levels tags are missing. This is contextual geometry, not surveyed BIM or engineering truth.' > "$STAGING/DATA-QUALITY.txt"
rm -rf "$OUT.previous"
if [[ -d "$OUT" ]]; then mv "$OUT" "$OUT.previous"; fi
mv "$STAGING" "$OUT"
echo "Owner-hosted 3D Tiles generated at $OUT. Review source coverage and inferred-height quality before operational use."
