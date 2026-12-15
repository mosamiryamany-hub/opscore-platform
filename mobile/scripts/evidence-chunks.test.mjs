'use strict';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describeEvidenceBase64, splitEvidenceBase64 } from '../src/evidence-chunks.mjs';

function toBase64(buffer) {
  return Buffer.from(buffer).toString('base64');
}

function fromBase64(value) {
  return Buffer.from(value, 'base64');
}

const syncSource = fs.readFileSync(path.resolve(import.meta.dirname, '../src/sync.js'), 'utf8');

test('evidence descriptor hashes decoded file bytes, not the base64 text', async () => {
  const source = randomBytes(1024 * 1024 + 37);
  const described = await describeEvidenceBase64(toBase64(source));
  assert.equal(described.totalBytes, source.length);
  assert.equal(described.sha256, createHash('sha256').update(source).digest('hex'));
});

test('evidence descriptor accepts the Expo native SHA-256 adapter used by mobile sync', async () => {
  const source = randomBytes(4097);
  const described = await describeEvidenceBase64(toBase64(source), async bytes => (
    new Uint8Array(createHash('sha256').update(Buffer.from(bytes)).digest())
  ));
  assert.equal(described.totalBytes, source.length);
  assert.equal(described.sha256, createHash('sha256').update(source).digest('hex'));
});

test('native mobile upload supplies Expo Crypto SHA-256 instead of relying on a WebCrypto global', () => {
  assert.ok(syncSource.includes("import * as Crypto from 'expo-crypto';"));
  assert.ok(syncSource.includes('describeEvidenceBase64(row.content_base64, async bytes =>'));
  assert.ok(syncSource.includes('Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes)'));
});

test('evidence chunks obey the server-provided byte size and reassemble byte-for-byte', () => {
  const source = randomBytes(1024 * 1024 + 37);
  const chunks = splitEvidenceBase64(toBase64(source), 512 * 1024);
  assert.equal(chunks.length, 3);
  assert.deepEqual(chunks.map(chunk => fromBase64(chunk).length), [512 * 1024, 512 * 1024, 37]);
  assert.deepEqual(Buffer.concat(chunks.map(fromBase64)), source);
});

test('evidence chunks support a single partial chunk and one-byte final chunk', () => {
  const source = Buffer.from([0, 1, 2, 3, 254]);
  assert.deepEqual(splitEvidenceBase64(toBase64(source), 8).map(fromBase64), [source]);
  assert.deepEqual(splitEvidenceBase64(toBase64(source), 4).map(fromBase64), [
    Buffer.from([0, 1, 2, 3]),
    Buffer.from([254])
  ]);
});

test('invalid base64 and invalid server chunk sizes fail closed', () => {
  assert.throws(() => splitEvidenceBase64('not-base64!', 512), /EVIDENCE_BASE64_INVALID/);
  assert.throws(() => splitEvidenceBase64('', 512), /EVIDENCE_BASE64_INVALID/);
  assert.throws(() => splitEvidenceBase64('AQID', 0), /EVIDENCE_CHUNK_SIZE_INVALID/);
  assert.throws(() => splitEvidenceBase64('AQID', 1.5), /EVIDENCE_CHUNK_SIZE_INVALID/);
  assert.throws(() => splitEvidenceBase64('AQID', 2 * 1024 * 1024), /EVIDENCE_CHUNK_SIZE_INVALID/);
});
