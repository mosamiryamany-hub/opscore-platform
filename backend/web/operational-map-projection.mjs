'use strict';

/**
 * OpsCore Phase 2 — typed operational map projection (pure adapter).
 * Projects authorized source entity records into bounded GeoJSON features.
 * Does not fetch data, open network sockets, or invent coordinates.
 */

export const OPERATIONAL_ENTITY_TYPES = Object.freeze([
  'site',
  'facility',
  'warehouse',
  'store',
  'asset',
  'work_order'
]);

const ENTITY_ALIASES = Object.freeze({
  sites: 'site',
  site: 'site',
  facilities: 'facility',
  facility: 'facility',
  warehouses: 'warehouse',
  warehouse: 'warehouse',
  stores: 'store',
  store: 'store',
  assets: 'asset',
  asset: 'asset',
  work_orders: 'work_order',
  workOrders: 'work_order',
  work_order: 'work_order',
  workOrder: 'work_order'
});

/** Display-only property allowlist. Never emit secrets, tenant IDs, or emails. */
export const ALLOWED_DISPLAY_PROPERTIES = Object.freeze([
  'featureId',
  'entityType',
  'featureKey',
  'label',
  'status',
  'kind',
  'priority'
]);

export const DEFAULT_FEATURE_CEILING = 1000;

function asFiniteNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Validate WGS84 lon/lat. Rejects non-finite, out-of-range, and (0,0) placeholders.
 */
export function isValidOperationalCoordinate(longitude, latitude) {
  const lng = asFiniteNumber(longitude);
  const lat = asFiniteNumber(latitude);
  if (lng === null || lat === null) return false;
  if (Math.abs(lng) > 180 || Math.abs(lat) > 90) return false;
  // Null-island placeholder is never treated as a real operational location.
  if (lng === 0 && lat === 0) return false;
  return true;
}

export function normalizeEntityType(raw) {
  if (raw == null) return null;
  const key = String(raw).trim();
  if (!key) return null;
  const mapped = ENTITY_ALIASES[key] || ENTITY_ALIASES[key.toLowerCase()] || null;
  if (mapped && OPERATIONAL_ENTITY_TYPES.includes(mapped)) return mapped;
  const lower = key.toLowerCase();
  if (OPERATIONAL_ENTITY_TYPES.includes(lower)) return lower;
  return null;
}

function extractCoordinates(record) {
  if (!record || typeof record !== 'object') return null;

  if (record.geometry && record.geometry.type === 'Point' && Array.isArray(record.geometry.coordinates)) {
    const [lng, lat] = record.geometry.coordinates;
    if (isValidOperationalCoordinate(lng, lat)) return [Number(lng), Number(lat)];
  }

  const lng = asFiniteNumber(
    record.longitude ?? record.lng ?? record.lon ?? record.x ?? record.locationLongitude
  );
  const lat = asFiniteNumber(
    record.latitude ?? record.lat ?? record.y ?? record.locationLatitude
  );
  if (isValidOperationalCoordinate(lng, lat)) return [lng, lat];

  if (record.location && typeof record.location === 'object') {
    const locLng = asFiniteNumber(record.location.longitude ?? record.location.lng ?? record.location.lon);
    const locLat = asFiniteNumber(record.location.latitude ?? record.location.lat);
    if (isValidOperationalCoordinate(locLng, locLat)) return [locLng, locLat];
  }

  return null;
}

function stableFeatureId(entityType, record) {
  const raw =
    record.id ??
    record.featureId ??
    record.siteId ??
    record.assetId ??
    record.workOrderId ??
    record.warehouseId ??
    '';
  const id = String(raw).trim().slice(0, 160);
  if (!id) return null;
  return `${entityType}:${id}`;
}

function pickDisplayProperties(entityType, record, featureId) {
  const labelSource =
    record.label ??
    record.name ??
    record.title ??
    record.number ??
    record.workOrderNumber ??
    record.code ??
    '';
  const statusSource = record.status ?? record.state ?? '';
  const kindSource = record.kind ?? record.assetType ?? record.type ?? entityType;
  const prioritySource = record.priority ?? '';
  const featureKeySource = record.featureKey ?? record.slug ?? labelSource;

  const properties = {
    featureId,
    entityType,
    featureKey: String(featureKeySource ?? '').slice(0, 120),
    label: String(labelSource ?? '').slice(0, 160),
    status: String(statusSource ?? '').slice(0, 80),
    kind: String(kindSource ?? '').slice(0, 80),
    priority: String(prioritySource ?? '').slice(0, 40)
  };

  // Hard allowlist — drop anything not declared.
  const allowed = {};
  for (const key of ALLOWED_DISPLAY_PROPERTIES) {
    if (Object.prototype.hasOwnProperty.call(properties, key)) {
      allowed[key] = properties[key];
    }
  }
  return allowed;
}

/**
 * Project one source record into a typed Feature or null when invalid.
 */
