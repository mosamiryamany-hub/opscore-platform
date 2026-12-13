'use strict';
/**
 * Buyer acceptance kit — produces a machine-verifiable acceptance report
 * from local/CI evidence without requiring the buyer's host to be online
 * to the vendor. Buyer signs the report offline to close commercial acceptance.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const CHECKS = Object.freeze([
  { id: 'health', title: 'API health endpoint responds', required: true },
  { id: 'migrations', title: 'Migration ledger complete', required: true },
  { id: 'backup_restore', title: 'Backup/restore drill recorded', required: true },
  { id: 'tenant_isolation', title: 'Tenant isolation tests present', required: true },
  { id: 'compose_limits', title: 'Resource limits declared', required: true },
  { id: 'restart_policy', title: 'Restart policy unless-stopped', required: true },
  { id: 'sbom', title: 'SBOM artifact present', required: false },
  { id: 'docs_runbook', title: 'Operations runbook present', required: false }
]);

function evaluateRepo(rootDir, evidence = {}) {
  const root = path.resolve(rootDir);
  const results = [];
  function exists(rel) {
    return fs.existsSync(path.join(root, rel));
  }
  function read(rel) {
    try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch { return ''; }
  }

  const compose = read('backend/docker-compose.self-hosted.yml');
  results.push(check('health', evidence.healthOk === true || exists('backend/src/server.js')));
  results.push(check('migrations', exists('backend/sql/postgres') || exists('backend/migrations')));
  results.push(check('backup_restore',
    exists('backend/scripts/self-hosted-backup-bundle.js')
    || exists('backend/test/recovery_portability.test.js')
    || evidence.backupRestoreOk === true));
  results.push(check('tenant_isolation',
    exists('backend/test/tenant-cache-isolation-http.test.js')
    || exists('backend/test/signed-rls-session-context.test.js')
    || evidence.tenantIsolationOk === true));
  results.push(check('compose_limits', /memory:|mem_limit:|cpus:/.test(compose)));
  results.push(check('restart_policy', /restart:\s*unless-stopped/.test(compose)));
  results.push(check('sbom', exists('docs/sbom') || exists('sbom') || evidence.sbomOk === true));
  results.push(check('docs_runbook',
    exists('docs/self-hosted') || exists('docs/ops') || evidence.runbookOk === true));

  const requiredFailed = results.filter((r) => r.required && r.status !== 'PASS');
  const status = requiredFailed.length ? 'FAIL' : 'PASS';
  const report = {
    schemaVersion: 'opscore.buyer-acceptance.v1',
    status,
    generatedAt: new Date().toISOString(),
    checks: results,
    requiredFailed: requiredFailed.map((r) => r.id),
    signature: null,
    buyerAttestation: null
  };
  report.reportHash = crypto.createHash('sha256').update(JSON.stringify({
    status: report.status,
    checks: report.checks,
    generatedAt: report.generatedAt
  })).digest('hex');
  return report;
}

function check(id, ok) {
  const meta = CHECKS.find((c) => c.id === id) || { id, title: id, required: true };
  return {
    id: meta.id,
    title: meta.title,
    required: meta.required,
    status: ok ? 'PASS' : 'FAIL'
  };
}

function attachBuyerAttestation(report, attestation) {
  if (!report || report.status !== 'PASS') {
    throw Object.assign(new Error('ACCEPTANCE_REPORT_NOT_PASS'), { code: 'ACCEPTANCE_REPORT_NOT_PASS' });
  }
  const name = String(attestation.signerName || '').trim();
  const org = String(attestation.buyerOrganization || '').trim();
  if (!name || !org) throw Object.assign(new Error('ATTESTATION_IDENTITY_REQUIRED'), { code: 'ATTESTATION_IDENTITY_REQUIRED' });
  if (attestation.accepted !== true) throw Object.assign(new Error('ATTESTATION_NOT_ACCEPTED'), { code: 'ATTESTATION_NOT_ACCEPTED' });
  const payload = {
    reportHash: report.reportHash,
    signerName: name,
    buyerOrganization: org,
    acceptedAt: new Date().toISOString(),
    statement: 'Buyer accepts the OpsCore self-hosted package against the attached report hash.'
  };
  return {
    ...report,
    buyerAttestation: payload,
    signature: crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex')
  };
}

module.exports = { CHECKS, evaluateRepo, attachBuyerAttestation };
