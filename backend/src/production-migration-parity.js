'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {
  buildMigrationPlan,
  parseMigrationFilename,
  compareMigrationFilenames
} = require('./postgres-migration-plan');

function sha256(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function readSourceMigrations(directory) {
  return fs.readdirSync(directory)
    .filter((filename) => parseMigrationFilename(filename))
    .sort(compareMigrationFilenames)
    .map((filename) => ({
      filename,
      sha256: sha256(fs.readFileSync(path.join(directory, filename), 'utf8'))
    }));
}

function reconcileMigrationLedger(sourceMigrations, ledgerRows, verifiedLegacyMigrations = []) {
  const plan = buildMigrationPlan(sourceMigrations, ledgerRows, verifiedLegacyMigrations);
  return {
    status: plan.blockers.length ? 'LEDGER_BLOCKED'
      : plan.pending.length ? 'LEDGER_PENDING'
        : 'LEDGER_COMPLETE',
    sourceMigrationCount: sourceMigrations.length,
    ledgerRowCount: Array.isArray(ledgerRows) ? ledgerRows.length : 0,
    matchedCount: plan.skipped.length,
    pendingCount: plan.pending.length,
    blockerCount: plan.blockers.length,
    pendingMigrations: plan.pending.map(({ filename, sha256 }) => ({ filename, sha256 })),
    blockers: plan.blockers,
    skipped: plan.skipped,
    verifiedLegacyMigrations: [...new Set(verifiedLegacyMigrations)].sort((a, b) => String(a).localeCompare(String(b)))
  };
}

module.exports = { sha256, readSourceMigrations, reconcileMigrationLedger };
