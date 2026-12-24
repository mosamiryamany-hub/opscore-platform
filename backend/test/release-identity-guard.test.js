'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { resolveReleaseCommitIdentity } = require('../src/release-identity-guard');

const SHA_A = 'a9eb03b5d1bf58acf19210a14ca3e53b9415d965';
const SHA_B = '9e9325f7f7b00d5f8aaba4d357620cdbb2506783';

test('a certificate may only bind sourceCommit and ci.commitSha to one commit', () => {
  const same = resolveReleaseCommitIdentity({ sourceCommit: SHA_A, ciCommit: SHA_A, pipelineId: '51438233347' });
  assert.equal(same.match, true);
  assert.equal(same.conflict, false);
  assert.equal(same.single, true);

  const different = resolveReleaseCommitIdentity({ sourceCommit: SHA_B, ciCommit: SHA_A, pipelineId: '51438233347' });
  assert.equal(different.match, false);
  assert.equal(different.conflict, true);
  assert.equal(different.single, false);
});

test('a missing CI commit is not a conflict and never counts as bound', () => {
  const unverified = resolveReleaseCommitIdentity({ sourceCommit: SHA_B, ciCommit: null, pipelineId: null });
  assert.equal(unverified.conflict, false);
  assert.equal(unverified.match, false);
  assert.equal(unverified.ciCommit, null);
});

test('release proof derives ciVerified through the single-commit guard', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'release-proof.js'), 'utf8');
  assert.match(source, /require\('\.\/release-identity-guard'\)/);
  assert.match(source, /const commitIdentity = resolveReleaseCommitIdentity\(\{ sourceCommit, ciCommit, pipelineId \}\);/);
  assert.match(source, /commitIdentity\.single && commitIdentity\.match && PIPELINE_RE\.test\(pipelineId\)/);
  assert.match(source, /commitIdentityConflict: commitIdentity\.conflict,/);
  assert.match(source, /if \(commitIdentity\.conflict\) \{/);
  // the old two-name comparison must not survive as the only check
  assert.doesNotMatch(source, /const ciVerified = Boolean\(sourceCommit && ciCommit === sourceCommit && PIPELINE_RE\.test\(pipelineId\)\);/);
});
