'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migration = fs.readFileSync(
  path.join(__dirname, '../sql/postgres/089_foreign_key_covering_indexes_complete.sql'),
  'utf8'
);

test('migration 089 adds only missing valid leading-column B-tree indexes for public foreign keys', () => {
  assert.match(migration, /^-- 089:/);
  assert.match(migration, /BEGIN;/);
  assert.match(migration, /COMMIT;/);
  assert.match(migration, /con\.contype = 'f'/);
  assert.match(migration, /ns\.nspname = 'public'/);
  assert.match(migration, /idx\.indisvalid/);
  assert.match(migration, /idx\.indisready/);
  assert.match(migration, /idx\.indislive/);
  assert.match(migration, /idx\.indpred IS NULL/);
  assert.match(migration, /idx\.indexprs IS NULL/);
  assert.match(migration, /am\.amname = 'btree'/);
  assert.match(migration, /idx\.indnkeyatts >= cardinality\(fk\.child_columns\)/);
  assert.match(migration, /CREATE INDEX %I ON %I\.%I USING btree/);
  assert.match(migration, /MIGRATION_089_FK_COLUMN_METADATA_INVALID/);
  assert.match(migration, /MIGRATION_089_INDEX_NAME_COLLISION/);
  assert.match(migration, /MIGRATION_089_FOREIGN_KEY_COVERAGE_FAILED/);
});
