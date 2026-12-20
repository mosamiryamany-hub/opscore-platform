'use strict';

function buildH3FeatureCollection(h3, points, resolution = 7) {
  if (!h3 || typeof h3.latLngToCell !== 'function' || typeof h3.cellToBoundary !== 'function') throw new Error('H3_ENGINE_UNAVAILABLE');
  const level = Number(resolution);
  if (!Number.isInteger(level) || level < 0 || level > 15) throw new Error('H3_RESOLUTION_INVALID');
  if (!Array.isArray(points) || points.length > 10000) throw new Error('H3_POINT_LIMIT_EXCEEDED');
  const counts = new Map();
  for (const point of points) {
    const lat = Number(point?.latitude), lon = Number(point?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) continue;
    const cell = h3.latLngToCell(lat, lon, level);
    counts.set(cell, (counts.get(cell) || 0) + 1);
  }
  const features = [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([cell, count]) => {
    const boundary = h3.cellToBoundary(cell, true);
    if (!Array.isArray(boundary) || boundary.length < 3) throw new Error('H3_BOUNDARY_INVALID');
    const ring = boundary.map(pair => {
      if (!Array.isArray(pair) || pair.length < 2) throw new Error('H3_BOUNDARY_INVALID');
      const lon = Number(pair[0]), lat = Number(pair[1]);
      if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < -180 || lon > 180 || lat < -90 || lat > 90) throw new Error('H3_BOUNDARY_INVALID');
      return [lon, lat];
    });
    if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) ring.push([...ring[0]]);
    return { type: 'Feature', id: cell, geometry: { type: 'Polygon', coordinates: [ring] }, properties: { cell, pointCount: count, resolution: level } };
  });
  return { type: 'FeatureCollection', features };
}
module.exports = { buildH3FeatureCollection };
