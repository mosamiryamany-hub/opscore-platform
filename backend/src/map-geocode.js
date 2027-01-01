'use strict';

/**
 * Same-origin geocoding via MapTiler (key stays on server).
 * Search text is sent to MapTiler; callers must not include unnecessary personal or sensitive data.
 * Returns normalized features; never echoes the API key or arbitrary provider fields.
 */

function readMaptilerKey(env = process.env) {
  const key = String(env.MAPTILER_API_KEY || env.OPSCORE_MAPTILER_API_KEY || '').trim();
  if (!key || !/^[A-Za-z0-9_-]{10,128}$/.test(key)) return '';
  return key;
}

function sanitizeQuery(q) {
  const s = String(q || '').trim().slice(0, 120);
  if (!s) return '';
  // Reject control chars and URL injection attempts
  if (/[\u0000-\u001f\u007f]/.test(s)) return '';
  return s;
}

function maptilerGeocodeUrl(query, key, limit = 5) {
  const q = sanitizeQuery(query);
  if (!q || !key) return null;
  const lim = Math.min(10, Math.max(1, Number(limit) || 5));
  return 'https://api.maptiler.com/geocoding/' + encodeURIComponent(q) + '.json?limit=' + lim + '&key=' + encodeURIComponent(key);
}

function normalizeGeocodeResponse(payload) {
  const features = Array.isArray(payload && payload.features) ? payload.features : [];
  return {
    type: 'FeatureCollection',
    provider: 'maptiler',
    features: features.slice(0, 10).map((f, i) => {
      const coords = f && f.center || (f && f.geometry && f.geometry.coordinates) || null;
      const lng = coords && Number(coords[0]);
      const lat = coords && Number(coords[1]);
      return {
        type: 'Feature',
        id: String((f && (f.id || f.properties && f.properties.ref)) || 'hit-' + i),
        geometry: Number.isFinite(lng) && Number.isFinite(lat)
          ? { type: 'Point', coordinates: [lng, lat] }
          : null,
        properties: {
          placeName: String((f && (f.place_name || f.place_name_en)) || (f && f.text) || '').slice(0, 200),
          kind: String((f && f.properties && f.properties.kind) || '').slice(0, 40)
        }
      };
    }).filter(f => f.geometry)
  };
}

module.exports = {
  readMaptilerKey,
  sanitizeQuery,
  maptilerGeocodeUrl,
  normalizeGeocodeResponse
};
