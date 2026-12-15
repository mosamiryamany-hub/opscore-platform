import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { evidenceAad, assertEvidenceAad } from '../src/evidence-aad.mjs';

test('evidence AAD binds ciphertext to server/user scope, work order and evidence ID', () => {
  const scope = 'https://ops.example.test|org-a|user-a';
  const aad = evidenceAad(scope, 'wo-1', 'ev-1');
  assert.equal(aad, 'https://ops.example.test|org-a|user-a|wo-1|ev-1');
  assert.equal(assertEvidenceAad({ aad }, scope, 'wo-1', 'ev-1'), aad);
});

test('evidence AAD rejects cross-scope, cross-work-order and cross-record replay', () => {
  const record = { aad: evidenceAad('server-a|org-a|user-a', 'wo-1', 'ev-1') };
  assert.throws(() => assertEvidenceAad(record, 'server-b|org-a|user-a', 'wo-1', 'ev-1'), /LOCAL_EVIDENCE_SCOPE_MISMATCH/);
  assert.throws(() => assertEvidenceAad(record, 'server-a|org-b|user-a', 'wo-1', 'ev-1'), /LOCAL_EVIDENCE_SCOPE_MISMATCH/);
  assert.throws(() => assertEvidenceAad(record, 'server-a|org-a|user-a', 'wo-2', 'ev-1'), /LOCAL_EVIDENCE_SCOPE_MISMATCH/);
  assert.throws(() => assertEvidenceAad(record, 'server-a|org-a|user-a', 'wo-1', 'ev-2'), /LOCAL_EVIDENCE_SCOPE_MISMATCH/);
});

test('evidence AAD refuses incomplete record identity', () => {
  assert.throws(() => evidenceAad('scope', '', 'ev-1'), /LOCAL_EVIDENCE_IDENTITY_INVALID/);
  assert.throws(() => evidenceAad('scope', 'wo-1', ''), /LOCAL_EVIDENCE_IDENTITY_INVALID/);
});

test('evidence queue validates row identity before every ciphertext decrypt', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const db = fs.readFileSync(path.join(root, 'src/db.js'), 'utf8');
  const crypto = fs.readFileSync(path.join(root, 'src/local-crypto.js'), 'utf8');
  assert.match(crypto, /record\?\.aad !== expectedAad/);
  assert.match(db, /assertEvidenceAad\(candidate, scope, workOrderId, candidate\.id\)/);
  assert.match(db, /assertEvidenceAad\(row, scope, row\.work_order_id, row\.id\)/);
});
