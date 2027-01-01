'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const g = require('../src/map-geocode');

test('sanitizeQuery trims and rejects control characters', () => {
  assert.equal(g.sanitizeQuery('  Cairo  '), 'Cairo');
  assert.equal(g.sanitizeQuery('a\u0000b'), '');
  assert.equal(g.sanitizeQuery(''), '');
});

test('maptilerGeocodeUrl encodes query and keeps key only in upstream URL builder', () => {
  const url = g.maptilerGeocodeUrl('Cairo Egypt', 'EKxAxCrcdNZ2y7klCuo7', 3);
  assert.match(url, /^https:\/\/api\.maptiler\.com\/geocoding\//);
  assert.match(url, /limit=3/);
  assert.equal(g.maptilerGeocodeUrl('', 'EKxAxCrcdNZ2y7klCuo7'), null);
  assert.equal(g.maptilerGeocodeUrl('Cairo', ''), null);
});

test('normalizeGeocodeResponse strips to placeName and coordinates', () => {
  const out = g.normalizeGeocodeResponse({
    features: [{
      id: '1',
      place_name: 'Cairo, Egypt',
      center: [31.23, 30.04],
      properties: { kind: 'place' }
    }]
  });
  assert.equal(out.provider, 'maptiler');
  assert.equal(out.features.length, 1);
  assert.equal(out.features[0].properties.placeName, 'Cairo, Egypt');
  assert.deepEqual(out.features[0].geometry.coordinates, [31.23, 30.04]);
});


test('geocode query length is bounded and provider limits are clamped', () => {
  const longQuery = 'C'.repeat(200);
  const url = g.maptilerGeocodeUrl(longQuery, 'EKxAxCrcdNZ2y7klCuo7', 99);
  assert.ok(url.includes(encodeURIComponent('C'.repeat(120))));
  assert.ok(url.endsWith('limit=10&key=EKxAxCrcdNZ2y7klCuo7'));
  assert.equal(g.maptilerGeocodeUrl('Cairo', 'EKxAxCrcdNZ2y7klCuo7', 0).includes('limit=5'), true);
  assert.equal(g.maptilerGeocodeUrl('Cairo', 'EKxAxCrcdNZ2y7klCuo7', -4).includes('limit=1'), true);
});

test('readMaptilerKey accepts supported env alias and rejects malformed credentials', () => {
  assert.equal(g.readMaptilerKey({ OPSCORE_MAPTILER_API_KEY: 'EKxAxCrcdNZ2y7klCuo7' }), 'EKxAxCrcdNZ2y7klCuo7');
  assert.equal(g.readMaptilerKey({ MAPTILER_API_KEY: 'bad key with spaces' }), '');
  assert.equal(g.readMaptilerKey({ MAPTILER_API_KEY: 'x'.repeat(129) }), '');
});

test('normalizeGeocodeResponse supports geometry coordinates and drops invalid locations', () => {
  const out = g.normalizeGeocodeResponse({
    features: [
      { properties: { ref: 'geometry-ref', kind: 'address' }, geometry: { coordinates: [29.9, 31.2] }, text: 'Fallback name' },
      { id: 'bad', center: ['not-a-number', 30], place_name: 'Invalid point' },
      { id: 'no-coordinates', text: 'No coordinates' }
    ]
  });
  assert.equal(out.features.length, 1);
  assert.equal(out.features[0].id, 'geometry-ref');
  assert.equal(out.features[0].properties.placeName, 'Fallback name');
  assert.deepEqual(out.features[0].geometry.coordinates, [29.9, 31.2]);
});

test('normalizeGeocodeResponse bounds provider results and field lengths', () => {
  const features = Array.from({ length: 15 }, (_, i) => ({
    id: i,
    center: [31 + i, 30],
    place_name: 'P'.repeat(250),
    properties: { kind: 'K'.repeat(60) }
  }));
  const out = g.normalizeGeocodeResponse({ features });
  assert.equal(out.features.length, 10);
  assert.equal(out.features[0].properties.placeName.length, 200);
  assert.equal(out.features[0].properties.kind.length, 40);
  assert.deepEqual(g.normalizeGeocodeResponse({ features: 'not-an-array' }).features, []);
});


test('geocode HTTP route requires a session and read scope, and never accesses tenant records', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'server.js'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'verification', 'SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json'), 'utf8'));
  const marker = "if (req.method === 'GET' && url.pathname === '/api/v1/map/geocode')";
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, 'the source-derived geocode route must exist');
  const end = source.indexOf("\n  if (req.method", start + marker.length);
  assert.notEqual(end, -1, 'geocode handler must end before the next API route');
  const handler = source.slice(start, end);
  assert.match(handler, /requireCtx\(req, res\)/, 'geocode requires an authenticated request context');
  assert.match(handler, /requireScope\(c, 'read'\)/, 'geocode is read-scoped');
  assert.match(handler, /mapGeocode\.readMaptilerKey\(process\.env\)/, 'provider key is read server-side');
  assert.match(handler, /mapGeocode\.maptilerGeocodeUrl\(q, key, 5\)/, 'query is bounded/encoded by the provider URL builder');
  assert.match(handler, /normalizeGeocodeResponse\(payload\)/, 'upstream response is reduced to normalized public fields');
  assert.match(handler, /private, max-age=60/, 'results use private caching');
  assert.match(handler, /MAP_GEOCODE_PROVIDER_UNCONFIGURED/);
  assert.match(handler, /MAP_GEOCODE_QUERY_INVALID/);
  assert.match(handler, /AbortSignal\\.timeout\\(5000\\)/, 'provider calls have a bounded timeout');
  assert.match(handler, /noStoreHeaders/, 'provider/configuration errors are not cached');
  assert.doesNotMatch(handler, /store\.|db\./, 'this endpoint must not read or mutate tenant database records');
  assert.doesNotMatch(handler, /console\.(?:log|info|warn|error)/, 'raw geocode queries must not be written to application logs');
  assert.equal(manifest.routes.some(route => route.method === 'GET' && route.path === '/api/v1/map/geocode'), false,
    'geocoding remains outside the signed tenant database-operation manifest because it does not access tenant records');
});

test('normalized geocode responses never echo provider credentials or arbitrary upstream properties', () => {
  const secret = 'test_maptiler_secret_987654';
  const out = g.normalizeGeocodeResponse({
    features: [{
      id: 'cairo',
      center: [31.23, 30.04],
      place_name: 'Cairo, Egypt',
      properties: { kind: 'place', apiKey: secret, raw: 'sensitive-upstream-field' },
      access_token: secret
    }]
  });
  const serialized = JSON.stringify(out);
  assert.equal(serialized.includes(secret), false);
  assert.equal(serialized.includes('sensitive-upstream-field'), false);
  assert.deepEqual(Object.keys(out.features[0].properties).sort(), ['kind', 'placeName']);
});
