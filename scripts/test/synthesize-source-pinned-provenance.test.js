'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.resolve(__dirname, '../synthesize-source-pinned-provenance.js');
const sourceCommit = '295b46b74b656ee018044f0911961969e59f923f';
const workflowCommit = '1469b0ae880a1db1d00de5403d92762e1d3e9cb0';

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-provenance-'));
  const archivePath = path.join(dir, 'OpsCore-release.zip');
  const statementPath = path.join(dir, 'COMMERCIAL_RELEASE_STATEMENT.json');
  const outputPath = path.join(dir, 'source-pinned-provenance.json');
  const archive = Buffer.from('test archive bytes');
  const digest = crypto.createHash('sha256').update(archive).digest('hex');
  fs.writeFileSync(archivePath, archive);
  fs.writeFileSync(statementPath, JSON.stringify({
    schemaVersion: 'opscore.commercial-release-statement.v2',
    sourceCommit,
    pipelineId: 51847635784,
    artifact: { filename: 'OpsCore-release.zip', sha256: { algorithm: 'SHA-256', value: digest } }
  }));
  return { dir, archivePath, statementPath, outputPath, digest };
}

function run(f, overrides = {}) {
  return spawnSync(process.execPath, [script, f.statementPath, f.archivePath, f.outputPath, '51847635784'], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GITHUB_REPOSITORY: 'mosamiryamany-hub/opscore-platform',
      EXPECTED_RELEASE_WORKFLOW_REF: 'refs/heads/main',
      EXPECTED_RELEASE_WORKFLOW_COMMIT: workflowCommit,
      EXPECTED_SOURCE_COMMIT: sourceCommit,
      ...overrides
    }
  });
}

test('writes provenance only for the exact archive, source commit, and release run', t => {
  const f = fixture();
  t.after(() => fs.rmSync(f.dir, { recursive: true, force: true }));
  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  const p = JSON.parse(fs.readFileSync(f.outputPath, 'utf8'));
  assert.equal(p.source.commit, sourceCommit);
  assert.equal(p.subject.digest.sha256, f.digest);
  assert.equal(p.subject.sizeBytes, fs.statSync(f.archivePath).size);
  assert.equal(p.builder.workflowRef, 'refs/heads/main');
  assert.equal(p.builder.workflowCommit, workflowCommit);
  assert.equal(p.builder.runUrl, 'https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/51847635784');
});

test('rejects archive bytes that do not match the commercial statement digest', t => {
  const f = fixture();
  t.after(() => fs.rmSync(f.dir, { recursive: true, force: true }));
  fs.appendFileSync(f.archivePath, 'tamper');
  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /STATEMENT_ARCHIVE_RUN_OR_SOURCE_MISMATCH/);
  assert.equal(fs.existsSync(f.outputPath), false);
});

test('rejects a statement pinned to a different source commit', t => {
  const f = fixture();
  t.after(() => fs.rmSync(f.dir, { recursive: true, force: true }));
  const statement = JSON.parse(fs.readFileSync(f.statementPath, 'utf8'));
  statement.sourceCommit = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  fs.writeFileSync(f.statementPath, JSON.stringify(statement));
  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /STATEMENT_ARCHIVE_RUN_OR_SOURCE_MISMATCH/);
});

test('rejects a mismatched workflow ref or malformed run id', t => {
  const f = fixture();
  t.after(() => fs.rmSync(f.dir, { recursive: true, force: true }));
  const badRef = run(f, { EXPECTED_RELEASE_WORKFLOW_REF: 'main' });
  assert.notEqual(badRef.status, 0);
  assert.match(badRef.stderr, /EXPECTED_RELEASE_WORKFLOW_IDENTITY_REQUIRED/);
  const badRun = spawnSync(process.execPath, [script, f.statementPath, f.archivePath, f.outputPath, '0'], {
    encoding: 'utf8',
    env: { ...process.env, GITHUB_REPOSITORY: 'mosamiryamany-hub/opscore-platform' }
  });
  assert.notEqual(badRun.status, 0);
  assert.match(badRun.stderr, /RELEASE_RUN_ID_INVALID/);
});
