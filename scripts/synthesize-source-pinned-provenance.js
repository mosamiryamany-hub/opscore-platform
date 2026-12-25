'use strict';

const fs = require('node:fs');

function main() {
  const [statementPath, archivePath, outPath, runId] = process.argv.slice(2);
  if (!statementPath || !archivePath || !outPath || !runId) {
    throw new Error('USAGE: synthesize-source-pinned-provenance.js <statement> <archive> <out> <runId>');
  }
  const statement = JSON.parse(fs.readFileSync(statementPath, 'utf8'));
  const st = fs.statSync(archivePath);
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) throw new Error('GITHUB_REPOSITORY_REQUIRED');
  const workflowRef = process.env.EXPECTED_RELEASE_WORKFLOW_REF;
  const workflowCommit = process.env.EXPECTED_RELEASE_WORKFLOW_COMMIT;
  if (!workflowRef || !workflowCommit) {
    throw new Error('EXPECTED_RELEASE_WORKFLOW_IDENTITY_REQUIRED');
  }
  const workflow = 'https://github.com/' + repo + '/.github/workflows/opscore-secure-release.yml';
  const digest = statement.artifact && statement.artifact.sha256 && statement.artifact.sha256.value;
  if (!digest || !statement.sourceCommit) {
    throw new Error('STATEMENT_MISSING_DIGEST_OR_SOURCE_COMMIT');
  }
  const provenance = {
    schemaVersion: 'opscore.source-pinned-build.v1',
    source: {
      repository: 'https://github.com/' + repo,
      commit: statement.sourceCommit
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

main();
