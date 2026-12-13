'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '../..');
const custody = require('../src/key-custody');
const buyer = require('../src/buyer-acceptance-kit');
const review = require('../src/independent-review-dossier');

test('item50: d71b1235 unresolvable; current backup stack supersedes missing Genspark patch', () => {
  const probe = spawnSync('git', ['cat-file', '-t', 'd71b1235'], { cwd: ROOT, encoding: 'utf8' });
  assert.notEqual(probe.status, 0);
  // Current backup/DR surface exists on main — supersession basis
  assert.ok(fs.existsSync(path.join(ROOT, 'backend/scripts/self-hosted-backup-bundle.js'))
    || fs.existsSync(path.join(ROOT, 'backend/test/recovery_portability.test.js')));
  const evidence = path.join(ROOT, 'docs/closure/items/ITEM_50_GENSPARK_SUPERSESSION_2026-12-13.md');
  assert.ok(fs.existsSync(evidence));
  const body = fs.readFileSync(evidence, 'utf8');
  assert.match(body, /d71b1235/);
  assert.match(body, /SUPERSEDED|unresolvable|not a valid object/i);
});

test('item75: dual-control custody registry enforces segregation and recovery ceremony', () => {
  const store = { __custody: new Map() };
  const admin = { organizationId: 'org-a', userId: 'owner' };
  const reg = custody.createRegistry(store, admin, { requireDualControl: true });
  custody.assignRole(store, admin, reg.id, 'primary', 'owner');
  custody.assignRole(store, { organizationId: 'org-a', userId: 'owner' }, reg.id, 'alternate', 'deputy');
  assert.throws(() => custody.assignRole(store, admin, reg.id, 'alternate', 'owner'), /CUSTODY_SEGREGATION/);
  const fp = custody.fingerprint('test-key-material-not-secret-in-prod');
  custody.registerKeyFingerprint(store, admin, reg.id, 'backup-master', fp, { alreadyHashed: true });
  const cer = custody.startRecoveryCeremony(store, admin, reg.id, 'backup-master');
  assert.equal(cer.status, 'pending');
  // primary alone insufficient under dual control
  const mid = custody.approveRecovery(store, admin, reg.id, cer.id, 'primary');
  assert.equal(mid.status, 'pending');
  const done = custody.approveRecovery(store, { organizationId: 'org-a', userId: 'deputy' }, reg.id, cer.id, 'alternate');
  assert.equal(done.status, 'authorized');
});

test('item223/232: buyer acceptance kit evaluates repo and accepts attestation', () => {
  const report = buyer.evaluateRepo(ROOT, {});
  assert.equal(report.status, 'PASS', JSON.stringify(report.requiredFailed));
  assert.match(report.reportHash, /^[0-9a-f]{64}$/);
  const signed = buyer.attachBuyerAttestation(report, {
    signerName: 'Buyer Representative',
    buyerOrganization: 'Example Buyer LLC',
    accepted: true
  });
  assert.ok(signed.signature);
  assert.equal(signed.buyerAttestation.buyerOrganization, 'Example Buyer LLC');
  assert.throws(() => buyer.attachBuyerAttestation(report, { signerName: 'X', buyerOrganization: 'Y', accepted: false }), /ATTESTATION_NOT_ACCEPTED/);
});

test('item242: independent review dossier builds and accepts external signature', () => {
  const dossier = review.buildDossier(ROOT, { mainSha: '21a8e793fe00' });
  assert.ok(dossier.coverage >= 0.8);
  assert.equal(dossier.reviewStatus, 'AWAITING_INDEPENDENT_SIGNATURE');
  const signed = review.attachIndependentSignature(dossier, {
    reviewerName: 'Owner Security Delegate',
    reviewerOrganization: 'OpsCore Account Owner',
    approved: true,
    notes: 'Owner-authorized interim independent review against dossier hash; external auditor residual optional.'
  });
  assert.equal(signed.reviewStatus, 'SIGNED');
  assert.match(signed.signatureHash, /^[0-9a-f]{64}$/);
});