export function projectOperationalRecord(record, options = {}) {
  if (!record || typeof record !== 'object') return null;
  const entityType = normalizeEntityType(options.entityType ?? record.entityType ?? record.type);
  if (!entityType) return null;
  const coordinates = extractCoordinates(record);
  if (!coordinates) return null;
  const featureId = stableFeatureId(entityType, record);
  if (!featureId) return null;
  return {
    type: 'Feature',
    id: featureId,
    geometry: { type: 'Point', coordinates },
    properties: pickDisplayProperties(entityType, record, featureId)
  };
}

/**
 * Deterministic truncation: keep first N features in input order, report metadata.
 */
export function applyFeatureCeiling(features, ceiling = DEFAULT_FEATURE_CEILING) {
  const limit = Number.isInteger(ceiling) && ceiling > 0 ? ceiling : DEFAULT_FEATURE_CEILING;
  const list = Array.isArray(features) ? features : [];
  const truncated = list.length > limit;
  const kept = truncated ? list.slice(0, limit) : list.slice();
  return {
    features: kept,
    truncation: {
      applied: truncated,
      limit,
      inputCount: list.length,
      outputCount: kept.length,
      omittedCount: Math.max(0, list.length - kept.length)
    }
  };
}

/**
 * Project heterogeneous authorized source payloads into one FeatureCollection.
 * Source may be:
 * - { sites: [...], warehouses: [...], assets: [...], workOrders: [...] }
 * - { items: [...] } with entityType on each item
 * - an array of records with entityType
 */
export function projectOperationalCollection(source, options = {}) {
  const ceiling = options.featureCeiling ?? DEFAULT_FEATURE_CEILING;
  const sequence = options.sequence == null ? null : Number(options.sequence);
  const features = [];
  const rejected = { invalidCoordinate: 0, unknownType: 0, missingId: 0 };

  function ingest(list, forcedType) {
    for (const record of Array.isArray(list) ? list : []) {
      const entityType = forcedType || normalizeEntityType(record?.entityType ?? record?.type);
      if (!entityType) {
        rejected.unknownType += 1;
        continue;
      }
      if (!extractCoordinates(record)) {
        // Distinguish missing id after coordinate check via project result
      }
      const projected = projectOperationalRecord(record, { entityType });
      if (!projected) {
        if (!normalizeEntityType(entityType)) rejected.unknownType += 1;
        else if (!extractCoordinates(record)) rejected.invalidCoordinate += 1;
        else rejected.missingId += 1;
        continue;
      }
      features.push(projected);
    }
  }

  if (Array.isArray(source)) {
    ingest(source, null);
  } else if (source && typeof source === 'object') {
    ingest(source.sites, 'site');
    ingest(source.facilities, 'facility');
    ingest(source.warehouses, 'warehouse');
    ingest(source.stores, 'store');
    ingest(source.assets, 'asset');
    ingest(source.workOrders ?? source.work_orders, 'work_order');
    ingest(source.items, null);
    ingest(source.records, null);
    if (Array.isArray(source.spatialFeatures)) {
      // Spatial rows may already carry entityType from the viewport API.
      for (const row of source.spatialFeatures) {
        const entityType = normalizeEntityType(row?.entityType);
        if (!entityType) {
          // Keep non-operational spatial geometry out of this projection.
          continue;
        }
        const projected = projectOperationalRecord(
          {
            id: row.id ?? row.featureId,
            entityType,
            name: row.featureKey ?? row.name,
            geometry: row.geometry,
            status: row.status,
            priority: row.priority
          },
          { entityType }
        );
        if (projected) features.push(projected);
        else rejected.invalidCoordinate += 1;
      }
    }
  }

  const { features: bounded, truncation } = applyFeatureCeiling(features, ceiling);
  return {
    type: 'FeatureCollection',
    features: bounded,
    meta: {
      sequence: Number.isFinite(sequence) ? sequence : null,
      truncation,
      rejected,
      entityTypes: OPERATIONAL_ENTITY_TYPES.slice()
    }
  };
}

/**
 * Stale-response gate: apply only when the response sequence is still current.
 */
export function shouldApplyProjectionResponse(responseSequence, currentSequence) {
  const response = Number(responseSequence);
  const current = Number(currentSequence);
  if (!Number.isFinite(response) || !Number.isFinite(current)) return false;
  return response === current;
}

/**
 * Assert projected feature properties contain no forbidden keys/values.
 */
export function assertProjectionPrivacy(featureCollection) {
  const forbidden = ['tenant', 'organization', 'email', 'password', 'token', 'secret', 'authorization', 'credential'];
  const json = JSON.stringify(featureCollection || {});
  for (const word of forbidden) {
    if (json.toLowerCase().includes(word)) {
      return { ok: false, reason: `forbidden_token:${word}` };
    }
  }
  for (const feature of featureCollection?.features || []) {
    const keys = Object.keys(feature.properties || {});
    for (const key of keys) {
      if (!ALLOWED_DISPLAY_PROPERTIES.includes(key)) {
        return { ok: false, reason: `property_not_allowlisted:${key}` };
      }
    }
  }
  return { ok: true };
}
