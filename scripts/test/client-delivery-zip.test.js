'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../create-client-delivery-zip'), 'utf8');
test('client ZIP builder uses explicit commercial exclusions and omits dependency/build/evidence trees', () => {
  for (const token of [
    'isInternalCommercialPath(rel)',
    "'node_modules'",
    "'evidence-pack'",
    'CLIENT_ZIP_SYMLINK_FORBIDDEN',
    'CLIENT_ZIP_OUTPUT_MUST_BE_OUTSIDE_SOURCE_TREE',
    'scripts/generate-provenance.js',
    'opscore-client-package-',
    'Regenerate the backend manifest'
  ]) assert.ok(source.includes(token), token);
});
