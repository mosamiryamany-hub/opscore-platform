'use strict';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const styleMod = require('../src/map-basemap-style');
const policy = require('../src/map-proxy-policy');

beforeEach(() => {
  styleMod.resetMaptilerStreetsStyleCache();
});

test('vendored MapTiler Streets same-origin style is complete and host-free', () => {
  const stylePath = path.join(__dirname, '..', 'src', 'map-styles', 'maptiler-streets-v2.same-origin.json');
  assert.ok(fs.existsSync(stylePath), 'full streets style file must exist');
  const style = JSON.parse(fs.readFileSync(stylePath, 'utf8'));
  assert.equal(style.version, 8);
  assert.ok(Array.isArray(style.layers) && style.layers.length >= 80, 'expected full streets layer set (≥80), got ' + style.layers.length);
  styleMod.assertStyleHasNoSecrets(style);
  assert.match(String(style.glyphs || ''), /\/api\/v1\/map\/upstream\/glyphs/);
  assert.match(String(style.sprite || ''), /\/api\/v1\/map\/upstream\/sprite/);
  const planet = style.sources && (style.sources.maptiler_planet || style.sources.openmaptiles);
  for (const [sourceId, source] of Object.entries(style.sources || {})) {
    assert.ok(source && typeof source === 'object', 'source ' + sourceId + ' must be an object');
    if (source.type === 'vector') assert.ok((typeof source.url === 'string' && source.url) || (Array.isArray(source.tiles) && source.tiles.length), 'vector source ' + sourceId + ' must declare url or tiles');
  }
  assert.equal(style.sources.maptiler_attribution, undefined, 'attribution must belong to a valid tile source, not an unused incomplete vector source');
  assert.match(String(planet?.attribution || ''), /MapTiler/);
  assert.ok(planet && /\/api\/v1\/map\/upstream\/tiles\.json/.test(String(planet.url || '')), 'vector source must use same-origin tiles.json');
});

test('map-proxy-policy routes MapTiler general and streets sprites', () => {
  const key = 'EKxAxCrcdNZ2y7klCuo7';
  const general = policy.resolveMapUpstreamTarget(
    new URL('https://opscore.local/api/v1/map/upstream/sprite/general.json?provider=maptiler'),
    key
  );
  assert.match(String(general || ''), /sprites\/general\/sprite\.json/);
  const streets = policy.resolveMapUpstreamTarget(
    new URL('https://opscore.local/api/v1/map/upstream/sprite/sprite.json?provider=maptiler'),
    key
  );
  assert.match(String(streets || ''), /maps\/streets-v2\/sprite\.json/);
  const tile = policy.resolveMapUpstreamTarget(
    new URL('https://opscore.local/api/v1/map/upstream/10/512/384.pbf?provider=maptiler'),
    key
  );
  assert.match(String(tile || ''), /tiles\/v3\/10\/512\/384\.pbf/);
});

test('buildSameOriginBasemapStyle returns full streets when key is present', () => {
  const style = styleMod.buildSameOriginBasemapStyle({
    MAPTILER_API_KEY: 'EKxAxCrcdNZ2y7klCuo7'
  });
  assert.ok(style.layers.length >= 80, 'full streets expected with key');
  styleMod.assertStyleHasNoSecrets(style);
  assert.match(JSON.stringify(style.metadata || {}), /maptiler|streets/i);
});

test('buildSameOriginBasemapStyle returns light compact style without key', () => {
  const style = styleMod.buildSameOriginBasemapStyle({});
  assert.ok(style.layers.length >= 7 && style.layers.length < 40, 'compact fallback without key');
  assert.equal(style.layers[0].paint['background-color'], '#f2efe9');
  styleMod.assertStyleHasNoSecrets(style);
  assert.match(style.sources.openmaptiles.url, /provider=openfreemap/);
});

test('readDispatcherStreetMapKey rejects empty and malformed keys', () => {
  assert.equal(styleMod.readDispatcherStreetMapKey({}), '');
  assert.equal(styleMod.readDispatcherStreetMapKey({ MAPTILER_API_KEY: 'short' }), '');
  assert.equal(styleMod.readDispatcherStreetMapKey({ MAPTILER_API_KEY: 'not valid key!!' }), '');
  assert.equal(
    styleMod.readDispatcherStreetMapKey({ MAPTILER_API_KEY: 'EKxAxCrcdNZ2y7klCuo7' }),
    'EKxAxCrcdNZ2y7klCuo7'
  );
});

