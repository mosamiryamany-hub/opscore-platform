'use strict';

function normalizeOsrmRoute(route) {
  const geometry = route?.geometry;
  if (!geometry || geometry.type !== 'LineString' || !Array.isArray(geometry.coordinates)
    || geometry.coordinates.length < 2 || geometry.coordinates.length > 10000) {
    throw new Error('OSRM_ROUTE_FAILED');
  }
  const coordinates = geometry.coordinates.map(pair => {
    if (!Array.isArray(pair) || pair.length < 2) throw new Error('OSRM_ROUTE_FAILED');
    const lon = Number(pair[0]), lat = Number(pair[1]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < -180 || lon > 180 || lat < -90 || lat > 90) {
      throw new Error('OSRM_ROUTE_FAILED');
    }
    return [lon, lat];
  });
  const durationSeconds = Number(route.duration), distanceMeters = Number(route.distance);
  if (!Number.isFinite(durationSeconds) || durationSeconds < 0 || !Number.isFinite(distanceMeters) || distanceMeters < 0) {
    throw new Error('OSRM_ROUTE_FAILED');
  }
  return { durationSeconds, distanceMeters, geometry: { type: 'LineString', coordinates } };
}

module.exports = { normalizeOsrmRoute };
