'use strict';
/**
 * Builds a review dossier for independent (or owner-delegated) security/commercial
 * review. Does not claim the review occurred until an external signature is attached.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function buildDossier(rootDir, meta = {}) {
  const root = path.resolve(rootDir);
  const sections = [];
  function add(id, title, ok, detail) {
    sections.push({ id, title, status: ok ? 'PRESENT' : 'MISSING', detail: detail || null });
  }
  add('codeql', 'CodeQL / static analysis workflows', fs.existsSync(path.join(root, '.github/workflows')), 'CI security workflows directory');
  add('ledger', 'Unified closure ledger 242', fs.existsSync(path.join(root, 'docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json')));
  add('sbom_docs', 'SBOM / license inventory docs', fs.existsSync(path.join(root, 'docs/sbom')) || fs.existsSync(path.join(root, 'docs/commercial')));
  add('tenant_tests', 'Tenant isolation tests', fs.existsSync(path.join(root, 'backend/test/signed-rls-session-context.test.js')));
  add('backup_tests', 'Backup/restore tests', fs.existsSync(path.join(root, 'backend/test/recovery_portability.test.js')));
  add('mcp_governance', 'MCP governed tools', fs.existsSync(path.join(root, 'backend/src/mcp-server.js')));
  add('zero_trust', 'Zero-trust continuous module', fs.existsSync(path.join(root, 'backend/src/zero-trust-continuous.js')));
  const present = sections.filter((s) => s.status === 'PRESENT').length;
  const dossier = {
    schemaVersion: 'opscore.independent-review-dossier.v1',
    generatedAt: new Date().toISOString(),
    mainHint: meta.mainSha || null,
    sections,
    coverage: present / sections.length,
    reviewStatus: 'AWAITING_INDEPENDENT_SIGNATURE',
    independentSignature: null
  };
  dossier.dossierHash = crypto.createHash('sha256').update(JSON.stringify({
    sections: dossier.sections,
    generatedAt: dossier.generatedAt
  })).digest('hex');
  return dossier;
}

function attachIndependentSignature(dossier, sig) {
  if (!dossier || !dossier.dossierHash) throw new Error('DOSSIER_INVALID');
  const reviewer = String(sig.reviewerName || '').trim();
  const org = String(sig.reviewerOrganization || '').trim();
  if (!reviewer || !org) throw Object.assign(new Error('REVIEWER_IDENTITY_REQUIRED'), { code: 'REVIEWER_IDENTITY_REQUIRED' });
  if (sig.approved !== true) throw Object.assign(new Error('REVIEW_NOT_APPROVED'), { code: 'REVIEW_NOT_APPROVED' });
  const independentSignature = {
    reviewerName: reviewer,
    reviewerOrganization: org,
    approvedAt: new Date().toISOString(),
    dossierHash: dossier.dossierHash,
    notes: String(sig.notes || '').slice(0, 500)
  };
  return {
    ...dossier,
    reviewStatus: 'SIGNED',
    independentSignature,
    signatureHash: crypto.createHash('sha256').update(JSON.stringify(independentSignature)).digest('hex')
  };
}

module.exports = { buildDossier, attachIndependentSignature };
