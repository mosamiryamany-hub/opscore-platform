'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workflowPath = path.join(__dirname, '..', '..', '.github', 'workflows', 'vercel-deploy.yml');
const workflow = fs.readFileSync(workflowPath, 'utf8');
const deployStart = workflow.indexOf('\n  deploy:\n');
assert.notEqual(deployStart, -1, 'vercel-deploy workflow must define deploy job');
const deploy = workflow.slice(deployStart);

function step(name) {
  const anchor = `      - name: ${name}\n`;
  const index = deploy.indexOf(anchor);
  assert.ok(index >= 0, `missing deploy step: ${name}`);
  const next = deploy.indexOf('\n      - name: ', index + anchor.length);
  return deploy.slice(index, next < 0 ? deploy.length : next);
}

test('pull requests run the verification job without invoking the production deploy job', () => {
  assert.match(workflow, /pull_request:\n\s+branches: \[main\]/);
  const verifyHeader = workflow.slice(workflow.indexOf('  verify:'), workflow.indexOf('  deploy:'));
  assert.match(workflow, /source-verify:\s*\n\s+name: vercel-source-verify/);
  assert.match(verifyHeader, /name: vercel-contract-verify/);
  assert.match(verifyHeader, /needs: \[source-verify, postgres-acceptance, mobile-scope, mobile-audit\]/);
  assert.match(verifyHeader, /MOBILE_SCOPE_RESULT:\s*\$\{\{\s*needs\.mobile-scope\.result\s*\}\}/);
  assert.match(verifyHeader, /MOBILE_CHANGED:\s*\$\{\{\s*needs\.mobile-scope\.outputs\.changed\s*\}\}/);
  assert.match(verifyHeader, /MOBILE_AUDIT_RESULT:\s*\$\{\{\s*needs\.mobile-audit\.result\s*\}\}/);
  assert.match(verifyHeader, /test "\$MOBILE_SCOPE_RESULT" = "success"/);
  assert.match(verifyHeader, /if \[ "\$MOBILE_CHANGED" = "true" \]; then[\s\S]*test "\$MOBILE_AUDIT_RESULT" = "success"/);
  assert.match(verifyHeader, /always\(\)/);
  assert.match(verifyHeader, /SOURCE_VERIFY_RESULT:[\s\S]*POSTGRES_ACCEPTANCE_RESULT:/);
  assert.match(verifyHeader, /SOURCE_VERIFY_NOT_PASS/);
  assert.match(verifyHeader, /DISPOSABLE_POSTGRES_18_ACCEPTANCE_NOT_PASS/);
  const deployHeader = deploy.slice(0, deploy.indexOf('      - uses: actions/checkout'));
  assert.match(deployHeader, /needs: \[verify, postgres-acceptance\]/);
  assert.match(deployHeader, /github\.event_name == 'workflow_dispatch'\s*&&\s*github\.ref == 'refs\/heads\/main'/);
  assert.match(deployHeader, /confirm_production_deployment == 'I_AUTHORIZE_PRODUCTION_DEPLOYMENT'/);
  const acceptanceStart = workflow.indexOf('  postgres-acceptance:' + String.fromCharCode(10));
  const acceptanceEnd = workflow.indexOf('  deploy:' + String.fromCharCode(10), acceptanceStart);
  assert.ok(acceptanceStart >= 0 && acceptanceEnd > acceptanceStart);
  const acceptanceHeader = workflow.slice(acceptanceStart, acceptanceEnd);
  assert.match(acceptanceHeader, /if: >-\s*\n\s+\(github\.event_name == 'pull_request' && github\.base_ref == 'main'\)[\s\S]*github\.event_name == 'push'[\s\S]*github\.ref == 'refs\/heads\/main'/);
  assert.match(acceptanceHeader, /uses: \.\/\.github\/workflows\/digital-twin-postgres-live\.yml/);
});

test('deploy workflow does not attempt to expose Vercel Sensitive environment values to CI', () => {
  assert.doesNotMatch(deploy, /vercel env run/);
  assert.match(deploy, /vercel pull --yes --environment=production/);
  assert.doesNotMatch(deploy, /Resolve production database identity \(read-only\)/);
});

