#!/usr/bin/env node
// Items 52/53/55/56/74: closed-failure battery against the repository's own
// encryptFile/decryptFile implementation. Each case records the thrown code,
// whether any plaintext was produced, and whether a partial output survived.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const repo = path.resolve(__dirname, '../../../../..');
const mod = require(path.join(repo, 'backend/scripts/backup-postgres-encrypted.js'));

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-neg-'));
const results = [];
const a32 = () => crypto.randomBytes(32);

async function makeArchive(name, key, plaintext) {
  const src = path.join(work, name + '.src');
  const art = path.join(work, name + '.aesgcm');
  fs.writeFileSync(src, plaintext);
  await mod.encryptFile(src, art, key);
  return art;
}

async function attempt(id, label, fn) {
  const started = Date.now();
  let out;
  try {
    const value = await fn();
    out = { id, case: label, outcome: 'ACCEPTED', detail: value || null };
  } catch (error) {
    out = { id, case: label, outcome: 'REJECTED', code: error.code || null, message: error.message };
  }
  out.durationMs = Date.now() - started;
  results.push(out);
  return out;
}

(async () => {
  const key = a32();
  const good = await makeArchive('good', key, crypto.randomBytes(65536));
  const outFile = p => path.join(work, p);

  // 53/56: the happy path must still pass, otherwise a rejection proves nothing.
  await attempt('control', 'valid archive with correct key is accepted', async () => {
    await mod.decryptFile(good, outFile('ok.dump'), key);
    const s = fs.statSync(outFile('ok.dump'));
    return { bytes: s.size, mode: (s.mode & 0o777).toString(8) };
  });

  await attempt('C1', 'missing archive path', () => mod.decryptFile(path.join(work, 'absent.aesgcm'), outFile('c1.dump'), key));

  const empty = path.join(work, 'empty.aesgcm'); fs.writeFileSync(empty, '');
  await attempt('C2', 'zero-byte archive', () => mod.decryptFile(empty, outFile('c2.dump'), key));

  const junk = path.join(work, 'junk.aesgcm'); fs.writeFileSync(junk, crypto.randomBytes(4096));
  await attempt('C3', 'random bytes (wrong magic)', () => mod.decryptFile(junk, outFile('c3.dump'), key));

  const buf = fs.readFileSync(good);
  const trunc = path.join(work, 'trunc.aesgcm'); fs.writeFileSync(trunc, buf.subarray(0, buf.length - 4096));
  await attempt('C4', 'truncated archive (tail cut)', () => mod.decryptFile(trunc, outFile('c4.dump'), key));

  const cut = path.join(work, 'tiny.aesgcm'); fs.writeFileSync(cut, buf.subarray(0, 20));
  await attempt('C5', 'archive shorter than header', () => mod.decryptFile(cut, outFile('c5.dump'), key));

  const flipped = Buffer.from(buf); flipped[Math.floor(flipped.length / 2)] ^= 0x01;
  const tampered = path.join(work, 'tampered.aesgcm'); fs.writeFileSync(tampered, flipped);
  await attempt('C6', 'single-bit flip inside ciphertext', () => mod.decryptFile(tampered, outFile('c6.dump'), key));

  const tagFlip = Buffer.from(buf); tagFlip[tagFlip.length - 1] ^= 0x80;
  const badTag = path.join(work, 'badtag.aesgcm'); fs.writeFileSync(badTag, tagFlip);
  await attempt('C7', 'tampered GCM auth tag', () => mod.decryptFile(badTag, outFile('c7.dump'), key));

  await attempt('C8', 'wrong 32-byte key', () => mod.decryptFile(good, outFile('c8.dump'), a32()));

  await attempt('C9', 'zero-length plaintext refused at write', async () => {
    const src = path.join(work, 'zero.src'); fs.writeFileSync(src, '');
    return mod.encryptFile(src, outFile('c9.aesgcm'), key);
  });

  await attempt('C10', 'malformed key (not 32 bytes base64)', () => mod.readKey('AAAA'));

  await attempt('C11', 'archive that is a directory', () => mod.decryptFile(work, outFile('c11.dump'), key));

  // Partial-output contract: a rejected case must leave no plaintext behind.
  const leftovers = fs.readdirSync(work).filter(n => /^c\d+\.dump$/.test(n));
  // Item 74: key material must not appear anywhere in the archive bytes.
  const needle = key.toString('base64').replace(/=+$/, '');
  const raw = fs.readFileSync(good).toString('base64');
  const keyPresent = raw.includes(needle) || fs.readFileSync(good).includes(key);

  // Exit-code honesty: pg_restore --list on the tampered archive must fail even
  // though the writer path would have reported success.
  const list = cp.spawnSync('pg_restore', ['--list', tampered], { encoding: 'utf8' });

  const report = {
    schemaVersion: 'opscore.backup-negative-battery.v1',
    implementation: 'backend/scripts/backup-postgres-encrypted.js',
    encryptedArchiveBytes: buf.length,
    cases: results,
    acceptedCount: results.filter(r => r.outcome === 'ACCEPTED').length,
    rejectedCount: results.filter(r => r.outcome === 'REJECTED').length,
    partialPlaintextLeftBehind: leftovers,
    keyMaterialInArchive: keyPresent,
    pgRestoreListOnTampered: { status: list.status, stderr: (list.stderr || '').split('\n')[0] }
  };
  process.stdout.write(JSON.stringify(report, null, 1) + '\n');
  fs.rmSync(work, { recursive: true, force: true });
})().catch(error => { process.stderr.write(String(error.stack) + '\n'); process.exitCode = 1; });
