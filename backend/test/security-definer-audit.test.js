'use strict';

/**
 * WS-03 / A7 — the audit exists, is deterministic, and actually detects an
 * unpinned SECURITY DEFINER definition. Report-only by design: the test does not
 * assert zero findings, because claiming A7 complete without remediation would
 * be a false closure.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { classifySql } = require('../scripts/audit-security-definer.js');

const scriptPath = path.resolve(__dirname, '../scripts/audit-security-definer.js');

test('detects an unpinned SECURITY DEFINER definition', () => {
  const sql = `CREATE OR REPLACE FUNCTION public.evil()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$ BEGIN PERFORM 1; END; $$;`;
  const rows = classifySql(sql);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].searchPathPinned, false);
});

test('recognises a pinned search_path', () => {
  const sql = `CREATE OR REPLACE FUNCTION public.safe()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$ BEGIN PERFORM 1; END; $$;`;
  const rows = classifySql(sql);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].searchPathPinned, true);
});

test('audit reports counts over the real migration directory', () => {
  const res = spawnSync(process.execPath, [scriptPath, '--json'], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  const report = JSON.parse(res.stdout);
  assert.equal(report.schemaVersion, 'opscore.security-definer-audit.v1');
  assert.equal(typeof report.definitions, 'number');
  assert.equal(typeof report.unpinned, 'number');
  assert.equal(report.searchPathPinned + report.unpinned, report.definitions);
  assert.ok(report.filesScanned > 0, 'migration SQL must be discoverable');
});

test('strict mode fails when an unpinned definition is present', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opsc-a7-'));
  fs.writeFileSync(path.join(dir, '001_fixture.sql'), `CREATE FUNCTION public.leaky() RETURNS int LANGUAGE sql SECURITY DEFINER AS 'select 1';`);
  const res = spawnSync(process.execPath, [scriptPath, '--strict', dir], { encoding: 'utf8' });
  assert.equal(res.status, 1, 'strict mode must fail-closed on an unpinned definition');
});

test('strict mode fails closed when the scan finds no SECURITY DEFINER definitions', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opsc-a7-empty-'));
  const res = spawnSync(process.execPath, [scriptPath, '--strict', dir], { encoding: 'utf8' });
  assert.equal(res.status, 1, 'an empty scan must never be accepted as a clean audit');
  const report = JSON.parse(res.stdout);
  assert.equal(report.definitions, 0);
  assert.equal(report.verdict, 'NO_DEFINITIONS_FOUND');
});

test('strict mode fails closed when a scan directory is missing', () => {
  const dir = path.join(os.tmpdir(), 'opsc-a7-missing-' + process.pid + '-' + Date.now());
  const res = spawnSync(process.execPath, [scriptPath, '--strict', dir], { encoding: 'utf8' });
  assert.equal(res.status, 1, 'a missing scan target must not silently pass');
  const report = JSON.parse(res.stdout);
  assert.equal(report.missingDirectories.length, 1);
});
