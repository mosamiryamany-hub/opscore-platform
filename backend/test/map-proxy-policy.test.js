'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MAP_UPSTREAM_HOSTS,
  isAllowedMapUpstreamHost,
  resolveMapUpstreamTarget
} = require('../src/map-proxy-policy');

const KEY = 'maptiler_public_key_123';
const request = path => new URL(path, 'https://opscore.example');

test('map proxy policy permits only the two fixed HTTPS provider hosts', () => {
  assert.deepEqual(MAP_UPSTREAM_HOSTS, ['api.maptiler.com', 'tiles.openfreemap.org']);
  assert.equal(isAllowedMapUpstreamHost('api.maptiler.com'), true);
  assert.equal(isAllowedMapUpstreamHost('tiles.openfreemap.org'), true);
  assert.equal(isAllowedMapUpstreamHost('evil.example'), false);
  assert.equal(isAllowedMapUpstreamHost('127.0.0.1'), false);
});

test('MapTiler TileJSON and bounded vector tile coordinates resolve to fixed host URLs', () => {
  const tileJson = resolveMapUpstreamTarget(request('/api/v1/map/upstream/tiles.json?provider=maptiler'), KEY);
  assert.equal(new URL(tileJson).hostname, 'api.maptiler.com');
  assert.equal(new URL(tileJson).pathname, '/tiles/v3/tiles.json');
  assert.equal(new URL(tileJson).searchParams.get('key'), KEY);

  const tile = resolveMapUpstreamTarget(request('/api/v1/map/upstream/2/2/3.pbf?provider=maptiler'), KEY);
  assert.equal(new URL(tile).hostname, 'api.maptiler.com');
  assert.equal(new URL(tile).pathname, '/tiles/v3/2/2/3.pbf');
});

test('OpenFreeMap TileJSON, vector tiles and sprite variants resolve to the fixed host', () => {
  const tileJson = resolveMapUpstreamTarget(request('/api/v1/map/upstream/tiles.json?provider=openfreemap'));
  assert.equal(tileJson, 'https://tiles.openfreemap.org/planet');

  const tile = resolveMapUpstreamTarget(request('/api/v1/map/upstream/2/2/3.pbf?provider=openfreemap'));
  assert.equal(tile, 'https://tiles.openfreemap.org/planet/2/2/3.pbf');

  const sprite = resolveMapUpstreamTarget(request('/api/v1/map/upstream/sprite/sprite@2x.png?provider=openfreemap'));
  assert.equal(sprite, 'https://tiles.openfreemap.org/sprites/ofm_f384/sprite@2x.png');
});

test('font stacks with spaces and commas are safely encoded as path data', () => {
  const target = resolveMapUpstreamTarget(
    request('/api/v1/map/upstream/glyphs/Noto%20Sans%20Regular%2CNoto%20Sans%20Italic/0-255.pbf?provider=maptiler'),
    KEY
  );
  assert.equal(new URL(target).hostname, 'api.maptiler.com');
  assert.equal(new URL(target).pathname, '/fonts/Noto%20Sans%20Regular%2CNoto%20Sans%20Italic/0-255.pbf');
});

test('proxy policy rejects traversal, encoded separators, invalid ranges, and unbounded tiles', () => {
  const badPaths = [
    '/api/v1/map/upstream/%2e%2e/secret?provider=openfreemap',
    '/api/v1/map/upstream/%2e%2e%2fsecret?provider=openfreemap',
    '/api/v1/map/upstream/2/4/0.pbf?provider=openfreemap',
    '/api/v1/map/upstream/23/0/0.pbf?provider=openfreemap',
    '/api/v1/map/upstream/glyphs/Noto%20Sans/not-a-range.pbf?provider=openfreemap',
    '/api/v1/map/upstream/sprite/sprite.svg?provider=openfreemap'
  ];
  for (const path of badPaths) assert.equal(resolveMapUpstreamTarget(request(path), KEY), null, path);
  assert.equal(resolveMapUpstreamTarget(request('/api/v1/map/upstream/tiles.json?provider=evil'), KEY), null);
  assert.equal(resolveMapUpstreamTarget(request('/api/v1/map/upstream/tiles.json?provider=openfreemap&url=https://evil.example'), KEY), null);
  assert.equal(resolveMapUpstreamTarget(request('/api/v1/map/upstream/tiles.json?provider=maptiler'), ''), null);
});

test('provider selection never accepts a user-controlled hostname', () => {
  const target = resolveMapUpstreamTarget(request('/api/v1/map/upstream/tiles.json'));
  assert.equal(target, 'https://tiles.openfreemap.org/planet');
  assert.equal(resolveMapUpstreamTarget(request('/api/v1/map/upstream/https%3A%2F%2Fevil.example?provider=openfreemap')), null);
});
