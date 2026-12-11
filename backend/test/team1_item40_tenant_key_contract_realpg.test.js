'use strict';
// Item 40 — foreign key / composite / unique / check contract on a real
// PostgreSQL 18 acceptance database. Catalogue-only: no DDL, no DML.
const { test } = require('node:test');
const assert = require('node:assert/strict');

const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: item 40 requires a real PostgreSQL 18 acceptance database';
const { collect, loadBaseline, diffAgainstBaseline } = require('../scripts/team1-db-contract-evidence');

test('item40: tenant keys, foreign keys and constraints hold on PostgreSQL 18', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const client = new Client({ connectionString: URL, statement_timeout: 60000 });
  await client.connect();
  let report;
  try {
    report = await collect(client);
  } finally {
    await client.end();
  }

  const c = report.catalogue;
  assert.ok(c.tables > 100, 'expected the migrated public schema, measured ' + c.tables + ' tables');
  assert.match(String(c.server_version), /^18\./, 'evidence must come from PostgreSQL 18, got ' + c.server_version);
  assert.equal(c.foreign_keys_validated, c.foreign_keys, 'every foreign key must be validated on the acceptance database');
  assert.ok(c.check_constraints > 0, 'expected check constraints in the migrated schema');

  // Invariants that must hold absolutely, regardless of baseline.
  assert.deepEqual(report.findings.unvalidatedForeignKeys, [], 'unvalidated foreign keys found');
  assert.equal(report.findings.tenantForeignKeysMissingTenantColumn.length, 0,
    'tenant-to-tenant foreign keys without the tenant column: ' + report.findings.tenantForeignKeysMissingTenantColumn.join(', '));

  // Catalogue gaps that exist on the audited baseline may remain, but a new one fails.
  const diff = diffAgainstBaseline(report, loadBaseline());
  if (!diff.baselineMissing) {
    assert.deepEqual(diff.newFindings, {}, 'new schema-contract gaps versus the reviewed baseline: ' + JSON.stringify(diff.newFindings));
  }
});
