'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const webRoot = path.resolve(__dirname, '..', 'web', 'verify');
const html = fs.readFileSync(path.join(webRoot, 'release.html'), 'utf8');
const script = fs.readFileSync(path.join(webRoot, 'release-proof.js'), 'utf8');

const localeManifest = JSON.parse(fs.readFileSync(
  path.resolve(__dirname, '..', 'web', 'i18n', 'locales', 'manifest.json'), 'utf8'
));
const localeRegister = JSON.parse(fs.readFileSync(
  path.resolve(__dirname, '..', 'docs', 'contact-center', 'I18N_COMPLETION_REGISTER.json'), 'utf8'
));

test('release proof locale claims stay aligned with the canonical runtime manifest', () => {
  assert.equal(localeManifest.localeCount, 100);
  assert.equal(localeManifest.locales.length, 100);
  assert.equal(localeRegister.summary.draftTranslationLocales, 99);
  assert.equal(localeRegister.summary.englishFallbackLocales, 0);
  assert.equal(localeRegister.withdrawnLocales.length, 9);
  assert.match(html, /100 SELECTABLE LOCALES/);
  assert.match(html, /Native-speaker review remains 0\/99 machine-draft locales/);
  assert.doesNotMatch(html, /114 INTERFACE \/ 105 CONVERSATION|13 explicit English-fallback locales|0 \/ 114 REVIEWED/);
});

test('release proof page publishes successful CI evidence separately from Production certification', () => {
  assert.match(html, /Engineering evidence — scoped to this deployment/);
  assert.match(html, /id="ciScopeDetails"/);
  assert.match(html, /CI success does not replace production tenant behavior, PITR, or signed archive attestation/);
  assert.doesNotMatch(html, /44552772156|44552772494|d672dce8f18e1d7095aed3126aedb0f995796144/);
  assert.match(html, /id="signedRoutesEvidence"/);
  assert.match(html, /id="pitrEvidence"/);
  assert.match(html, /PASS — Run 45013074938/);
  assert.match(html, /full-data comparison covered 136 public tables/);
  assert.match(html, /does not establish a contractual RPO\/RTO/);
  assert.match(html, /id="archiveEvidence"/);
  assert.match(html, /NOT BOUND TO THIS DEPLOYMENT/);
  assert.doesNotMatch(html, /no Production route results (0 tested)/);
  assert.doesNotMatch(html, /PITR probe not run; restore differs in six application tables/);
  assert.doesNotMatch(html, /NOT PRODUCED — no verified signed archive/);
  assert.match(html, /Live PostgreSQL catalog configuration/);
  assert.match(html, /358\/358 route-specific PostgreSQL HTTP probes and 3\/3 authenticated tenant business flows/);
  assert.match(html, /Automated Neon backup schedule/);
  assert.match(html, /CRS \/ BOT RULES LOG-ONLY/);
  assert.match(html, /NO LICENSE GRANT/);
  assert.match(html, /100 SELECTABLE LOCALES/);
  assert.match(html, /1 English source locale and 99 machine-assisted draft locales/);
  assert.match(html, /nine withdrawn codes \(ms, sw, hy, uz, my, ml, es, sr, te\) are also excluded/);
  assert.match(html, /No fallback-only locale is selectable/);
  assert.match(html, /production language qualification remains 0\/100 selectable runtime locales/);
});

