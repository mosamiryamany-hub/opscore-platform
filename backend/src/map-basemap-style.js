'use strict';

const fs = require('fs');
const path = require('path');

let streetsCache = null;

function readDispatcherStreetMapKey(env = process.env) {
  const key = String(env.MAPTILER_API_KEY || env.OPSCORE_MAPTILER_API_KEY || '').trim();
  if (!key) return '';
  if (!/^[A-Za-z0-9_-]{10,128}$/.test(key)) return '';
  return key;
}

function buildCompactStreetLayers() {
  return [
    { id: 'background', type: 'background', paint: { 'background-color': '#f2efe9' } },
    { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water', paint: { 'fill-color': '#aadaff' } },
    { id: 'landcover', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover', paint: { 'fill-color': '#d0e8c8', 'fill-opacity': 0.55 } },
    { id: 'landuse', type: 'fill', source: 'openmaptiles', 'source-layer': 'landuse', paint: { 'fill-color': '#e6e2d6', 'fill-opacity': 0.45 } },
    { id: 'park', type: 'fill', source: 'openmaptiles', 'source-layer': 'park', paint: { 'fill-color': '#c8e6c9', 'fill-opacity': 0.6 } },
    { id: 'roads-casing', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', paint: { 'line-color': '#ffffff', 'line-width': 2.4 } },
    { id: 'roads', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', paint: { 'line-color': '#8b8b8b', 'line-width': 1.15 } },
    { id: 'buildings', type: 'fill', source: 'openmaptiles', 'source-layer': 'building', paint: { 'fill-color': '#d9d0c3', 'fill-opacity': 0.85 } },
    { id: 'boundary', type: 'line', source: 'openmaptiles', 'source-layer': 'boundary', paint: { 'line-color': '#9e9e9e', 'line-width': 0.8, 'line-dasharray': [2, 1] } },
    { id: 'place-label', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place', layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-size': 12 }, paint: { 'text-color': '#333333', 'text-halo-color': '#ffffff', 'text-halo-width': 1.2 } }
  ];
}

function loadMaptilerStreetsSameOriginStyle(stylePath) {
  if (streetsCache) return streetsCache;
  const file = stylePath || path.join(__dirname, 'map-styles', 'maptiler-streets-v2.same-origin.json');
  const raw = fs.readFileSync(file, 'utf8');
  streetsCache = JSON.parse(raw);
  return streetsCache;
}

function resetMaptilerStreetsStyleCache() {
  streetsCache = null;
}

function buildCompactSameOriginStyle(provider) {
  const p = provider === 'maptiler' ? 'maptiler' : 'openfreemap';
  return {
    version: 8,
    name: p === 'maptiler'
      ? 'OpsCore Streets (same-origin MapTiler proxy)'
      : 'OpsCore Streets (same-origin OpenFreeMap proxy)',
    sources: {
      openmaptiles: {
        type: 'vector',
        url: '/api/v1/map/upstream/tiles.json?provider=' + p
      }
    },
    glyphs: '/api/v1/map/upstream/glyphs/{fontstack}/{range}.pbf?provider=' + p,
    sprite: '/api/v1/map/upstream/sprite/sprite?provider=' + p,
    layers: buildCompactStreetLayers(),
    metadata: { 'opscore:mode': 'same-origin-proxy', 'opscore:provider': p }
  };
}

/**
 * Production basemap style. With a valid MapTiler key, returns the full Streets v2
 * style (~90 layers) vendored and rewritten to same-origin upstream paths.
 * Without a key, returns a light compact OpenFreeMap-compatible style.
 */
function buildSameOriginBasemapStyle(env = process.env) {
  const key = readDispatcherStreetMapKey(env);
  if (key) {
    try {
      return loadMaptilerStreetsSameOriginStyle();
    } catch {
      return buildCompactSameOriginStyle('maptiler');
    }
  }
  return buildCompactSameOriginStyle('openfreemap');
}

function assertStyleHasNoSecrets(style) {
  const blob = JSON.stringify(style);
  if (/api\.maptiler\.com/.test(blob)) throw new Error('STYLE_LEAKS_MAPTILER_HOST');
  if (/[?&]key=/.test(blob)) throw new Error('STYLE_LEAKS_API_KEY');
  return true;
}

module.exports = {
  readDispatcherStreetMapKey,
  buildCompactStreetLayers,
  loadMaptilerStreetsSameOriginStyle,
  resetMaptilerStreetsStyleCache,
  buildCompactSameOriginStyle,
  buildSameOriginBasemapStyle,
  assertStyleHasNoSecrets
};
