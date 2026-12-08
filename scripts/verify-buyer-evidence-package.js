#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function fail(code, details = {}) { const e = new Error(code); e.code = code; e.details = details; throw e; }
function safeRelativePath(value) {
  if (typeof value !== 'string' || !value || value.includes('\0') || value.includes('\\') || value.startsWith('/') || /^[a-zA-Z]:/.test(value)) return false;
  return value.split('/').every(p => p && p !== '.' && p !== '..') && path.posix.normalize(value) === value;
}
function walkFiles(root, rel = '') {
  const out = [];
  for (const item of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const child = rel ? rel + '/' + item.name : item.name, abs = path.join(root, child);
    if (item.isSymbolicLink()) fail('SYMLINK_NOT_ALLOWED', { path: child });
    if (item.isDirectory()) out.push(...walkFiles(root, child));
    else if (item.isFile()) out.push(child);
    else fail('UNSUPPORTED_FILESYSTEM_ENTRY', { path: child });
  }
  return out;
}
function verify(dir, key, keyId) {
  if (!dir) fail('PACKAGE_DIRECTORY_REQUIRED');
  let rootStat;
  try { rootStat = fs.lstatSync(dir); } catch { fail('PACKAGE_DIRECTORY_REQUIRED'); }
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) fail('PACKAGE_DIRECTORY_REQUIRED');
  if (!key) fail('TRUSTED_HMAC_KEY_REQUIRED');
  if (!keyId) fail('TRUSTED_KEY_ID_REQUIRED');
  const mp = path.join(dir, 'MANIFEST.json');
  let manifestStat;
  try { manifestStat = fs.lstatSync(mp); } catch { fail('MANIFEST_REQUIRED'); }
  if (!manifestStat.isFile() || manifestStat.isSymbolicLink()) fail('MANIFEST_REQUIRED');
  let m; try { m = JSON.parse(fs.readFileSync(mp, 'utf8')); } catch { fail('MANIFEST_INVALID_JSON'); }
  if (!m || typeof m !== 'object' || Array.isArray(m)) fail('MANIFEST_INVALID_SHAPE');
  if (m.schemaVersion !== 'opscore.buyer-evidence-package.v3') fail('MANIFEST_SCHEMA_UNSUPPORTED');
  if (!/^[a-f0-9]{40}$/.test(m.commitSha || '')) fail('MANIFEST_COMMIT_SHA_INVALID');
  if (!m.generatedAt || !Number.isFinite(Date.parse(m.generatedAt))) fail('MANIFEST_GENERATED_AT_INVALID');
  if (!m.ci || !/^\d+$/.test(String(m.ci.runId || '')) || !/^\d+$/.test(String(m.ci.runAttempt || '')) || m.ci.shaFromCi !== m.commitSha || !m.ci.runUrl) fail('MANIFEST_CI_PROVENANCE_INVALID');
  if (!Array.isArray(m.entries) || !m.entries.length) fail('MANIFEST_ENTRIES_REQUIRED');
  const paths = new Set(), destinations = new Set();
  for (const e of m.entries) {
    if (!e || typeof e !== 'object' || !safeRelativePath(e.path) || !/^[a-f0-9]{64}$/.test(e.sha256 || '') || !Number.isSafeInteger(e.bytes) || e.bytes < 0) fail('MANIFEST_ENTRY_INVALID', { path: e && e.path });
    if (e.path === 'MANIFEST.json' || paths.has(e.path)) fail('MANIFEST_DUPLICATE_OR_RESERVED_PATH', { path: e.path });
    paths.add(e.path);
    const dest = e.path.replace(/\//g, '__');
    if (destinations.has(dest)) fail('MANIFEST_DESTINATION_COLLISION', { path: e.path });
    destinations.add(dest);
  }
  const signedBody = { ...m };
  delete signedBody.packageDigestSha256;
  const signature = { ...(signedBody.signature || {}) };
  signedBody.signature = signature;
  if (signature.alg !== 'HMAC-SHA256' || typeof signature.keyId !== 'string' || !signature.keyId || !/^[a-f0-9]{64}$/.test(signature.digest || '')) fail('TRUSTED_SIGNATURE_REQUIRED');
  if (signature.keyId !== keyId) fail('SIGNING_KEY_ID_MISMATCH');
  const suppliedDigest = signature.digest;
  delete signature.digest;
  const stable = Buffer.from(JSON.stringify(signedBody) + '\n', 'utf8'), digest = sha256(stable);
  if (!/^[a-f0-9]{64}$/.test(m.packageDigestSha256 || '') || digest !== m.packageDigestSha256) fail('PACKAGE_DIGEST_MISMATCH');
  const expected = crypto.createHmac('sha256', key).update(stable).digest(), supplied = Buffer.from(suppliedDigest, 'hex');
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(expected, supplied)) fail('SIGNATURE_INVALID');
  const actual = walkFiles(dir).sort(), wanted = ['MANIFEST.json', ...Array.from(destinations)].sort();
  if (JSON.stringify(actual) !== JSON.stringify(wanted)) fail('PACKAGE_FILE_SET_MISMATCH', { expected: wanted, actual });
  for (const e of m.entries) {
    const data = fs.readFileSync(path.join(dir, e.path.replace(/\//g, '__')));
    if (data.length !== e.bytes || sha256(data) !== e.sha256) fail('FILE_INTEGRITY_MISMATCH', { path: e.path });
  }
  return { status: 'PASS', commitSha: m.commitSha, runId: m.ci.runId, runAttempt: m.ci.runAttempt, entriesChecked: m.entries.length, signatureVerified: true, hmacVerified: true, keyId: m.signature.keyId, failures: [] };
}
function main() {
  try { process.stdout.write(JSON.stringify(verify(process.argv[2], process.env.BUYER_EVIDENCE_HMAC_KEY || '', process.env.BUYER_EVIDENCE_HMAC_KEY_ID || ''), null, 2) + '\n'); }
  catch (e) { process.stdout.write(JSON.stringify({ status: 'FAIL', failures: [{ code: e.code || 'VERIFY_ERROR', details: e.details || {} }] }, null, 2) + '\n'); process.exitCode = 1; }
}
if (require.main === module) main();
module.exports = { verify };