test('release proof renderer distinguishes native deployment identity and live catalog configuration from Action attestation', async () => {
  const elements = new Map();
  const getElement = (id) => {
    if (!elements.has(id)) {
      const classes = new Set();
      elements.set(id, {
        textContent: '',
        href: '',
        classList: {
          add: (name) => classes.add(name),
          remove: (...names) => names.forEach((name) => classes.delete(name)),
          contains: (name) => classes.has(name)
        },
        removeAttribute(name) { if (name === 'href') this.href = ''; }
      });
    }
    return elements.get(id);
  };
  const document = { getElementById: getElement };
  const responses = {
    '/api/verify/release': {
      status: 'UNVERIFIED',
      sourceCommit: '68505535f1c2fabd2a786094f8f64d234d26e123',
      releaseTag: null,
      sourceCommitIdentitySource: 'unverified',
      deployment: { status: 'identified', id: 'dpl_AgWqB4kaSRXhdsmKfvXg9qgeQgt9' },
      ci: { status: 'UNVERIFIED', pipelineId: null },
      gates: {
        commercialClosure: 'UNVERIFIED',
        livePostgresRls: 'UNVERIFIED',
        productionSessionTenantBoundary: 'NOT_VERIFIED',
        productionRecoveryBundle: 'NOT_VERIFIED',
        productionIsolationCertification: 'NOT_CERTIFIED'
      },
      productionAcceptance: { status: 'NOT_VERIFIED' },
      packageFingerprint: { status: 'UNVERIFIED', value: null }
    },
    '/api/verify/deployment': {
      status: 'identified',
      source: {
        provider: 'github',
        commitSha: '68505535f1c2fabd2a786094f8f64d234d26e123',
        commitIdentitySource: 'vercel-git-metadata'
      }
    },
    '/api/verify/database-security': {
      status: 'IDENTITY_PLANE_RLS_ENFORCED',
      publicSchema: {
        ordinaryTableCount: 136,
        rlsEnabledTableCount: 135,
        rlsForcedTableCount: 135,
        nonPostgisTablesWithoutRlsCount: 0,
        nonPostgisTablesWithoutForceRlsCount: 0
      },
      runtimeRole: { status: 'LEAST_PRIVILEGE_PRESENT' }
    }
  };
  const fetch = async (url) => ({
    ok: Boolean(responses[url]),
    json: async () => responses[url]
  });
  const result = vm.runInNewContext(script, {
    document,
    fetch,
    encodeURIComponent,
    Promise,
    String,
    Error
  });
  await result;

  assert.equal(getElement('ciGate').textContent, 'UNVERIFIED');
  assert.equal(getElement('ciGate').classList.contains('warn'), true);
  assert.equal(getElement('identitySource').classList.contains('warn'), true);
  assert.match(getElement('deploymentSourceEvidence').textContent, /IDENTIFIED — vercel-git-metadata/);
  assert.match(getElement('deployedCommitEvidence').textContent, /^68505535/);
  assert.equal(getElement('databaseCatalogEvidence').textContent, 'PASS — LIVE CATALOG CONFIGURATION');
  assert.equal(getElement('databaseCatalogEvidence').classList.contains('ok'), true);
  assert.match(getElement('dbCatalogDetails').textContent, /Catalog-only evidence/);
  assert.equal(getElement('isolationGate').textContent, 'NOT_CERTIFIED');
  assert.equal(getElement('sessionGate').textContent, 'NOT_VERIFIED');
  assert.equal(getElement('recoveryGate').textContent, 'NOT_VERIFIED');
});


test('release proof renderer requires all 68 live route bindings and does not confuse branch-point recovery with PITR', async () => {
  const elements = new Map();
  const getElement = (id) => {
    if (!elements.has(id)) {
      const classes = new Set();
      elements.set(id, {
        textContent: '',
        href: '',
        classList: {
          add: (...names) => names.forEach(name => classes.add(name)),
          remove: (...names) => names.forEach(name => classes.delete(name))
        },
        removeAttribute(name) { if (name === 'href') this.href = ''; }
      });
    }
    return elements.get(id);
  };
  const proof = {
    status: 'PASS',
    sourceCommit: 'a'.repeat(40),
    sourceCommitIdentitySource: 'github-actions-cli-assertion',
    deployment: { id: 'dpl_Production123', environment: 'production' },
    ci: { status: 'PASS', pipelineId: 44735471699 },
    gates: {
      commercialClosure: 'PASS',
      livePostgresRls: 'PASS_TEST_SCOPE',
      productionSessionTenantBoundary: 'PASS_PRODUCTION_PROBE_SCOPE',
      productionRecoveryBundle: 'PASS_PRODUCTION_ROW_COUNT_SCOPE',
      productionIsolationCertification: 'CERTIFIED',
      signedTenantSessionRouteCoverage: 'PASS_PRODUCTION_ROUTE_SCOPE',
      neonPointInTimeRecovery: 'PASS_BRANCH_POINT'
    },
    signedTenantRouteCoverage: {
      status: 'PASS',
      expectedRouteCount: 68,
      coveredRouteCount: 68,
      failedRouteCount: 0,
      testedRoutes: 68,
      commitBound: true,
      pipelineBound: true,
      parentBranchBound: true,
      deploymentIdBound: true,
      manifestBound: true,
      inventoryBound: true,
      routeResultsValid: true
    },
    productionAcceptance: { status: 'PASS' },
    packageFingerprint: { status: 'PUBLISHED', value: 'b'.repeat(64) }
  };
  const context = {
    document: { getElementById: getElement },
    fetch: async () => ({ ok: true, json: async () => proof }),
    encodeURIComponent,
    Promise,
    String,
    Error
  };
  const execution = vm.runInNewContext(script, context);
  await execution;
  await new Promise(resolve => setImmediate(resolve));

  assert.match(getElement('signedRoutesEvidence').textContent, /^PASS — 68\/68 production-candidate/);
  assert.match(getElement('pitrEvidence').textContent, /BRANCH-POINT PASS ONLY/);
  assert.match(getElement('archiveEvidence').textContent, /package fingerprint alone is not a signed archive/);

  proof.releaseArchiveAttestation = {
    status: 'PASS',
    attestationVerified: true,
    signatureVerified: true,
    sourceCommit: proof.sourceCommit,
    pipelineId: 44396875990,
    sha256: 'c'.repeat(64)
  };
  vm.runInNewContext(script, context);
  await new Promise(resolve => setImmediate(resolve));
  assert.match(getElement('archiveEvidence').textContent, /^PASS — signed archive attestation verified/);
  assert.match(getElement('archiveEvidence').textContent, /c{64}/);
});
