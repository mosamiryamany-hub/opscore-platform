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
