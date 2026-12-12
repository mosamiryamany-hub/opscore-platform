'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migration = fs.readFileSync(
  path.join(__dirname, '../sql/postgres/088_financial_amounts_numeric.sql'),
  'utf8'
);

test('migration 088 converts all four financial float columns to NUMERIC without a guessed scale', () => {
  assert.match(migration, /^-- 088:/);
  assert.match(migration, /BEGIN;/);
  assert.match(migration, /COMMIT;/);
  for (const [table, column] of [
    ['estimate_lines', 'unit_price'],
    ['invoice_lines', 'unit_price'],
    ['invoices', 'amount_paid'],
    ['operational_financial_settings', 'labor_cost_per_hour']
  ]) {
    assert.ok(migration.includes(`('${table}', '${column}')`), table + '.' + column + ' is missing');
  }
  assert.match(migration, /USING %I::numeric/);
  assert.match(migration, /format_type\(a\.atttypid, a\.atttypmod\)/);
  assert.match(migration, /MIGRATION_088_REQUIRED_FINANCIAL_COLUMN_MISSING/);
  assert.match(migration, /MIGRATION_088_UNEXPECTED_FINANCIAL_TYPE/);
  assert.match(migration, /MIGRATION_088_NON_FINITE_FINANCIAL_VALUES/);
  assert.match(migration, /MIGRATION_088_FINANCIAL_NUMERIC_VERIFY_FAILED/);
  assert.doesNotMatch(migration, /numeric\s*\(\s*\d+\s*,\s*\d+\s*\)/i,
    'do not invent a currency scale without a data contract');
});
