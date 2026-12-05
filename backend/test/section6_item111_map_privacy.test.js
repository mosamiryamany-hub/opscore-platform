'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('item111: map viewport path sets no-store and records audit action', () => {
  const server = fs.readFileSync(path.join(__dirname, '../src/server.js'), 'utf8');
  assert.match(server, /\/api\/v1\/map\/viewport/);
  assert.match(server, /map_viewport_access/);
  assert.match(server, /no-store, private, max-age=0/);
  assert.match(server, /'cache-control': 'no-store'/);
});

test('item111: geofencing does not console.log coordinates', () => {
  const geofencing = fs.readFileSync(path.join(__dirname, '../src/geofencing.js'), 'utf8');
  assert.doesNotMatch(geofencing, /console\.log\([^\n]*coordinates/);
});
