'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('vendored MapTiler Streets same-origin style is complete and host-free', () => {
  const stylePath = path.join(__dirname, '..', 'src', 'map-styles', 'maptiler-streets-v2.same-origin.json');
  assert.ok(fs.existsSync(stylePath), 'full streets style file must exist');
  const style = JSON.parse(fs.readFileSync(stylePath, 'utf8'));
  assert.equal(style.version, 8);
  assert.ok(Array.isArray(style.layers) && style.layers.length >= 80, 'expected full streets layer set (≥80), got ' + style.layers.length);
  const blob = JSON.stringify(style);
  assert.doesNotMatch(blob, /api\.maptiler\.com/, 'style must not leak MapTiler absolute hosts');
  assert.doesNotMatch(blob, /[?&]key=/, 'style must not embed API keys');
  assert.match(String(style.glyphs || ''), /\/api\/v1\/map\/upstream\/glyphs/);
  assert.match(String(style.sprite || ''), /\/api\/v1\/map\/upstream\/sprite/);
  const planet = style.sources && (style.sources.maptiler_planet || style.sources.openmaptiles);
  assert.ok(planet && /\/api\/v1\/map\/upstream\/tiles\.json/.test(String(planet.url || '')), 'vector source must use same-origin tiles.json');
});

test('map-proxy-policy routes MapTiler general sprites', () => {
  const policy = require('../src/map-proxy-policy');
  const key = 'EKxAxCrcdNZ2y7klCuo7';
  const url = new URL('https://opscore.local/api/v1/map/upstream/sprite/general.json?provider=maptiler');
  const target = policy.resolveMapUpstreamTarget(url, key);
  assert.match(String(target || ''), /sprites\/general\/sprite\.json/);
  const url2 = new URL('https://opscore.local/api/v1/map/upstream/sprite/sprite.json?provider=maptiler');
  const target2 = policy.resolveMapUpstreamTarget(url2, key);
  assert.match(String(target2 || ''), /maps\/streets-v2\/sprite\.json/);
});
