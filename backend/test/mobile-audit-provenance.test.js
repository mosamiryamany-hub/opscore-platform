'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { resolveAuditCommit } = require('../../mobile/scripts/audit-gate');

const root = path.resolve(__dirname, '../..');
const workflow = fs.readFileSync(path.join(root, '.github/workflows/opscore-release-inventory-preview.yml'), 'utf8');
const auditGate = fs.readFileSync(path.join(root, 'mobile/scripts/audit-gate.js'), 'utf8');

test('mobile audit provenance uses the checked-out source commit and rejects merge-SHA mismatch', () => {
  const head = 'a'.repeat(40);
  const merge = 'b'.repeat(40);
  assert.equal(resolveAuditCommit({ requestedCommit: head, checkoutCommit: head }), head);
  assert.equal(resolveAuditCommit({ requestedCommit: '', checkoutCommit: head }), head);
  assert.throws(
    () => resolveAuditCommit({ requestedCommit: head, checkoutCommit: merge }),
    /MOBILE_AUDIT_COMMIT_CHECKOUT_MISMATCH/
  );
});

test('release preview passes the exact PR head to the mobile audit gate', () => {
  const marker = '- name: Regenerate full and production mobile dependency audits';
  const start = workflow.indexOf(marker);
  assert.notEqual(start, -1, 'mobile audit workflow step must exist');
  const next = workflow.indexOf('      - name: Regenerate root runtime dependency audit', start + marker.length);
  const section = workflow.slice(start, next === -1 ? workflow.length : next);
  assert.ok(section.includes('CI_COMMIT_SHA: ${{ github.event.pull_request.head.sha }}'));
});

test('mobile audit gate never records GitHub pull-request merge SHA as source commit', () => {
  assert.ok(auditGate.includes('process.env.CI_COMMIT_SHA'));
  assert.ok(!auditGate.includes('process.env.GITHUB_SHA'));
});