test('runtime DB identity is proven on the held candidate before release publication; final staged deploy still requires full smoke', () => {
  const packageStep = step('Compute package fingerprint for this commit');
  const identityStep = step('Embed current GitHub Actions release identity');
  const heldCandidateStep = step('Create held staged Production candidate without changing the live domain');
  const oidcPreflightStep = step('Request fresh scoped OIDC identity for held-candidate runtime identity preflight');
  const runtimePreflightStep = step('Verify exact held-candidate runtime identity before publishing release flags');
  const publishStep = step('Publish exact certified release evidence and enable signed tenant context');
  const buildStep = step('Build Vercel output');
  const bindStep = step('Verify Vercel output contains the current release identity');
  const evidenceStep = step('Verify deploy-workspace acceptance evidence matches release identity');
  const stageStep = step('Create staged production deployment without changing the live domain');
  const smokeStep = step('Verify staged production HTTP, database, security and release proofs');

  assert.match(packageStep, /git archive --format=zip/);
  assert.match(identityStep, /write-vercel-release-identity\.js/);
  assert.match(heldCandidateStep, /vercel deploy --prebuilt --prod --skip-domain/);
  assert.match(oidcPreflightStep, /request-vercel-trusted-oidc\.js/);
  assert.match(runtimePreflightStep, /--identity-preflight-only/);
  assert.match(runtimePreflightStep, /production-runtime-diagnostic\.js/);
  assert.match(runtimePreflightStep, /steps\.candidate_deployment\.outputs\.id/);
  assert.match(runtimePreflightStep, /steps\.prepare_candidate_env\.outputs\.probe_token/);
  assert.match(publishStep, /production-candidate-environment\.js publish/);
  assert.match(buildStep, /vercel build --prod/);
  assert.match(bindStep, /VERCEL_RELEASE_IDENTITY_VERIFY=PASS/);
  assert.match(evidenceStep, /DEPLOY_WORKSPACE_ACCEPTANCE_BIND=PASS/);
  assert.match(stageStep, /vercel deploy --prebuilt --prod --skip-domain/);
  assert.match(smokeStep, /steps\.production_runtime\.outputs\.allowed == 'true'/);
  assert.ok(deploy.indexOf(heldCandidateStep) < deploy.indexOf(runtimePreflightStep));
  assert.ok(deploy.indexOf(oidcPreflightStep) < deploy.indexOf(runtimePreflightStep));
  assert.ok(deploy.indexOf(runtimePreflightStep) < deploy.indexOf(publishStep));
  assert.ok(deploy.indexOf(publishStep) < deploy.indexOf(buildStep));
  assert.ok(deploy.indexOf(evidenceStep) < deploy.indexOf(stageStep));
  assert.ok(deploy.indexOf(stageStep) < deploy.indexOf(smokeStep));
  assert.doesNotMatch(deploy, /Verify staged production runtime identity and all release gates/);
});

test('staged production promotion remains fail-closed even after explicit manual dispatch authorization', () => {
  const smoke = step('Verify staged production HTTP, database, security and release proofs');
  assert.match(smoke, /if:.*run_mode == 'AUTHORIZE_PRODUCTION_RELEASE'.*steps\.production_runtime\.outputs\.allowed == 'true'/,
    'smoke must stay gated by Runtime attestation');
  const promote = step('Promote only the verified staged deployment');
  assert.match(promote,
    /steps\.production_runtime\.outputs\.allowed == 'true'\s*&&\s*steps\.production_smoke\.outcome == 'success'/,
    'promotion requires both Runtime attestation and successful staged smoke');
  assert.doesNotMatch(promote, /I_AUTHORIZE_PRODUCTION_DEPLOYMENT/,
    'a manual confirmation must never bypass failed Runtime or smoke checks');
  const finalGate = step('Fail unless production promotion and public-domain verification completed');
  assert.match(finalGate, /test "\$RUNTIME_OUTCOME" = "success"/);
  assert.match(finalGate, /test "\$RUNTIME_ALLOWED" = "true"/);
  assert.match(finalGate, /test "\$SMOKE_OUTCOME" = "success"/);
  assert.match(finalGate, /test "\$PROMOTE_OUTCOME" = "success"/);
  assert.match(finalGate, /test "\$DOMAIN_OUTCOME" = "success"/);
  assert.doesNotMatch(finalGate, /github\.event_name.*workflow_dispatch.*then/);
  assert.doesNotMatch(deploy, /production_preflight/);
});

