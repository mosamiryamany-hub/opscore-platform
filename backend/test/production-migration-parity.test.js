'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  reconcileMigrationLedger
} = require('../src/production-migration-parity');

const digest = (char) => char.repeat(64);

test('production migration parity requires exact source and ledger checksums', () => {
  const source = [{ filename: '001_initial.sql', sha256: digest('a') }];
  const exact = reconcileMigrationLedger(source, [{ filename: '001_initial.sql', sha256: digest('a') }]);
  assert.equal(exact.status, 'LEDGER_COMPLETE');
  assert.equal(exact.matchedCount, 1);
  assert.equal(exact.blockerCount, 0);

  const changed = reconcileMigrationLedger(source, [{ filename: '001_initial.sql', sha256: digest('b') }]);
  assert.equal(changed.status, 'LEDGER_BLOCKED');
  assert.equal(changed.blockerCount, 1);
  assert.equal(changed.blockers[0].code, 'MIGRATION_CHECKSUM_MISMATCH');
});

test('production migration parity rejects missing, duplicate, and orphaned ledger rows', () => {
  const source = [{ filename: '001_initial.sql', sha256: digest('a') }];
  const missing = reconcileMigrationLedger(source, []);
  assert.equal(missing.status, 'LEDGER_PENDING');
  assert.equal(missing.pendingCount, 1);

  const duplicate = reconcileMigrationLedger(source, [
    { filename: '001_initial.sql', sha256: digest('a') },
    { filename: '001_initial.sql', sha256: digest('a') }
  ]);
  assert.equal(duplicate.status, 'LEDGER_BLOCKED');
  assert.ok(duplicate.blockers.some((item) => item.code === 'MIGRATION_LEDGER_DUPLICATE_FILENAME'));

  const orphan = reconcileMigrationLedger(source, [
    { filename: '001_initial.sql', sha256: digest('a') },
    { filename: '999_removed.sql', sha256: digest('c') }
  ]);
  assert.equal(orphan.status, 'LEDGER_BLOCKED');
  assert.ok(orphan.blockers.some((item) => item.code === 'MIGRATION_LEDGER_ORPHANED_ROW'));
});


test('production migration parity rejects malformed ledger rows', () => {
  const source = [{ filename: '001_initial.sql', sha256: digest('a') }];
  const malformed = reconcileMigrationLedger(source, [
    { filename: '001_initial.sql', sha256: 'not-a-sha256' }
  ]);
  assert.equal(malformed.status, 'LEDGER_BLOCKED');
  assert.ok(malformed.blockers.some((item) => item.code === 'MIGRATION_LEDGER_ROW_INVALID'));
});

test('live production parity runner is read-only, TLS-verified and checksum-bound', () => {
  const runner = fs.readFileSync(
    path.resolve(__dirname, '../scripts/verify-production-migration-parity.js'),
    'utf8'
  );
  assert.match(runner, /ssl:\\s*\\{\\s*rejectUnauthorized:\\s*true\\s*\\}/);
  assert.match(runner, /BEGIN READ ONLY/);
  assert.match(runner, /ROLLBACK/);
  assert.match(runner, /SELECT filename, sha256 FROM public\\.schema_migrations/);
  assert.match(runner, /finally[\\s\\S]*client\\.end\\(\\)/);
  assert.doesNotMatch(runner, /rejectUnauthorized:\\s*false/);
});

test('production migration parity keeps suffix migrations distinct and numerically ordered', () => {
  const source = [
    { filename: '032_next.sql', sha256: digest('c') },
    { filename: '031b_sessions.sql', sha256: digest('b') },
    { filename: '031_initial.sql', sha256: digest('a') }
  ];
  const ledger = [
    { filename: '031_initial.sql', sha256: digest('a') },
    { filename: '031b_sessions.sql', sha256: digest('b') },
    { filename: '032_next.sql', sha256: digest('c') }
  ];
  const result = reconcileMigrationLedger(source, ledger);
  assert.equal(result.status, 'LEDGER_COMPLETE');
  assert.equal(result.matchedCount, 3);
});