test('assertStyleHasNoSecrets rejects leaked hosts and keys', () => {
  assert.throws(() => styleMod.assertStyleHasNoSecrets({ glyphs: 'https://api.maptiler.com/fonts/x' }), /STYLE_LEAKS/);
  assert.throws(() => styleMod.assertStyleHasNoSecrets({ url: '/x?key=secret' }), /STYLE_LEAKS/);
});

test('server.js keeps historical basemap function names for contracts', () => {
  const server = fs.readFileSync(path.join(__dirname, '..', 'src', 'server.js'), 'utf8');
  assert.match(server, /function buildDispatcherStreetLayers\(\)/);
  assert.match(server, /function buildSameOriginBasemapStyle\(\)/);
  assert.match(server, /map-basemap-style/);
});


test('loadMaptilerStreetsSameOriginStyle caches parsed style until reset', () => {
  const os = require('os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-map-style-'));
  const first = path.join(dir, 'first.json');
  const second = path.join(dir, 'second.json');
  try {
    fs.writeFileSync(first, JSON.stringify({ version: 8, name: 'first', layers: [] }));
    fs.writeFileSync(second, JSON.stringify({ version: 8, name: 'second', layers: [] }));
    const loadedFirst = styleMod.loadMaptilerStreetsSameOriginStyle(first);
    const loadedAgain = styleMod.loadMaptilerStreetsSameOriginStyle(second);
    assert.equal(loadedFirst.name, 'first');
    assert.equal(loadedAgain.name, 'first');
    styleMod.resetMaptilerStreetsStyleCache();
    assert.equal(styleMod.loadMaptilerStreetsSameOriginStyle(second).name, 'second');
  } finally {
    styleMod.resetMaptilerStreetsStyleCache();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('compact style provider selection is restricted to the known MapTiler or OpenFreeMap values', () => {
  const maptiler = styleMod.buildCompactSameOriginStyle('maptiler');
  const fallback = styleMod.buildCompactSameOriginStyle('unexpected-provider');
  assert.equal(maptiler.metadata['opscore:provider'], 'maptiler');
  assert.match(maptiler.sources.openmaptiles.url, /provider=maptiler/);
  assert.equal(fallback.metadata['opscore:provider'], 'openfreemap');
  assert.match(fallback.sources.openmaptiles.url, /provider=openfreemap/);
  assert.ok(styleMod.buildCompactStreetLayers().some(layer => layer.id === 'roads'));
});


test('map proxy rejects traversal, encoded control characters and unapproved query parameters', () => {
  const key = 'EKxAxCrcdNZ2y7klCuo7';
  assert.equal(policy.resolveMapUpstreamTarget(new URL('https://opscore.local/api/v1/map/upstream/tiles.json?provider=maptiler&key=attacker'), key), null);
  assert.equal(policy.resolveMapUpstreamTarget(new URL('https://opscore.local/api/v1/map/upstream/%2e%2e%2fsecret?provider=maptiler'), key), null);
  assert.equal(policy.resolveMapUpstreamTarget(new URL('https://opscore.local/api/v1/map/upstream/23/0/0.pbf?provider=maptiler'), key), null);
  assert.equal(policy.resolveMapUpstreamTarget(new URL('https://opscore.local/api/v1/map/upstream/10/1024/384.pbf?provider=maptiler'), key), null);
  assert.equal(policy.resolveMapUpstreamTarget(new URL('https://opscore.local/api/v1/map/upstream/tiles.json?provider=unknown'), key), null);
  assert.equal(policy.resolveMapUpstreamTarget(new URL('https://opscore.local/api/v1/map/upstream/tiles.json?provider=maptiler'), 'short'), null);
});

test('map proxy routes safe glyphs and OpenFreeMap sprites to fixed allowlisted hosts', () => {
  const glyph = policy.resolveMapUpstreamTarget(new URL('https://opscore.local/api/v1/map/upstream/glyphs/Open%20Sans%20Regular/0-255.pbf?provider=openfreemap'));
  assert.match(glyph, /^https:\/\/tiles\.openfreemap\.org\/fonts\//);
  assert.equal(policy.resolveMapUpstreamTarget(new URL('https://opscore.local/api/v1/map/upstream/sprite/sprite.svg?provider=openfreemap')), null);
  assert.equal(policy.isAllowedMapUpstreamHost('tiles.openfreemap.org'), true);
  assert.equal(policy.isAllowedMapUpstreamHost('evil.example'), false);
});
