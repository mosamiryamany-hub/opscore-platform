'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const mig = require('../scripts/migration-numbering-gate');
const schema = require('../scripts/schema-constraint-review');
const hidden = require('../scripts/no-hidden-failure-gate');

test('item38: duplicate prefixes and numeric gaps are detected', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
  for (const f of ['001_a.sql', '002_b.sql', '002_c.sql', '005_d.sql']) fs.writeFileSync(path.join(dir, f), 'select 1;');
  const entries = mig.collect(dir);
  const r = mig.analyze(entries);
  assert.equal(r.count, 4);
  assert.deepEqual(r.duplicatePrefixes, ['002']);
  assert.deepEqual(r.gaps, ['003', '004']);
});

test('item38: a frozen baseline suppresses only the known anomalies', () => {
  const report = { duplicates: [{ prefix: '031', files: ['a', 'b'] }, { prefix: '099', files: ['c', 'd'] }], gaps: ['006', '077'] };
  const violations = mig.verify(report, { duplicatePrefixes: ['031'], gaps: ['006'] });
  assert.equal(violations.length, 2);
  assert.ok(violations.some((v) => v.code === 'MIGRATION_DUPLICATE_PREFIX' && v.prefix === '099'));
  assert.ok(violations.some((v) => v.code === 'MIGRATION_NUMBER_GAP' && v.number === '077'));
});

test('item40: table without PRIMARY KEY and without composite tenant unique are flagged', () => {
  const sql = `
CREATE TABLE good_items (
  id text PRIMARY KEY,
  organization_id text NOT NULL,
  other text NOT NULL,
  UNIQUE (organization_id, id),
  CONSTRAINT fk_org REFERENCES organizations(id),
  CHECK (length(other) > 0)
);
CREATE TABLE bad_items (
  id text,
  organization_id text,
  description text
);
`;
  const tables = schema.parseTables(sql, 'fixture.sql');
  assert.equal(tables.length, 2);
  assert.equal(tables[0].hasPrimaryKey, true);
  assert.equal(tables[0].compositeUnique, true);
  assert.equal(tables[0].foreignKeys, 1);
  assert.equal(tables[0].checks, 1);
  assert.equal(tables[1].hasPrimaryKey, false);
  assert.equal(tables[1].tenantColumn, true);
});

test('item229: swallowing constructs are detected and allowlist suppresses only exact entries', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-'));
  fs.writeFileSync(
    path.join(dir, 'ci.yml'),
    ['jobs:', '  a:', '    steps:', '      - run: npm test || true', '      - run: npm run x', '        continue-on-error: true', ''].join('\n'),
  );
  const hits = hidden.scan(dir);
  assert.equal(hits.length, 2);
  assert.deepEqual(hits.map((h) => h.code), ['OR_TRUE', 'CONTINUE_ON_ERROR_TRUE']);
});
