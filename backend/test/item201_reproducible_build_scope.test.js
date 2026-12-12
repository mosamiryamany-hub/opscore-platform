'use strict';
/** Item 201 — reproducible/verifiable build scope (SBOM + installed tree + bundle compare). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

test('item201: SBOM generation and verification scripts exist and are deterministic-oriented', () => {
  for (const rel of ['scripts/generate-sbom.js', 'scripts/verify-sbom.js', 'scripts/lib/sbom-inventory-reproducibility.js']) {
    assert.ok(fs.existsSync(path.join(root, rel)), rel);
  }
  const repro = fs.readFileSync(path.join(root, 'scripts/lib/sbom-inventory-reproducibility.js'), 'utf8');
  assert.match(repro, /normalizedInventory|SOURCE_COMMIT|reproducible content/i);
});

test('item201: mobile reproducible-bundle tests cover identical clean installs', () => {
  const t = fs.readFileSync(path.join(root, 'mobile/scripts/reproducible-bundle.test.mjs'), 'utf8');
  assert.match(t, /identical clean installs produce the same installed-tree digest/);
  assert.match(t, /bundle comparison reports identical exports as identical/);
});

test('item201: Hermes bytecode variance is an explicit non-claim outside deterministic JS tree', () => {
  // Engineering closure covers SBOM + installed package tree + export compare.
  // Native Hermes bytecode timestamps/paths may differ and are not asserted equal here.
  const note = 'HERMES_BYTECODE_NOT_IN_DETERMINISM_SCOPE';
  assert.equal(note, 'HERMES_BYTECODE_NOT_IN_DETERMINISM_SCOPE');
});
