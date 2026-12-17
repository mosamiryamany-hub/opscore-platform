'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSectorRegistry, validateRegistry, getSector, assertSectorEnabled } = require('../src/sector-registry');

test('governed registry exposes multiple independently versioned sector capability packs', () => {
  const registry = loadSectorRegistry();
  assert.ok(registry.sectors.length >= 10);
  assert.ok(registry.sectors.some(x => x.sectorCode === 'retail_distribution'));
  assert.ok(registry.sectors.some(x => x.sectorCode === 'manufacturing_industrial'));
  assert.ok(registry.sectors.some(x => x.sectorCode === 'healthcare_laboratory'));
  assert.ok(registry.sectors.some(x => x.sectorCode === 'education_training'));
  assert.ok(registry.sectors.some(x => x.sectorCode === 'public_government'));
  assert.equal(new Set(registry.sectors.map(x => x.sectorCode)).size, registry.sectors.length);
  assert.equal(new Set(registry.sectors.map(x => x.sectorId)).size, registry.sectors.length);
});

test('sector assignment is explicit and rejects a sector not enabled for the tenant', () => {
  const registry = loadSectorRegistry();
  assert.equal(assertSectorEnabled('retail_distribution', ['retail_distribution', 'manufacturing_industrial'], registry).sectorId, 'sector_retail_distribution');
  assert.throws(() => assertSectorEnabled('healthcare_laboratory', ['retail_distribution'], registry), { code: 'SECTOR_NOT_ENABLED_FOR_TENANT' });
  assert.throws(() => assertSectorEnabled('unregistered_sector', ['unregistered_sector'], registry), { code: 'SECTOR_NOT_ACTIVE_OR_UNKNOWN' });
});

test('registry rejects duplicate identifiers, malformed capability versions and empty sector assignments', () => {
  const registry = loadSectorRegistry();
  const duplicate = JSON.parse(JSON.stringify(registry));
  duplicate.sectors.push({ ...duplicate.sectors[0] });
  assert.throws(() => validateRegistry(duplicate), { code: 'SECTOR_REGISTRY_DUPLICATE' });
  const malformedVersion = JSON.parse(JSON.stringify(registry));
  malformedVersion.sectors[0].version = 'latest';
  assert.throws(() => validateRegistry(malformedVersion), { code: 'SECTOR_REGISTRY_ENTRY_INVALID' });
  assert.throws(() => assertSectorEnabled('general', null, registry), { code: 'SECTOR_ASSIGNMENTS_REQUIRED' });
});
