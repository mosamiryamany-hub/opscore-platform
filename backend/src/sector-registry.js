'use strict';

const fs = require('node:fs');
const path = require('node:path');

const REGISTRY_PATH = path.resolve(__dirname, '../config/sectors/registry.json');
const CODE = /^[a-z][a-z0-9_]{1,63}$/;
const ID = /^sector_[a-z0-9_]{2,64}$/;
const VERSION = /^\\d+\\.\\d+\\.\\d+(?:[-+][0-9A-Za-z.-]+)?$/;

function fail(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

function validateRegistry(document) {
  if (!document || document.schemaVersion !== 'opscore.sector-registry.v1' || !Array.isArray(document.sectors) || !document.sectors.length) {
    throw fail('SECTOR_REGISTRY_INVALID');
  }
  const ids = new Set();
  const codes = new Set();
  for (const sector of document.sectors) {
    if (!sector || !ID.test(String(sector.sectorId || '')) || !CODE.test(String(sector.sectorCode || ''))
      || !String(sector.name || '').trim() || !String(sector.capabilityPack || '').trim()
      || !VERSION.test(String(sector.version || '')) || !['active', 'deprecated', 'disabled'].includes(sector.status)
      || !Array.isArray(sector.capabilities) || sector.capabilities.some(value => typeof value !== 'string' || !CODE.test(value.replace(/-/g, '_')))) {
      throw fail('SECTOR_REGISTRY_ENTRY_INVALID');
    }
    if (ids.has(sector.sectorId) || codes.has(sector.sectorCode)) throw fail('SECTOR_REGISTRY_DUPLICATE');
    ids.add(sector.sectorId);
    codes.add(sector.sectorCode);
  }
  return Object.freeze({
    schemaVersion: document.schemaVersion,
    sectors: Object.freeze(document.sectors.map(sector => Object.freeze({
      ...sector,
      capabilities: Object.freeze([...sector.capabilities])
    })))
  });
}

function loadSectorRegistry(file = REGISTRY_PATH) {
  let document;
  try { document = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { throw fail('SECTOR_REGISTRY_UNREADABLE'); }
  return validateRegistry(document);
}

function getSector(sectorCode, registry = loadSectorRegistry()) {
  const code = String(sectorCode || '').trim();
  const sector = registry.sectors.find(item => item.sectorCode === code && item.status === 'active');
  if (!sector) throw fail('SECTOR_NOT_ACTIVE_OR_UNKNOWN');
  return sector;
}

function assertSectorEnabled(sectorCode, enabledSectorCodes, registry = loadSectorRegistry()) {
  if (!Array.isArray(enabledSectorCodes)) throw fail('SECTOR_ASSIGNMENTS_REQUIRED');
  const sector = getSector(sectorCode, registry);
  if (!enabledSectorCodes.includes(sector.sectorCode)) throw fail('SECTOR_NOT_ENABLED_FOR_TENANT');
  return sector;
}

module.exports = { REGISTRY_PATH, validateRegistry, loadSectorRegistry, getSector, assertSectorEnabled };
