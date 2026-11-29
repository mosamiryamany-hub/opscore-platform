'use strict';

function normalizeLongitude(longitude) {
  const wrapped = ((longitude + 180) % 360 + 360) % 360 - 180;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

function readBound(bounds, method, property) {
  if (typeof bounds?.[method] === 'function') return Number(bounds[method]());
  return Number(bounds?.[property]);
}

/**
 * Convert MapLibre's possibly unwrapped longitude bounds to one or two
 * canonical WGS84 envelopes. Every returned envelope satisfies west < east,
 * so the existing signed viewport API can validate each request independently.
 */
export function splitViewportBounds(bounds) {
  const westRaw = readBound(bounds, 'getWest', 'west');
  const southRaw = readBound(bounds, 'getSouth', 'south');
  const eastRaw = readBound(bounds, 'getEast', 'east');
  const northRaw = readBound(bounds, 'getNorth', 'north');

  if (![westRaw, southRaw, eastRaw, northRaw].every(Number.isFinite)) return null;

  const south = Math.max(-90, southRaw);
  const north = Math.min(90, northRaw);
  if (south >= north) return null;

  const rawSpan = eastRaw - westRaw;
  if (!Number.isFinite(rawSpan)) return null;

  // A view at least one world wide is represented by one canonical envelope.
  if (Math.abs(rawSpan) >= 360) {
    return [{ west: -180, south, east: 180, north }];
  }

  // MapLibre may expose a wrapped interval (e.g. 170 to -170) or an
  // unwrapped interval (170 to 190). Both describe the same 20-degree view.
  const span = rawSpan < 0 ? rawSpan + 360 : rawSpan;
  if (!(span > 0 && span < 360)) return null;

  const west = normalizeLongitude(westRaw);
  const unwrappedEast = west + span;
  if (unwrappedEast <= 180) {
    return [{ west, south, east: unwrappedEast, north }];
  }

  const envelopes = [
    { west, south, east: 180, north },
    { west: -180, south, east: unwrappedEast - 360, north }
  ].filter(envelope => envelope.west < envelope.east);

  return envelopes.length ? envelopes : null;
}

/**
 * Build bounded requests for the signed map viewport endpoint.
 * A split view allocates 500 results per hemisphere so the merged collection
 * never exceeds the existing 1,000-feature client/API acceptance ceiling.
 */
export function buildViewportQueries(bounds) {
  const envelopes = splitViewportBounds(bounds);
  if (!envelopes) return null;

  const perEnvelopeLimit = envelopes.length === 1 ? 1000 : 500;
  return envelopes.map(envelope => new URLSearchParams({
    west: String(envelope.west),
    south: String(envelope.south),
    east: String(envelope.east),
    north: String(envelope.north),
    limit: String(perEnvelopeLimit)
  }));
}

/**
 * Merge the independently authorized half-viewport responses without exposing
 * duplicates at the split meridian or exceeding the global feature limit.
 */
export function mergeViewportFeatureRows(responses, maximum = 1000) {
  const cap = Number.isSafeInteger(maximum) ? Math.max(0, maximum) : 1000;
  const rows = [];
  if (cap === 0) return rows;
  const seenFeatureIds = new Set();

  for (const response of Array.isArray(responses) ? responses : []) {
    const features = Array.isArray(response?.spatialFeatures) ? response.spatialFeatures : [];
    for (const feature of features) {
      const rawId = feature?.id ?? feature?.featureId;
      const featureId = rawId == null ? '' : String(rawId);
      if (featureId && seenFeatureIds.has(featureId)) continue;
      if (featureId) seenFeatureIds.add(featureId);
      rows.push(feature);
      if (rows.length >= cap) return rows;
    }
  }
  return rows;
}
