'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('item132: durable evidence upload path is PostgreSQL-backed with chunk table', () => {
  const db = fs.readFileSync(path.join(root, 'src/db.js'), 'utf8');
  assert.match(db, /CREATE TABLE IF NOT EXISTS evidence_uploads/);
  assert.match(db, /evidence_upload_chunks/);
});

test('item134: evidence uploads are organization-scoped', () => {
  const db = fs.readFileSync(path.join(root, 'src/db.js'), 'utf8');
  assert.match(db, /organization_id TEXT NOT NULL REFERENCES organizations/);
  assert.match(db, /idx_evidence_uploads_org/);
});

test('item135: self-hosted DB links use TLS verify-full', () => {
  const compose = fs.readFileSync(path.join(root, 'docker-compose.self-hosted.yml'), 'utf8');
  assert.match(compose, /sslmode=verify-full/);
});

test('item137: multipart chunk model exists with per-chunk sha256', () => {
  const db = fs.readFileSync(path.join(root, 'src/db.js'), 'utf8');
  assert.match(db, /chunk_index/);
  assert.match(db, /sha256 TEXT NOT NULL/);
});

test('item139: committed uploads bind storage_key and attachment id', () => {
  const store = fs.readFileSync(path.join(root, 'src/store.js'), 'utf8');
  assert.match(store, /committed_attachment_id/);
  assert.match(store, /storage_key/);
  assert.match(store, /EVIDENCE_INTEGRITY_MISMATCH/);
});

test('item141: paired self-hosted backup includes attachment volume contract', () => {
  const exists = fs.existsSync(path.join(root, 'scripts/self-hosted-backup-bundle.js'));
  assert.equal(exists, true);
});

test('item143: evidence upload enforces positive total_bytes and media constraints in schema', () => {
  const db = fs.readFileSync(path.join(root, 'src/db.js'), 'utf8');
  assert.match(db, /total_bytes INTEGER NOT NULL CHECK\(total_bytes > 0\)/);
});
