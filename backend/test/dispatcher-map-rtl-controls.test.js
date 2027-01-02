'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'web', 'dispatcher-map.js'), 'utf8');

test('Dispatcher Map mirrors navigation and scale controls to RTL logical corners', () => {
  assert.match(source, /function syncMapControlPositions\(\)/);
  assert.match(source, /rtl \? 'top-left' : 'top-right'/);
  assert.match(source, /rtl \? 'bottom-right' : 'bottom-left'/);
  assert.match(source, /window\.addEventListener\('opscore:localechange', syncMapControlPositions\)/);
  assert.match(source, /syncMapControlPositions\(\);/);
});

test('manual direction toggle also repositions map controls', () => {
  const toggleBlock = source.match(/if \(directionToggle\)[\s\S]*?\n\}\);/);
  assert.ok(toggleBlock, 'direction toggle handler exists');
  assert.match(toggleBlock[0], /setAttribute\('dir', rtl \? 'rtl' : 'ltr'\)/);
  assert.match(toggleBlock[0], /syncMapControlPositions\(\)/);
});
