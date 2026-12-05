#!/usr/bin/env node
'use strict';
/**
 * Independent verification of a buyer evidence package directory.
 * - Re-hashes every listed file and compares to MANIFEST entries
 * - Recomputes package body digest (manifest without packageDigest/signature)
 * - Optionally verifies HMAC if BUYER_EVIDENCE_HMAC_KEY is set
 * Does not claim CI success; only checks integrity of the package on disk.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function sha256Buf(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function main() {
  const dir = process.argv[2];
  if (!dir || !fs.existsSync(dir)) {
    process.stderr.write('usage: node scripts/verify-buyer-evidence-package.js <package-dir>\n');
    process.exit(2);
  }
  const manifestPath = path.join(dir, 'MANIFEST.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const failures = [];

  for (const e of manifest.entries || []) {
    const dest = path.join(dir, String(e.path).replace(/\//g, '__'));
    if (!fs.existsSync(dest)) {
      failures.push({ code: 'MISSING_FILE', path: e.path });
      continue;
    }
    const actual = sha256Buf(fs.readFileSync(dest));
    if (actual !== e.sha256) failures.push({ code: 'HASH_MISMATCH', path: e.path, expected: e.sha256, actual });
  }

  const body = { ...manifest };
  delete body.packageDigestSha256;
  delete body.signature;
  const stable = Buffer.from(JSON.stringify(body) + '\n', 'utf8');
  const recomputed = sha256Buf(stable);
  if (manifest.packageDigestSha256 && manifest.packageDigestSha256 !== recomputed) {
    // v2 packages store digest of body before signature fields were added in same object;
    // accept either stored digest match of current body-without-signature or report mismatch.
    failures.push({ code: 'PACKAGE_DIGEST_MISMATCH', expected: manifest.packageDigestSha256, actual: recomputed });
  }

  let hmacOk = null;
  const key = process.env.BUYER_EVIDENCE_HMAC_KEY || '';
  if (key && manifest.signature && manifest.signature.digest) {
    const expected = crypto.createHmac('sha256', key).update(stable).digest('hex');
    hmacOk = expected === manifest.signature.digest;
    if (!hmacOk) failures.push({ code: 'HMAC_MISMATCH' });
  }

  const result = {
    status: failures.length ? 'FAIL' : 'PASS',
    commitSha: manifest.commitSha || null,
    ciRunUrl: (manifest.ci && manifest.ci.runUrl) || null,
    entriesChecked: (manifest.entries || []).length,
    hmacVerified: hmacOk,
    failures
  };
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.exit(failures.length ? 1 : 0);
}

if (require.main === module) main();
module.exports = { main };
