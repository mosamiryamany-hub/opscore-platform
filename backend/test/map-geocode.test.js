'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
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
