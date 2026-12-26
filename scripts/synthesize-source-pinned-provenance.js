'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');

function fail(code) {
  throw new Error(code);
}

function main() {
  const [statementPath, archivePath, outPath, runId] = process.argv.slice(2);
  if (!statementPath || !archivePath || !outPath || !runId) {
    fail('USAGE: synthesize-source-pinned-provenance.js <statement> <archive> <out> <runId>');
  }
  if (!/^[1-9][0-9]{0,14}$/.test(String(runId))) {
    fail('RELEASE_RUN_ID_INVALID');
  }

  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) fail('GITHUB_REPOSITORY_REQUIRED');

  const workflowRef = String(process.env.EXPECTED_RELEASE_WORKFLOW_REF || '').trim();
  const workflowCommit = String(process.env.EXPECTED_RELEASE_WORKFLOW_COMMIT || '').trim().toLowerCase();
  if (!/^refs\/heads\/[A-Za-z0-9._\/-]+$/.test(workflowRef) || !/^[a-f0-9]{40}$/.test(workflowCommit)) {
    fail('EXPECTED_RELEASE_WORKFLOW_IDENTITY_REQUIRED');
  }

  const expectedSource = String(process.env.EXPECTED_SOURCE_COMMIT || '').trim().toLowerCase();
  if (expectedSource && !/^[a-f0-9]{40}$/.test(expectedSource)) {
    fail('EXPECTED_SOURCE_COMMIT_INVALID');
  }

  if (!fs.existsSync(archivePath) || !fs.statSync(archivePath).isFile()) {
    fail('RELEASE_ARCHIVE_NOT_FOUND');
  }

  const statement = JSON.parse(fs.readFileSync(statementPath, 'utf8'));
  const digest = statement.artifact && statement.artifact.sha256 && statement.artifact.sha256.value;
  const sourceCommit = String(statement.sourceCommit || '').trim().toLowerCase();
  if (!digest || !/^[a-f0-9]{64}$/.test(digest) || !/^[a-f0-9]{40}$/.test(sourceCommit)) {
    fail('STATEMENT_MISSING_DIGEST_OR_SOURCE_COMMIT');
  }

  const archiveBytes = fs.readFileSync(archivePath);
  const archiveDigest = crypto.createHash('sha256').update(archiveBytes).digest('hex');
  const st = fs.statSync(archivePath);

  if (
    archiveDigest !== digest ||
    (expectedSource && sourceCommit !== expectedSource) ||
    String(statement.pipelineId || '') !== String(runId)
  ) {
    fail('STATEMENT_ARCHIVE_RUN_OR_SOURCE_MISMATCH');
  }

  if (statement.artifact.filename && statement.artifact.filename !== 'OpsCore-release.zip') {
    fail('STATEMENT_ARCHIVE_RUN_OR_SOURCE_MISMATCH');
  }

  const workflow = 'https://github.com/' + repo + '/.github/workflows/opscore-secure-release.yml';
  const provenance = {
    schemaVersion: 'opscore.source-pinned-build.v1',
    source: {
      repository: 'https://github.com/' + repo,
      commit: sourceCommit
    },
    subject: {
      name: 'OpsCore-release.zip',
      digest: { sha256: digest },
      sizeBytes: st.size
    },
    builder: {
      workflow,
      workflowRef,
      workflowCommit,
      runUrl: 'https://github.com/' + repo + '/actions/runs/' + runId
    },
    generatedFrom: 'cosign-keyless-secure-release',
    note: 'Derived from COMMERCIAL_RELEASE_STATEMENT + archive bytes; authenticity is the Cosign keyless signature on the archive.'
  };

  fs.writeFileSync(outPath, JSON.stringify(provenance, null, 2) + '\n');
  console.log('SOURCE_PINNED_PROVENANCE_SYNTHESIZED_FROM_STATEMENT=PASS');
}

try {
  main();
} catch (err) {
  process.stderr.write(String(err && err.message ? err.message : err) + '\n');
  process.exit(1);
}
