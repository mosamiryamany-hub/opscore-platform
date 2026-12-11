'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  SCHEMA_VERSION,
  parseBaseUrl,
  parseRepo,
  parseCommit,
  normalizeGates,
  classify,
  fetchJson,
  collect,
  exitCodeFor,
  parseArgs
} = require('../../scripts/verify-deployed-release');

const DEPLOYED = '1e39edc00411b932975e737a6e41ce6205475ca7';
const MAIN = '8ccfabfe566ca0dc53d672b850ea7a1f23c50436';

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body))
  };
}

function fakeFetch(routes) {
  const calls = [];
  const impl = async (url) => {
    calls.push(String(url));
    for (const [fragment, handler] of Object.entries(routes)) {
      if (String(url).includes(fragment)) {
        return typeof handler === 'function' ? handler(String(url)) : jsonResponse(handler);
      }
    }
    return jsonResponse({ error: 'not found' }, 404);
  };
  impl.calls = calls;
  return impl;
}

test('deployment base URL must be the allow-listed HTTPS Vercel origin', () => {
  assert.equal(parseBaseUrl('https://opscore-platform.vercel.app/'), 'https://opscore-platform.vercel.app');
  assert.equal(parseBaseUrl('https://opscore-platform-g737j42ob-fiber-nexus1.vercel.app'), 'https://opscore-platform-g737j42ob-fiber-nexus1.vercel.app');
  assert.throws(() => parseBaseUrl('http://opscore-platform.vercel.app'), /BASE_URL_NOT_HTTPS/);
  assert.throws(() => parseBaseUrl('https://user:pass@opscore-platform.vercel.app'), /BASE_URL_HAS_CREDENTIALS/);
  assert.throws(() => parseBaseUrl('https://opscore-platform.vercel.app/?x=1'), /BASE_URL_HAS_QUERY_OR_FRAGMENT/);
  assert.throws(() => parseBaseUrl('https://evil.example.com'), /BASE_URL_NOT_ALLOWED/);
  assert.throws(() => parseBaseUrl('not-a-url'), /BASE_URL_INVALID/);
});

test('repository, branch and commit inputs are validated before any network call', () => {
  assert.equal(parseRepo('mosamiryamany-hub/opscore-platform'), 'mosamiryamany-hub/opscore-platform');
  assert.throws(() => parseRepo('mosamiryamany-hub'), /REPO_INVALID/);
  assert.throws(() => parseRepo('owner/repo/extra'), /REPO_INVALID/);
  assert.equal(parseCommit(DEPLOYED.toUpperCase()), DEPLOYED);
  assert.equal(parseCommit('not-a-sha'), null);
  assert.throws(() => parseArgs(['--out', 'x.json', '--bogus']), /UNKNOWN_ARGUMENT/);
  assert.equal(parseArgs(['--base', 'https://opscore-platform.vercel.app', '--out', 'x.json']).out, 'x.json');
});

test('production status is classified from commit identity, never from CI success', () => {
  assert.deepEqual(classify({ deployedCommit: MAIN, mainCommit: MAIN }), {
    productionStatus: 'IN_SYNC',
    reason: 'DEPLOYED_COMMIT_EQUALS_BRANCH_HEAD'
  });
  assert.equal(classify({ deployedCommit: DEPLOYED, mainCommit: MAIN, comparison: { status: 'ahead', aheadBy: 204 } }).productionStatus, 'PRODUCTION_BEHIND_BRANCH');
  assert.equal(classify({ deployedCommit: MAIN, mainCommit: DEPLOYED, comparison: { status: 'behind', behindBy: 12 } }).productionStatus, 'PRODUCTION_AHEAD_OF_BRANCH');
  assert.equal(classify({ deployedCommit: DEPLOYED, mainCommit: MAIN, comparison: { status: 'diverged' } }).productionStatus, 'DIVERGED');
  assert.equal(classify({ deployedCommit: DEPLOYED, mainCommit: MAIN, comparison: { status: null } }).productionStatus, 'UNKNOWN');
  assert.equal(classify({ deployedCommit: null, mainCommit: MAIN }).productionStatus, 'UNKNOWN');
  assert.equal(classify({ deployedCommit: DEPLOYED, mainCommit: null }).productionStatus, 'UNKNOWN');
});

test('only IN_SYNC exits zero; drift and unknown evidence stay non-zero', () => {
  assert.equal(exitCodeFor({ productionStatus: 'IN_SYNC' }), 0);
  assert.equal(exitCodeFor({ productionStatus: 'PRODUCTION_BEHIND_BRANCH' }), 3);
  assert.equal(exitCodeFor({ productionStatus: 'DIVERGED' }), 3);
  assert.equal(exitCodeFor({ productionStatus: 'UNKNOWN' }), 4);
});

