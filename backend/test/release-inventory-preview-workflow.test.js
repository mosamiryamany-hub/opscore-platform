'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const workflow = fs.readFileSync(path.join(root, '.github/workflows/opscore-release-inventory-preview.yml'), 'utf8');
const packager = fs.readFileSync(path.join(root, 'scripts/package-release.js'), 'utf8');

test('release inventory preview splits checksum manifest on actual CRLF or LF boundaries', () => {
  const expected = String.raw`const sums = sumsText ? sumsText.split(/\r?\n/) : [];`;
  const doubleEscaped = String.raw`const sums = sumsText ? sumsText.split(/\\r?\\n/) : [];`;
  assert.ok(workflow.includes(expected), 'preview verifier must split physical checksum lines');
  assert.ok(!workflow.includes(doubleEscaped), 'double-escaped regex would treat the full multi-line file as one line');
  const sample = 'digest-a  first.txt\ndigest-b  second.txt';
  assert.deepEqual(sample.split(/\r?\n/), [
    'digest-a  first.txt',
    'digest-b  second.txt'
  ]);
});

test('release packager emits two-space SHA-256 records separated by newline characters', () => {
  assert.ok(packager.includes("entries.map(e => `\u0024{ e.sha256 }  \u0024{ e.path }`).join('\\n')"));
});