test('a missing 68-route Production matrix is never replaced with synthetic deferred evidence', () => {
  const embed = step('Embed acceptance and behavioral evidence into serverless bundle');
  assert.doesNotMatch(embed, /DEFERRED_POST_PROMOTE|GENERATED_SIGNED_COVERAGE_PLACEHOLDER/);
  assert.match(embed, /SIGNED_TENANT_CONTEXT_PRODUCTION_COVERAGE=NOT_VERIFIED/);
  assert.match(embed, /if \[ -s "\$signed_coverage" \]; then/);
  assert.match(embed, /cp "\$signed_coverage" "backend\/src\/embedded-evidence\/SIGNED_TENANT_CONTEXT_PRODUCTION_COVERAGE\.json"/);
});

test('deploy workflow never rebinds stale production behavioral evidence to a new candidate', () => {
  assert.doesNotMatch(deploy, /Stamp production behavioral evidence with deploy candidate commit/);
  assert.doesNotMatch(deploy, /data\.sourceCommitHint\s*=\s*commit/);
  assert.doesNotMatch(deploy, /probesReexecuted:\s*false/);
  // PR161 consolidates behavioral evidence validation into a single behavioralPass()
  // evaluator (stronger than main's two duplicated sites: it adds pipelineId binding,
  // databaseName, verificationScope and ten named session checks at the same place).
  // The guard therefore requires exactly one call site, and exactly one consumer.
  assert.equal((deploy.match(/noEvidenceRebind\(recovery\)/g) || []).length, 1);
  assert.equal((deploy.match(/noEvidenceRebind\(session\)/g) || []).length, 1);
  assert.equal((deploy.match(/const ok = behavioralPass\(\);/g) || []).length, 1);
  const certification = step('Resolve production isolation certification from exact candidate evidence');
  assert.match(certification, /sourceCommitMatches/);
  assert.match(certification, /CERTIFIED/);
  assert.match(certification, /NOT_CERTIFIED/);
});

test('Production release flags fail closed when isolation evidence is not certified', () => {
  const publish = step('Publish exact certified release evidence and enable signed tenant context');
  assert.match(publish, /ISOLATION_CERT: \$\{\{ steps\.isolation_cert\.outputs\.certified \}\}/);
  assert.match(publish, /BEHAVIORAL: \$\{\{ steps\.isolation_cert\.outputs\.behavioral \}\}/);
  assert.match(publish, /production-candidate-environment\.js publish/);
});

test('Production environment is not mutated before current-commit evidence and isolation certification pass', () => {
  const earlyGate = step('Require current-commit production evidence before creating staged deployment');
  const publish = step('Publish exact certified release evidence and enable signed tenant context');
  const build = step('Build Vercel output');
  assert.doesNotMatch(deploy, /Publish acceptance evidence hash to Vercel production env/);
  assert.ok(deploy.indexOf(earlyGate) < deploy.indexOf(publish));
  assert.match(earlyGate, /PRODUCTION_ACCEPTANCE_EVIDENCE_MISSING_OR_INVALID/);
  assert.match(earlyGate, /PRODUCTION_ISOLATION_NOT_CERTIFIED/);
  assert.match(earlyGate, /PRODUCTION_BEHAVIORAL_EVIDENCE_NOT_VERIFIED/);
  assert.match(publish, /ISOLATION_CERT: \$\{\{ steps\.isolation_cert\.outputs\.certified \}\}/);
  assert.match(publish, /BEHAVIORAL: \$\{\{ steps\.isolation_cert\.outputs\.behavioral \}\}/);
  assert.match(publish, /production-candidate-environment\.js publish/);
  assert.match(build, /steps\.isolation_cert\.outputs\.certified == 'CERTIFIED'/);
  assert.match(build, /steps\.isolation_cert\.outputs\.behavioral == 'true'/);
  assert.ok(deploy.indexOf(publish) < deploy.indexOf(build));
  assert.ok(deploy.indexOf(earlyGate) < deploy.indexOf(step('Create staged production deployment without changing the live domain')));
});


