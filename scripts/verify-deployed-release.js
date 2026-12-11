'use strict';

/**
 * Verify what production is actually running against the current branch head.
 *
 * CI success is not deployment proof: this script reads the public deployment
 * identity served by the running deployment itself and compares it with the
 * branch head resolved from the GitHub API. It reports drift explicitly
 * (production behind / ahead / diverged) and never upgrades an unverified
 * release gate to a pass.
 *
 * Usage:
 *   node scripts/verify-deployed-release.js [--base <url>] [--repo <owner/name>]
 *     [--branch main] [--out <file>] [--token <github-token>]
 *
 * Exit codes: 0 in sync, 3 drift, 4 unknown/insufficient evidence, 1 execution error.
 */

const fs = require('node:fs');

const SCHEMA_VERSION = 'opscore.deployed-release-verification.v1';
const DEFAULT_BASE = 'https://opscore-platform.vercel.app';
const DEFAULT_REPO = 'mosamiryamany-hub/opscore-platform';
const DEFAULT_BRANCH = 'main';

const URL_PATHS = ['/api/health', '/api/verify/deployment', '/api/verify/release'];

const VERIFIED_GATE_VALUES = new Set(['PASS', 'VERIFIED', 'CERTIFIED', 'DISCLOSED', 'REMAINING_BUYER']);

function parseBaseUrl(raw) {
  let url;
  try {
    url = new URL(String(raw || '').trim());
  } catch {
    throw new Error('BASE_URL_INVALID');
  }
  if (url.protocol !== 'https:') throw new Error('BASE_URL_NOT_HTTPS');
  if (url.username || url.password) throw new Error('BASE_URL_HAS_CREDENTIALS');
  if (url.search || url.hash) throw new Error('BASE_URL_HAS_QUERY_OR_FRAGMENT');
  if (!(url.hostname === 'opscore-platform.vercel.app' ||
    (url.hostname.startsWith('opscore-platform-') && url.hostname.endsWith('.vercel.app')))) {
    throw new Error('BASE_URL_NOT_ALLOWED');
  }
  return url.origin;
}

function parseRepo(raw) {
  const value = String(raw || '').trim();
  if (!/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(value)) throw new Error('REPO_INVALID');
  return value;
}

function parseCommit(raw) {
  const value = String(raw || '').trim().toLowerCase();
  return /^[a-f0-9]{40}$/.test(value) ? value : null;
}

function normalizeGates(gates) {
  if (!gates || typeof gates !== 'object' || Array.isArray(gates)) return { gates: {}, unverified: [] };
  const normalized = {};
  const unverified = [];
  for (const key of Object.keys(gates).sort()) {
    const value = gates[key];
    if (typeof value === 'string') {
      normalized[key] = value;
      if (!VERIFIED_GATE_VALUES.has(value)) unverified.push(key);
    } else if (value && typeof value === 'object' && typeof value.status === 'string') {
      normalized[key] = value.status;
      if (!VERIFIED_GATE_VALUES.has(value.status)) unverified.push(key);
    }
  }
  return { gates: normalized, unverified };
}

function classify(input) {
  const { deployedCommit, mainCommit, comparison } = input;
  if (!deployedCommit) return { productionStatus: 'UNKNOWN', reason: 'DEPLOYED_COMMIT_NOT_REPORTED' };
  if (!mainCommit) return { productionStatus: 'UNKNOWN', reason: 'BRANCH_HEAD_NOT_RESOLVED' };
  if (deployedCommit === mainCommit) return { productionStatus: 'IN_SYNC', reason: 'DEPLOYED_COMMIT_EQUALS_BRANCH_HEAD' };
  if (!comparison || typeof comparison !== 'object') {
    return { productionStatus: 'UNKNOWN', reason: 'COMMIT_COMPARISON_UNAVAILABLE' };
  }
  if (comparison.status === 'ahead') {
    return { productionStatus: 'PRODUCTION_BEHIND_BRANCH', reason: 'BRANCH_HEAD_IS_AHEAD_OF_DEPLOYMENT' };
  }
  if (comparison.status === 'behind') {
    return { productionStatus: 'PRODUCTION_AHEAD_OF_BRANCH', reason: 'DEPLOYMENT_IS_AHEAD_OF_BRANCH_HEAD' };
  }
  if (comparison.status === 'identical') {
    return { productionStatus: 'DIVERGED', reason: 'COMPARISON_IDENTICAL_BUT_COMMITS_DIFFER' };
  }
  if (comparison.status !== 'diverged') {
    return { productionStatus: 'UNKNOWN', reason: 'COMMIT_COMPARISON_UNAVAILABLE' };
  }
  return { productionStatus: 'DIVERGED', reason: 'COMMITS_NOT_ON_ONE_ANCESTRY_LINE' };
}

async function fetchJson(fetchImpl, url, options = {}) {
  const attempts = Number(options.attempts || 3);
  const timeoutMs = Number(options.timeoutMs || 15000);
  const headers = Object.assign({ accept: 'application/json', 'user-agent': 'opscore-deployed-release-verifier' }, options.headers || {});
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, { headers, signal: controller.signal, redirect: 'follow' });
      const text = await response.text();
      let body = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        body = null;
      }
      return { ok: response.ok, status: response.status, body, attempts: attempt, url };
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, status: 0, body: null, attempts, url, error: String(lastError?.message || 'FETCH_FAILED') };
}

