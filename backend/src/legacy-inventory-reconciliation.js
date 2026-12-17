'use strict';
const crypto = require('node:crypto');
const PHYSICAL_LEDGER_TYPES = new Set(['receipt','issue','adjustment','transfer_in','transfer_out','consumption']);

function requiredText(value, field) {
  const normalized = String(value ?? '').trim();
  if (!normalized) throw new Error(field + '_REQUIRED');
  return normalized;
}
function nonnegativeQuantity(value, field) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(field + '_INVALID');
  return parsed;
}
function signedQuantity(value, field) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(field + '_INVALID');
  return parsed;
}
function stableHash(value) {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
function uniqueActiveMapping(rows, predicate, kind) {
  const matches = (rows || []).filter(row => row && row.status === 'active' && predicate(row));
  if (!matches.length) return { ok:false, reason:kind + '_UNMAPPED' };
  if (matches.length !== 1) return { ok:false, reason:kind + '_AMBIGUOUS' };
  return { ok:true, mapping:matches[0] };
}
function key(parts) { return parts.map(value => String(value ?? '')).join('|'); }

function latestLegacyLedgerBalance(entries, organizationId, partId, locationId) {
  const matches=(entries||[]).filter(entry =>
    entry && entry.organizationId===organizationId &&
    entry.partId===partId && entry.locationId===locationId
  );
  matches.sort((a,b)=>{
    const date=String(b.created_at||b.createdAt||'').localeCompare(String(a.created_at||a.createdAt||''));
    if(date) return date;
    return String(b.id||'').localeCompare(String(a.id||''));
  });
  if(!matches.length) return null;
  return nonnegativeQuantity(matches[0].balance_after ?? matches[0].balanceAfter,'LEGACY_LEDGER_BALANCE');
}

/**
 * Deterministic, read-only planner. It never writes either inventory ledger.
 * Mapping is sector-specific because one tenant's legacy SKU may legitimately
 * map to different WMS item masters in different sectors.
 */
function buildLegacyInventoryReconciliation(input = {}) {
  const names = ['parts','locations','partMappings','locationMappings','wmsItems','legacyStock','legacyLedger','wmsBalances','wmsLedger'];
  for (const name of names) {
    if (input[name] != null && !Array.isArray(input[name])) throw new Error(name.toUpperCase() + '_MUST_BE_ARRAY');
  }
  const quarantine = [], candidates = new Map();
  const items = input.wmsItems || [];

  for (const row of input.legacyStock || []) {
    const organizationId = requiredText(row.organizationId,'ORGANIZATION_ID');
    const partId = requiredText(row.partId,'PART_ID');
    const locationId = requiredText(row.locationId,'LOCATION_ID');
    const legacyQuantity = nonnegativeQuantity(row.quantity,'LEGACY_QUANTITY');

    const sourceParts = (input.parts || []).filter(p =>
      p && p.organizationId === organizationId && p.id === partId && p.active !== 0 && p.active !== false
    );
    if (sourceParts.length !== 1) {
      quarantine.push({organizationId,partId,locationId,
        reason:sourceParts.length ? 'LEGACY_PART_AMBIGUOUS' : 'LEGACY_PART_NOT_FOUND'});
      continue;
    }
    const sourceLocations = (input.locations || []).filter(l =>
      l && l.organizationId === organizationId && l.id === locationId
    );
    if (sourceLocations.length !== 1) {
      quarantine.push({organizationId,partId,locationId,
        reason:sourceLocations.length ? 'LEGACY_LOCATION_AMBIGUOUS' : 'LEGACY_LOCATION_NOT_FOUND'});
      continue;
    }

    const location = uniqueActiveMapping(input.locationMappings,
      m => m.organizationId === organizationId && m.legacyLocationId === locationId,
      'LOCATION_MAPPING');
    if (!location.ok) { quarantine.push({organizationId,partId,locationId,reason:location.reason}); continue; }
    const lm = location.mapping;
    if (!lm.sectorCode || !lm.siteId || !lm.warehouseId) {
      quarantine.push({organizationId,partId,locationId,reason:'MAPPING_SCOPE_INCOMPLETE'});
      continue;
    }

    const part = uniqueActiveMapping(input.partMappings,
      m => m.organizationId === organizationId && m.legacyPartId === partId && m.sectorCode === lm.sectorCode,
      'PART_MAPPING');
    if (!part.ok) { quarantine.push({organizationId,partId,locationId,reason:part.reason}); continue; }
    const pm = part.mapping;
    if (pm.organizationId !== lm.organizationId || pm.sectorCode !== lm.sectorCode) {
      quarantine.push({organizationId,partId,locationId,reason:'MAPPING_SECTOR_MISMATCH'});
      continue;
    }

    const itemMatches = items.filter(item =>
      item.organizationId === organizationId && item.id === pm.wmsItemId &&
      item.item_type === 'spare_part' && item.sector_code === lm.sectorCode &&
      item.sector_binding_status === 'assigned'
    );
    if (itemMatches.length !== 1) {
      quarantine.push({organizationId,partId,locationId,
        reason:itemMatches.length ? 'WMS_ITEM_AMBIGUOUS' : 'WMS_SPARE_PART_OR_SECTOR_NOT_FOUND'});
      continue;
    }

    const legacyPart = sourceParts[0], wmsItem = itemMatches[0];
    if (String(legacyPart.sku || '').trim().toUpperCase() !== String(wmsItem.sku || '').trim().toUpperCase() ||
        String(legacyPart.unit || 'unit').trim().toLowerCase() !== String(wmsItem.unit_code || 'unit').trim().toLowerCase()) {
      quarantine.push({organizationId,partId,locationId,reason:'PART_SKU_OR_UNIT_MISMATCH'});
      continue;
    }

    const scopeKey = key([organizationId,pm.wmsItemId,lm.warehouseId,lm.binId || '']);
    const candidate = candidates.get(scopeKey) || {
      organizationId,wmsItemId:pm.wmsItemId,sectorCode:lm.sectorCode,siteId:lm.siteId,
      warehouseId:lm.warehouseId,binId:lm.binId || null,legacyQuantity:0,legacyRows:0,
      legacyLedgerMissingRows:0,legacyLedgerMismatchRows:0
    };
    if (candidate.sectorCode !== lm.sectorCode || candidate.siteId !== lm.siteId) {
      quarantine.push({organizationId,partId,locationId,reason:'WMS_SCOPE_MAPPING_CONFLICT'});
      continue;
    }

    const legacyLedgerBalance=latestLegacyLedgerBalance(input.legacyLedger,organizationId,partId,locationId);
    if (legacyLedgerBalance === null) candidate.legacyLedgerMissingRows += 1;
    else if (Math.abs(legacyLedgerBalance-legacyQuantity)>=1e-9) candidate.legacyLedgerMismatchRows += 1;

    candidate.legacyQuantity += legacyQuantity;
    candidate.legacyRows += 1;
    candidates.set(scopeKey,candidate);
  }

  const reconciled = [], balances = input.wmsBalances || [], ledger = input.wmsLedger || [];
  for (const candidate of candidates.values()) {
    const matches = balances.filter(b =>
      b.organizationId === candidate.organizationId && b.itemId === candidate.wmsItemId &&
      b.warehouseId === candidate.warehouseId && (b.binId || null) === candidate.binId
    );
    if (matches.length !== 1) {
      quarantine.push({organizationId:candidate.organizationId,wmsItemId:candidate.wmsItemId,
        warehouseId:candidate.warehouseId,binId:candidate.binId,
        reason:matches.length ? 'WMS_BALANCE_AMBIGUOUS' : 'WMS_BALANCE_MISSING'});
      continue;
    }

    const wmsOnHand = nonnegativeQuantity(matches[0].on_hand,'WMS_ON_HAND');
    const physical = ledger.filter(e =>
      e.organizationId === candidate.organizationId && e.itemId === candidate.wmsItemId &&
      e.warehouseId === candidate.warehouseId && (e.binId || null) === candidate.binId &&
      PHYSICAL_LEDGER_TYPES.has(e.entry_type)
    );
    const physicalLedgerQuantity = physical.reduce(
      (sum,e)=>sum+signedQuantity(e.quantity_delta,'WMS_LEDGER_DELTA'),0
    );
    const stockMatches = Math.abs(candidate.legacyQuantity-wmsOnHand)<1e-9;
    const ledgerMatches = Math.abs(physicalLedgerQuantity-wmsOnHand)<1e-9;
    const legacyLedgerMatches = candidate.legacyLedgerMissingRows===0 && candidate.legacyLedgerMismatchRows===0;
    const row = {...candidate,wmsOnHand,wmsPhysicalLedgerQuantity:physicalLedgerQuantity,
      stockMatches,ledgerMatches,legacyLedgerMatches,
      status:stockMatches&&ledgerMatches&&legacyLedgerMatches?'reconciled':'exception'};
    row.checksum = stableHash({
      organizationId:row.organizationId,wmsItemId:row.wmsItemId,sectorCode:row.sectorCode,
      siteId:row.siteId,warehouseId:row.warehouseId,binId:row.binId,
      legacyQuantity:row.legacyQuantity,wmsOnHand,wmsPhysicalLedgerQuantity:physicalLedgerQuantity,
      legacyRows:row.legacyRows,legacyLedgerMissingRows:row.legacyLedgerMissingRows,
      legacyLedgerMismatchRows:row.legacyLedgerMismatchRows
    });
    reconciled.push(row);
  }

  reconciled.sort((a,b)=>key([a.organizationId,a.wmsItemId,a.warehouseId,a.binId])
    .localeCompare(key([b.organizationId,b.wmsItemId,b.warehouseId,b.binId])));
  quarantine.sort((a,b)=>key([a.organizationId,a.partId||a.wmsItemId,a.locationId||a.warehouseId])
    .localeCompare(key([b.organizationId,b.partId||b.wmsItemId,b.locationId||b.warehouseId])));

  const report = {
    mode:'read_only',writesPerformed:0,legacyRowsObserved:(input.legacyStock||[]).length,
    reconciledScopes:reconciled.length,matchedScopes:reconciled.filter(r=>r.status==='reconciled').length,
    exceptionScopes:reconciled.filter(r=>r.status==='exception').length,quarantinedRows:quarantine.length,
    legacyLedgerMissingRows:reconciled.reduce((n,r)=>n+r.legacyLedgerMissingRows,0),
    legacyLedgerMismatchRows:reconciled.reduce((n,r)=>n+r.legacyLedgerMismatchRows,0),
    reconciled,quarantine
  };
  report.reportSha256 = stableHash(report);
  return report;
}
module.exports = {buildLegacyInventoryReconciliation,PHYSICAL_LEDGER_TYPES};
