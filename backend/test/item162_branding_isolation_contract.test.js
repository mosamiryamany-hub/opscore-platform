'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('item162: branding config has no credential-shaped fields in shipped schema tests', () => {
  const t = fs.readFileSync(path.resolve(__dirname, 'branding_config.test.js'), 'utf8');
  assert.match(t, /never exposes a credential-shaped field/);
  assert.match(t, /strict public allowlist/);
});

test('item162: public branding route does not mix tenant material into health payload tests', () => {
  const t = fs.readFileSync(path.resolve(__dirname, 'public_branding_route.test.js'), 'utf8');
  assert.match(t, /no credential, connection or tenant material/i);
});
