'use strict';

// A release certificate carries two commit identities: sourceCommit (the commit the
// running deployment was built from) and ci.commitSha (the GitHub Actions run that
// attests that build). The two must be the same commit. Publishing a certificate
// while they disagree binds every gate to another commit, so the rule lives in one
// place and both the proof builder and its tests read it.
function resolveReleaseCommitIdentity(input = {}) {
  const normalize = (value) => String(value || '').trim().toLowerCase() || null;
  const sourceCommit = normalize(input.sourceCommit);
  const ciCommit = normalize(input.ciCommit);
  const pipelineId = String(input.pipelineId || '').trim() || null;
  const match = Boolean(sourceCommit && ciCommit && sourceCommit === ciCommit);
  const conflict = Boolean(sourceCommit && ciCommit && sourceCommit !== ciCommit);
  return { sourceCommit, ciCommit, pipelineId, match, conflict, single: !conflict };
}

module.exports = { resolveReleaseCommitIdentity };
