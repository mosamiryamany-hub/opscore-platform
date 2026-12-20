'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { PACKAGES } = require('../scripts/vendor-map-engines');
test('browser map engines are pinned and served from the same-origin web root', () => {
  assert.deepEqual(PACKAGES.map(x => [x.name, x.version]), [['maplibre-gl', '6.20.0'], ['h3-js', '4.2.1'], ['cesium', '1.127.0']]);
  for (const item of PACKAGES) { assert.ok(item.target.startsWith('vendor/')); assert.ok(item.source); assert.ok(item.license.length); }
});