async function collect(options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') throw new Error('FETCH_UNAVAILABLE');
  const baseUrl = parseBaseUrl(options.baseUrl || DEFAULT_BASE);
  const repo = parseRepo(options.repo || DEFAULT_REPO);
  const branch = String(options.branch || DEFAULT_BRANCH).trim();
  if (!/^[A-Za-z0-9._/-]+$/.test(branch)) throw new Error('BRANCH_INVALID');
  const githubHeaders = options.token ? { authorization: `Bearer ${options.token}` } : {};

  const endpoints = {};
  for (const path of URL_PATHS) endpoints[path] = await fetchJson(fetchImpl, baseUrl + path, options.fetchOptions);

  const branchResponse = await fetchJson(fetchImpl, `https://api.github.com/repos/${repo}/commits/${encodeURIComponent(branch)}`, {
    ...(options.fetchOptions || {}),
    headers: { ...githubHeaders, accept: 'application/vnd.github+json' }
  });

  const deployment = endpoints['/api/verify/deployment']?.body || {};
  const release = endpoints['/api/verify/release']?.body || {};
  const health = endpoints['/api/health']?.body || {};

  const deployedCommit = parseCommit(deployment?.source?.commitSha || release?.sourceCommit);
  const mainCommit = parseCommit(branchResponse?.body?.sha);

  let comparison = null;
  if (deployedCommit && mainCommit && deployedCommit !== mainCommit) {
    const compareResponse = await fetchJson(fetchImpl, `https://api.github.com/repos/${repo}/compare/${deployedCommit}...${mainCommit}`, {
      ...(options.fetchOptions || {}),
      headers: { ...githubHeaders, accept: 'application/vnd.github+json' }
    });
    comparison = compareResponse.ok && compareResponse.body
      ? { status: compareResponse.body.status, aheadBy: compareResponse.body.ahead_by, behindBy: compareResponse.body.behind_by, compareStatus: compareResponse.status }
      : { status: null, unavailableReason: `HTTP_${compareResponse.status}` };
  }

  const verdict = classify({ deployedCommit, mainCommit, comparison });
  const { gates, unverified } = normalizeGates(release?.gates);

  return {
    schemaVersion: SCHEMA_VERSION,
    checkedAt: new Date().toISOString(),
    baseUrl,
    repo,
    branch,
    httpEvidence: Object.fromEntries(Object.entries(endpoints).map(([path, result]) => [path, {
      httpStatus: result.status,
      ok: result.ok,
      attempts: result.attempts,
      error: result.error || null
    }])),
    github: {
      branchHeadResolved: Boolean(mainCommit),
      httpStatus: branchResponse.status,
      error: branchResponse.error || null
    },
    deployment: {
      id: deployment?.deployment?.id || release?.deployment?.id || null,
      environment: deployment?.deployment?.environment || release?.deployment?.environment || null,
      commitSha: deployedCommit,
      commitIdentitySource: deployment?.source?.commitIdentitySource || release?.sourceCommitIdentitySource || null,
      ref: deployment?.source?.ref || release?.deployment?.ref || null
    },
    branchHead: { commitSha: mainCommit },
    comparison,
    verdict: {
      productionStatus: verdict.productionStatus,
      reason: verdict.reason,
      deployedMatchesBranchHead: Boolean(deployedCommit && mainCommit && deployedCommit === mainCommit)
    },
    releaseProof: {
      status: release?.status || null,
      version: release?.version || null,
      sourceCommit: parseCommit(release?.sourceCommit),
      packageFingerprintStatus: release?.packageFingerprint?.status || null,
      packageFingerprintValue: release?.packageFingerprint?.value || null,
      releaseArchiveAttestationStatus: release?.releaseArchiveAttestation?.status || null,
      releaseArchiveSignatureStatus: release?.releaseArchiveAttestation?.signatureVerificationStatus || null,
      productionAcceptanceStatus: release?.productionAcceptance?.status || null,
      productionIsolationCertification: release?.gates?.productionIsolationCertification || null,
      gates,
      unverifiedGates: unverified
    },
    runtime: {
      healthy: health?.status === 'healthy',
      version: health?.version || null,
      engine: health?.engine || null
    }
  };
}

function exitCodeFor(verdict) {
  if (!verdict) return 4;
  if (verdict.productionStatus === 'IN_SYNC') return 0;
  if (verdict.productionStatus === 'UNKNOWN') return 4;
  return 3;
}

function parseArgs(argv) {
  const args = { baseUrl: DEFAULT_BASE, repo: DEFAULT_REPO, branch: DEFAULT_BRANCH, out: null, token: process.env.GITHUB_TOKEN || null };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (flag === '--base') { args.baseUrl = value; index += 1; }
    else if (flag === '--repo') { args.repo = value; index += 1; }
    else if (flag === '--branch') { args.branch = value; index += 1; }
    else if (flag === '--out') { args.out = value; index += 1; }
    else if (flag === '--token') { args.token = value; index += 1; }
    else if (flag === '--help' || flag === '-h') { args.help = true; }
    else throw new Error(`UNKNOWN_ARGUMENT:${flag}`);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write('node scripts/verify-deployed-release.js [--base <url>] [--repo <owner/name>] [--branch main] [--out <file>]\n');
    return;
  }
  const evidence = await collect({ baseUrl: args.baseUrl, repo: args.repo, branch: args.branch, token: args.token });
  const serialized = `${JSON.stringify(evidence, null, 2)}\n`;
  if (args.out) fs.writeFileSync(args.out, serialized);
  process.stdout.write(serialized);
  process.exitCode = exitCodeFor(evidence.verdict);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      status: 'ERROR',
      reason: String(error?.message || 'EXECUTION_FAILED').slice(0, 160)
    })}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  SCHEMA_VERSION,
  DEFAULT_BASE,
  DEFAULT_BRANCH,
  DEFAULT_REPO,
  URL_PATHS,
  VERIFIED_GATE_VALUES,
  parseBaseUrl,
  parseRepo,
  parseCommit,
  normalizeGates,
  classify,
  fetchJson,
  collect,
  exitCodeFor,
  parseArgs
};
