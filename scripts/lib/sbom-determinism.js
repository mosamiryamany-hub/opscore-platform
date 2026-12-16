'use strict';
const { execFileSync } = require('node:child_process');
const path = require('node:path');

// SBOM dependency content is derived from npm lockfiles. Package scripts and
// other non-dependency manifest edits must not move the SBOM timestamp; any
// dependency/name/version/license change is represented in the corresponding lockfile.
const SOURCE_PATHS = [
  'backend/package-lock.json',
  'mobile/package-lock.json'
];

function repoRoot() {
  return process.env.OPSC_REPO_ROOT
    ? path.resolve(process.env.OPSC_REPO_ROOT)
    : path.resolve(__dirname, '..', '..');
}

function git(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

/**
 * Deterministic SBOM timestamp. Never reads the wall clock.
 * Order: SOURCE_DATE_EPOCH -> commit time of the last commit touching the
 * lockfiles/manifests -> hard failure (fail closed).
 */
function deriveTimestampIso(root) {
  const rawEpoch = String(process.env.SOURCE_DATE_EPOCH || '').trim();
  if (rawEpoch) {
    if (!/^\d+$/.test(rawEpoch)) {
      throw new Error('SBOM_TIMESTAMP_NOT_DETERMINISTIC: SOURCE_DATE_EPOCH is not an integer');
    }
    return new Date(Number(rawEpoch) * 1000).toISOString();
  }
  let out = '';
  try {
    out = git(root, ['log', '-1', '--format=%cI', '--', ...SOURCE_PATHS]);
  } catch {
    out = '';
  }
  if (!out) {
    throw new Error(
      'SBOM_TIMESTAMP_NOT_DETERMINISTIC: no SOURCE_DATE_EPOCH and no git history for ' + SOURCE_PATHS.join(',')
    );
  }
  const date = new Date(out);
  if (Number.isNaN(date.getTime())) {
    throw new Error('SBOM_TIMESTAMP_NOT_DETERMINISTIC: unparseable git commit date "' + out + '"');
  }
  return date.toISOString();
}

function assertSourceDateEpochMatches(timestampIso, root) {
  const rawEpoch = String(process.env.SOURCE_DATE_EPOCH || '').trim();
  if (!rawEpoch) return { enforced: false };
  const expected = new Date(Number(rawEpoch) * 1000).toISOString();
  return { enforced: true, expected, matches: expected === timestampIso };
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = canonicalize(value[key]);
    return out;
  }
  return value;
}

/** Canonical JSON: recursively sorted keys, 2-space indent, single trailing newline. */
function canonicalJson(value) {
  return JSON.stringify(canonicalize(value), null, 2) + '\n';
}

function committedBlobSha(root, relativePath) {
  try {
    return git(root, ['rev-parse', 'HEAD:' + relativePath]);
  } catch {
    return '';
  }
}

function workingTreeBlobSha(root, relativePath) {
  try {
    return git(root, ['hash-object', path.join(root, relativePath)]);
  } catch {
    return '';
  }
}

module.exports = {
  SOURCE_PATHS,
  repoRoot,
  deriveTimestampIso,
  assertSourceDateEpochMatches,
  canonicalJson,
  canonicalize,
  committedBlobSha,
  workingTreeBlobSha
};