test('Runtime diagnostic requires explicit read-only zero-write and full production evidence', () => {
  const runnerPath = path.join(__dirname, '..', '..', 'scripts', 'production-runtime-diagnostic.js');
  const runner = fs.readFileSync(runnerPath, 'utf8');
  assert.match(runner, /database\.transactionMode === 'READ_ONLY'/);
  assert.match(runner, /database\.writeOperations === 0/);
  assert.match(runner, /database\.productionCertification === false/);
  assert.match(runner, /productionHoldConfiguredFalse/);
  assert.match(runner, /isolationCertification/);
  assert.match(runner, /migration_056_hash/);
});


test('Production promotion requires exact 68-route signed-session evidence before any Vercel environment mutation', () => {
  const certification = step('Resolve production isolation certification from exact candidate evidence');
  const earlyGate = step('Require current-commit production evidence before creating staged deployment');
  const publish = step('Publish exact certified release evidence and enable signed tenant context');
  const proof = fs.readFileSync(path.join(__dirname, '..', 'src', 'release-proof.js'), 'utf8');
  assert.ok(certification.includes('SIGNED_TENANT_CONTEXT_PRODUCTION_COVERAGE.json'));
  assert.ok(certification.includes('routeRows.length === 68'));
  assert.ok(certification.includes('exactPipeline(session)'));
  assert.ok(certification.includes('exactPipeline(recovery)'));
  assert.ok(certification.includes('expectedPipeline'));
  assert.ok(proof.includes('readProductionSignedTenantRouteCoverageEvidence'));
  assert.ok(proof.includes("productionIsolationCertification === 'CERTIFIED'"));
  assert.ok(!proof.includes("'NOT_CERTIFIED', 'CERTIFIED'"));
  assert.ok(deploy.indexOf(certification) < deploy.indexOf(earlyGate));
  assert.ok(deploy.indexOf(earlyGate) < deploy.indexOf(publish));
});


test('Production deploy requires an explicit one-shot workflow dispatch and owner enable flag', () => {
  const deployHeader = deploy.slice(0, deploy.indexOf('      - uses: actions/checkout'));
  assert.match(deployHeader, /github\.event_name == 'workflow_dispatch'/);
  assert.match(deployHeader, /confirm_production_deployment == 'I_AUTHORIZE_PRODUCTION_DEPLOYMENT'/);
  assert.match(deployHeader, /vars\.OPSC_PRODUCTION_AUTODEPLOY_ENABLED == 'true'/);
  assert.doesNotMatch(deployHeader, /github\.event_name == 'push'/);
  assert.match(workflow, /confirm_production_deployment:/);
});


