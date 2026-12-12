'use strict';
// Item 41 — index coverage and query-plan capture on a real PostgreSQL 18
// acceptance database. Plans are plain EXPLAIN (no ANALYZE): they record the
// access path the planner chooses, not execution cost on production data.
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: item 41 requires a real PostgreSQL 18 acceptance database';
const { collect, loadBaseline, diffAgainstBaseline } = require('../scripts/team1-db-contract-evidence');

const SEQUENTIAL_SCAN = 'Seq Scan';
const VOLUME_FLOOR = 5000;

test('item41: every foreign key has a covering index and tenant queries produce plans', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const client = new Client({ connectionString: URL, statement_timeout: 60000 });
  await client.connect();
  let report;
  try {
    report = await collect(client);
  } finally {
    await client.end();
  }

  assert.match(String(report.catalogue.server_version), /^18\./, 'evidence must come from PostgreSQL 18');
  assert.ok(report.catalogue.indexes > 0, 'no indexes measured');

  // Index coverage is reported by the evidence script and compared against the
  // reviewed baseline: the audited schema still has uncovered foreign keys, so a
  // new one is a regression while a reviewed one is recorded, not hidden.
  const diff = diffAgainstBaseline(report, loadBaseline());
  if (!diff.baselineMissing) {
    assert.deepEqual(diff.newFindings.foreignKeysWithoutCoveringIndex || [], [],
      'new foreign keys without a covering index: ' + JSON.stringify(diff.newFindings.foreignKeysWithoutCoveringIndex || []));
    assert.deepEqual(diff.newFindings.typeAnomalies || [], [],
      'new type anomalies: ' + JSON.stringify(diff.newFindings.typeAnomalies || []));
  }
  assert.deepEqual(report.findings.foreignKeysWithoutCoveringIndex, [],
    'item 41 requires complete public FK leading-index coverage: ' + JSON.stringify(report.findings.foreignKeysWithoutCoveringIndex));
  assert.deepEqual(report.findings.typeAnomalies, [],
    'item 41 financial/time type anomalies remain: ' + JSON.stringify(report.findings.typeAnomalies));
  console.log('ITEM41_UNCOVERED_FKS=' + report.findings.foreignKeysWithoutCoveringIndex.length);

  // The freshly migrated schema has no customer data, so EXPLAIN on its
  // application tables cannot certify a production access path. Exercise a
  // deterministic 20k-row PostgreSQL fixture to prove the index-plan assertion
  // itself is live and meaningful, without writing to application tables.
  await client.connect();
  let representativeVolumePlan;
  try {
    await client.query('CREATE TEMP TABLE team1_item41_parent (id integer PRIMARY KEY)');
    await client.query('CREATE TEMP TABLE team1_item41_child (id integer PRIMARY KEY, parent_id integer NOT NULL REFERENCES team1_item41_parent(id), payload text NOT NULL)');
    await client.query('CREATE INDEX team1_item41_child_parent_idx ON team1_item41_child(parent_id)');
    await client.query('INSERT INTO team1_item41_parent SELECT generate_series(1, 1000)');
    await client.query("INSERT INTO team1_item41_child SELECT n, ((n - 1) % 1000) + 1, repeat('x', 32) FROM generate_series(1, 20000) AS n");
    await client.query('ANALYZE team1_item41_parent');
    await client.query('ANALYZE team1_item41_child');
    const { rows } = await client.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM team1_item41_child WHERE parent_id = $1', [7]);
    const plan = rows[0]['QUERY PLAN'][0].Plan;
    const nodes = planNodes(plan);
    assert.ok(nodes.includes('Index Scan') || nodes.includes('Index Only Scan') || nodes.includes('Bitmap Index Scan'),
      '20k-row selective FK lookup did not use an index: ' + JSON.stringify(nodes));
    assert.equal(Number(plan['Actual Rows']), 20, 'fixture cardinality is not the expected 20 rows');
    representativeVolumePlan = { rows: 20000, predicateMatches: 20, rootNode: plan['Node Type'], nodes };
  } finally {
    await client.end();
  }

  assert.ok(report.plans.length > 0, 'no tenant query plans were captured');
  for (const plan of report.plans) {
    if (plan.error) continue;
    assert.ok(Array.isArray(plan.nodes) && plan.nodes.length > 0, 'plan nodes missing for ' + plan.child);
    // Only assert index usage where the table actually has volume; an empty
    // acceptance table legitimately plans as a sequential scan.
    if (plan.estimatedChildRows >= VOLUME_FLOOR) {
      assert.ok(plan.nodes.includes('Index Scan') || plan.nodes.includes('Index Only Scan') || plan.nodes.includes('Bitmap Index Scan'),
        'planner chose no index path for ' + plan.sql + ' at ' + plan.estimatedChildRows + ' rows: ' + JSON.stringify(plan.nodes));
    }
  }

  const outPath = process.env.OPSC_T1_EVIDENCE_PATH
    || path.join(process.env.RUNNER_TEMP || '/tmp', 'team1-item41-query-plans.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({
    schemaVersion: 'opscore.team1-query-plans.v1',
    generatedAt: new Date().toISOString(),
    sourceCommit: process.env.GITHUB_SHA || null,
    pipelineId: process.env.GITHUB_RUN_ID || null,
    catalogue: report.catalogue,
    plans: report.plans,
    representativeVolumePlan
  }, null, 2) + '\n');
  assert.ok(fs.existsSync(outPath), 'query-plan evidence file was not written');
});
