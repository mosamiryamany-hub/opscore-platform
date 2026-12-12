export function validateTechnicianTrailCollection(payload) {
  if (!payload || payload.type !== 'FeatureCollection' || !Array.isArray(payload.features)) {
    throw new Error('TECHNICIAN_TRAIL_GEOJSON_INVALID');
  }
  const validCoordinate = pair => Array.isArray(pair) && pair.length === 2
    && pair.every(Number.isFinite)
    && pair[0] >= -180 && pair[0] <= 180
    && pair[1] >= -90 && pair[1] <= 90;
  const features = [];
  for (const feature of payload.features.slice(0, 5000)) {
    const geometry = feature?.geometry;
    const coordinates = geometry?.coordinates;
    if (!['Point', 'LineString'].includes(geometry?.type) || !Array.isArray(coordinates)) continue;
    const valid = geometry.type === 'Point'
      ? validCoordinate(coordinates)
      : coordinates.length >= 2 && coordinates.every(validCoordinate);
    if (!valid) continue;
    const technicianId = typeof feature.properties?.technicianId === 'string'
      ? feature.properties.technicianId.trim()
      : '';
    if (!technicianId || technicianId.length > 128) continue;
    const rawCount = Number(feature.properties?.pointCount);
    const pointCount = Number.isFinite(rawCount) ? Math.max(1, Math.min(5000, Math.trunc(rawCount))) : 1;
    features.push({
      type: 'Feature',
      geometry: geometry.type === 'Point'
        ? { type: 'Point', coordinates: [...coordinates] }
        : { type: 'LineString', coordinates: coordinates.map(pair => [...pair]) },
      properties: { technicianId, pointCount }
    });
  }
  return { type: 'FeatureCollection', features };
}