test('release gates are reported as unverified unless they state a verified value', () => {
  const { gates, unverified } = normalizeGates({
    livePostgresRls: 'UNVERIFIED',
    productionIsolationCertification: 'NOT_CERTIFIED',
    mobileStoreArtifacts: 'REMAINING_BUYER',
    runtime: { status: 'PASS' },
    ignored: 7
  });
  assert.equal(gates.livePostgresRls, 'UNVERIFIED');
  assert.equal(gates.runtime, 'PASS');
  assert.deepEqual(unverified, ['livePostgresRls', 'productionIsolationCertification']);
  assert.deepEqual(normalizeGates(null), { gates: {}, unverified: [] });
});

test('collection evidence binds the running deployment to the branch head and keeps unverified gates', async () => {
  const fetchImpl = fakeFetch({
    '/api/health': { status: 'healthy', version: '0.11.62', engine: 'postgres' },
    '/api/verify/deployment': {
      status: 'identified',
      source: { ref: 'main', commitSha: DEPLOYED, commitIdentitySource: 'vercel-git-metadata' },
      deployment: { environment: 'production', id: 'dpl_TEST', method: 'git' }
    },
    '/api/verify/release': {
      status: 'UNVERIFIED',
      version: '0.11.62',
      sourceCommit: DEPLOYED,
      gates: { livePostgresRls: 'UNVERIFIED', mobileStoreArtifacts: 'REMAINING_BUYER' },
      packageFingerprint: { status: 'UNVERIFIED', value: null },
      productionAcceptance: { status: 'NOT_VERIFIED' }
    },
    'api.github.com/repos/o/r/commits/main': { sha: MAIN },
    'api.github.com/repos/o/r/compare/': { status: 'ahead', ahead_by: 204, behind_by: 0 }
  });

  const evidence = await collect({ fetchImpl, baseUrl: 'https://opscore-platform.vercel.app', repo: 'o/r', branch: 'main' });

  assert.equal(evidence.schemaVersion, SCHEMA_VERSION);
  assert.equal(evidence.deployment.commitSha, DEPLOYED);
  assert.equal(evidence.deployment.commitIdentitySource, 'vercel-git-metadata');
  assert.equal(evidence.branchHead.commitSha, MAIN);
  assert.equal(evidence.verdict.productionStatus, 'PRODUCTION_BEHIND_BRANCH');
  assert.equal(evidence.verdict.deployedMatchesBranchHead, false);
  assert.equal(evidence.comparison.aheadBy, 204);
  assert.equal(evidence.releaseProof.status, 'UNVERIFIED');
  assert.equal(evidence.releaseProof.productionAcceptanceStatus, 'NOT_VERIFIED');
  assert.deepEqual(evidence.releaseProof.unverifiedGates, ['livePostgresRls']);
  assert.equal(evidence.runtime.healthy, true);
  assert.equal(exitCodeFor(evidence.verdict), 3);
});

test('a deployment that reports no commit identity is UNKNOWN, not a pass', async () => {
  const fetchImpl = fakeFetch({
    '/api/health': { status: 'healthy', version: '0.11.62' },
    '/api/verify/deployment': { status: 'unidentified' },
    '/api/verify/release': { status: 'UNVERIFIED' },
    'api.github.com/repos/o/r/commits/main': { sha: MAIN }
  });
  const evidence = await collect({ fetchImpl, baseUrl: 'https://opscore-platform.vercel.app', repo: 'o/r', branch: 'main' });
  assert.equal(evidence.deployment.commitSha, null);
  assert.equal(evidence.verdict.productionStatus, 'UNKNOWN');
  assert.equal(exitCodeFor(evidence.verdict), 4);
});

test('unreachable deployment endpoints fail closed with recorded HTTP evidence', async () => {
  const fetchImpl = fakeFetch({
    '/api/health': () => jsonResponse('', 503),
    '/api/verify/deployment': () => jsonResponse({}, 500),
    '/api/verify/release': () => jsonResponse('', 502),
    'api.github.com/repos/o/r/commits/main': () => jsonResponse({ message: 'rate limited' }, 403)
  });
  const evidence = await collect({ fetchImpl, baseUrl: 'https://opscore-platform.vercel.app', repo: 'o/r', branch: 'main' });
  assert.equal(evidence.httpEvidence['/api/health'].httpStatus, 503);
  assert.equal(evidence.github.branchHeadResolved, false);
  assert.equal(evidence.verdict.productionStatus, 'UNKNOWN');
  assert.equal(evidence.runtime.healthy, false);
});

test('fetch retries once per attempt and returns the last failure instead of throwing', async () => {
  let attempts = 0;
  const flaky = async () => {
    attempts += 1;
    if (attempts < 2) throw new Error('ECONNRESET');
    return jsonResponse({ ok: true });
  };
  const result = await fetchJson(flaky, 'https://opscore-platform.vercel.app/api/health', { attempts: 3, timeoutMs: 1000 });
  assert.equal(result.ok, true);
  assert.equal(result.attempts, 2);

  const alwaysFail = async () => { throw new Error('ENOTFOUND'); };
  const failed = await fetchJson(alwaysFail, 'https://opscore-platform.vercel.app/api/health', { attempts: 2, timeoutMs: 1000 });
  assert.equal(failed.ok, false);
  assert.equal(failed.status, 0);
  assert.match(failed.error, /ENOTFOUND/);
});