test('candidate evidence-only mode is separated from Production certification and promotion', () => {
  const dispatch = workflow.slice(workflow.indexOf('  workflow_dispatch:'), workflow.indexOf('  pull_request:'));
  assert.match(dispatch, /run_mode:/);
  assert.match(dispatch, /CANDIDATE_EVIDENCE_ONLY/);
  assert.match(dispatch, /AUTHORIZE_PRODUCTION_RELEASE/);

  const deployHeader = deploy.slice(0, deploy.indexOf('      - uses: actions/checkout'));
  assert.match(deployHeader, /run_mode == 'CANDIDATE_EVIDENCE_ONLY'/);
  assert.match(deployHeader, /run_mode == 'AUTHORIZE_PRODUCTION_RELEASE'/);
  assert.match(deployHeader, /confirm_production_deployment == 'I_AUTHORIZE_PRODUCTION_DEPLOYMENT'/);

  const preflight = step('Preflight Vercel and Neon paid-plan and branch capacity (read-only)');
  const prepare = step('Prepare Production candidate environment with fail-closed flags');
  assert.match(preflight, /production-candidate-plan-preflight\.js/);
  assert.ok(deploy.indexOf(preflight) < deploy.indexOf(prepare));

  const releaseOnly = [
    'Require current-commit production evidence before creating staged deployment',
    'Publish exact certified release evidence and enable signed tenant context',
    'Embed acceptance and behavioral evidence into serverless bundle',
    'Re-pull Vercel production env after identity publish',
    'Build Vercel output',
    'Verify Vercel output contains the current release identity',
    'Verify deploy-workspace acceptance evidence matches release identity',
    'Request fresh scoped OIDC identity for held-candidate runtime identity preflight',
    'Verify exact held-candidate runtime identity before publishing release flags',
    'Create staged production deployment without changing the live domain',
    'Request scoped GitHub Actions OIDC identity for Vercel Trusted Sources'
  ];
  for (const name of releaseOnly) {
    assert.match(step(name), /run_mode == 'AUTHORIZE_PRODUCTION_RELEASE'/, name + ' must be release-only');
  }
  assert.match(step('Verify staged production HTTP, database, security and release proofs'),
    /run_mode == 'AUTHORIZE_PRODUCTION_RELEASE'/);
  assert.match(step('Promote only the verified staged deployment'),
    /run_mode == 'AUTHORIZE_PRODUCTION_RELEASE'/);
  assert.match(step('Verify production domain resolves to the exact promoted commit'),
    /run_mode == 'AUTHORIZE_PRODUCTION_RELEASE'/);
  assert.match(step('Fail unless production promotion and public-domain verification completed'),
    /run_mode == 'AUTHORIZE_PRODUCTION_RELEASE'/);

  const restore = step('Restore Production environment baseline after any failed candidate or release gate');
  const verifyRestored = step('Verify restored Production environment against the pre-run snapshot');
  const manifest = step('Write candidate-only evidence manifest after environment restoration');
  const artifact = step('Upload candidate-only evidence after verified Production environment restoration');
  assert.match(restore, /always\(\)/);
  assert.match(verifyRestored, /production-candidate-environment\.js verify-restored/);
  assert.ok(deploy.indexOf(restore) < deploy.indexOf(verifyRestored));
  assert.ok(deploy.indexOf(verifyRestored) < deploy.indexOf(manifest));
  assert.match(manifest, /productionCertification: false/);
  assert.match(manifest, /productionPromotionPerformed: false/);
  assert.match(manifest, /routes\.manifestComplete !== true/);
  assert.doesNotMatch(manifest, /routeResultsValid/);
  assert.match(manifest, /apiRouteProbeCoverage:/);
  assert.match(manifest, /functionalRouteAcceptance: 'NOT_VERIFIED'/);
  assert.match(artifact, /API_ROUTE_ACCEPTANCE_RESULT\.json/);
  assert.match(artifact, /PRODUCTION_NATIVE_PITR_EVIDENCE\.json/);
  assert.match(artifact, /PRODUCTION_NATIVE_PITR_EVIDENCE\.json\.sha256/);
  assert.match(artifact, /actions\/upload-artifact@/);
  assert.ok(deploy.indexOf(artifact) < deploy.indexOf(step('Discard successful Production environment rollback snapshot')));
});


test('deploy job does not depend on mobile-audit and ignores cascade-skip', () => {
  const deployHeader = deploy.slice(0, deploy.indexOf('      - uses: actions/checkout'));
  assert.match(deployHeader, /!cancelled\(\)/);
  assert.match(deployHeader, /needs\.verify\.result == 'success'/);
  assert.match(deployHeader, /needs\.postgres-acceptance\.result == 'success'/);
  assert.match(deployHeader, /needs: \[verify, postgres-acceptance\]/);
  const needsLine = deployHeader.split('\n').find((line) => /^\s*needs:\s*\[/.test(line)) || '';
  assert.doesNotMatch(needsLine, /mobile-audit/);
});

test('verify job uses always and !cancelled so skipped mobile-audit cannot starve deploy', () => {
  const verifyStart = workflow.indexOf('\n  verify:\n');
  assert.notEqual(verifyStart, -1);
  const verifyEnd = workflow.indexOf('\n  required-postgres-acceptance:\n', verifyStart);
  const verify = workflow.slice(verifyStart, verifyEnd < 0 ? workflow.length : verifyEnd);
  assert.match(verify, /always\(\)/);
  assert.match(verify, /!cancelled\(\)/);
});
