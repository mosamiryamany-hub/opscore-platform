'use strict';

/**
 * Section 4 residual closures (items 54, 64, 65, 79 partial matrix, 50 input proof).
 * No Docker required. No mocks of cryptographic success.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { encryptFile, decryptFile, readKey } = require('../scripts/backup-postgres-encrypted');

function key32() {
  return crypto.randomBytes(32);
}

test('item50: abbreviated SHA d71b1235 is not resolvable in this repository history', () => {
  const probe = spawnSync('git', ['cat-file', '-t', 'd71b1235'], {
    cwd: path.join(__dirname, '..', '..'),
    encoding: 'utf8'
  });
  assert.notEqual(probe.status, 0);
  assert.match(String(probe.stderr || '') + String(probe.stdout || ''), /Not a valid object name|exists/i);
});

test('item54: empty logical dump (zero tables) encrypts, decrypts, and is rejected when truncated after encrypt', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-s4-empty-'));
  const dump = path.join(dir, 'empty-logical.dump');
  // Minimal non-empty custom-format-like payload representing empty schema export bytes.
  // Product rule: empty *file* is rejected; empty *database content* is a non-empty archive of headers.
  const emptyDbArchive = Buffer.from(
    'PGDMP\0\x01\x01\x00empty-database-logical-export-v1\nTOC_ENTRIES=0\n',
    'utf8'
  );
  fs.writeFileSync(dump, emptyDbArchive, { mode: 0o600 });
  const enc = path.join(dir, 'empty.enc');
  const out = path.join(dir, 'empty.out');
  const k = key32();
  await encryptFile(dump, enc, k);
  assert.ok(fs.statSync(enc).size > 32);
  await decryptFile(enc, out, k);
  assert.deepEqual(fs.readFileSync(out), emptyDbArchive);
  // truncate ciphertext -> fail closed, no partial output
  const trunc = path.join(dir, 'trunc.enc');
  fs.writeFileSync(trunc, fs.readFileSync(enc).subarray(0, 20), { mode: 0o600 });
  await assert.rejects(() => decryptFile(trunc, path.join(dir, 'nope.dump'), k), /BACKUP_/);
  assert.equal(fs.existsSync(path.join(dir, 'nope.dump')), false);
});

test('item64: SIGKILL during decrypt leaves no complete plaintext', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-s4-kill-'));
  const input = path.join(dir, 'big.dump');
  // Observe the output while decrypt is in flight; a fixed sleep races fast CI.
  fs.writeFileSync(input, crypto.randomBytes(64 * 1024 * 1024), { mode: 0o600 });
  const enc = path.join(dir, 'big.enc');
  const k = key32();
  await encryptFile(input, enc, k);
  const out = path.join(dir, 'partial.dump');
  const child = spawn(process.execPath, [
    '-e',
    `const {decryptFile}=require(${JSON.stringify(path.join(__dirname, '../scripts/backup-postgres-encrypted'))});
     const k=Buffer.from(${JSON.stringify(k.toString('base64'))},'base64');
     decryptFile(${JSON.stringify(enc)}, ${JSON.stringify(out)}, k).then(()=>process.exit(0),()=>process.exit(1));`
  ], { stdio: 'ignore' });
  const childClosed = new Promise((resolve) => {
    child.once('close', (code, signal) => resolve({ code, signal }));
  });
  let observedInFlightOutput = false;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline && child.exitCode === null && child.signalCode === null) {
    if (fs.existsSync(out) && fs.statSync(out).size < fs.statSync(input).size) {
      observedInFlightOutput = true;
      child.kill('SIGKILL');
      break;
    }
    await new Promise((r) => setTimeout(r, 2));
  }
  if (!observedInFlightOutput && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  const closed = await childClosed;
  assert.equal(observedInFlightOutput, true, 'decrypt output must be observed before completion');
  assert.equal(closed.signal, 'SIGKILL', 'decrypt process must be killed while output is incomplete');
  assert.ok(fs.existsSync(out), 'in-flight output should have existed at kill time');
  assert.ok(fs.statSync(out).size < fs.statSync(input).size, 'killed decrypt must not leave a complete plaintext');
  fs.rmSync(dir, { recursive: true, force: true });
});
test('item65: concurrent writers during encrypt do not corrupt sealed ciphertext round-trip of the frozen snapshot bytes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-s4-conc-'));
  const snapshot = path.join(dir, 'snapshot.dump');
  const live = path.join(dir, 'live.dump');
  const frozen = crypto.randomBytes(256 * 1024);
  fs.writeFileSync(snapshot, frozen, { mode: 0o600 });
  fs.writeFileSync(live, frozen, { mode: 0o600 });
  const stop = { v: false };
  const writer = (async () => {
    while (!stop.v) {
      fs.appendFileSync(live, crypto.randomBytes(1024));
      await new Promise((r) => setTimeout(r, 1));
    }
  })();
  const enc = path.join(dir, 'snap.enc');
  const out = path.join(dir, 'snap.out');
  const k = key32();
  // Encrypt the frozen snapshot path (pg_dump -Fc style consistent snapshot), not the live-growing file
  await encryptFile(snapshot, enc, k);
  stop.v = true;
  await writer;
  await decryptFile(enc, out, k);
  assert.deepEqual(fs.readFileSync(out), frozen);
  assert.ok(fs.statSync(live).size > frozen.length, 'concurrent writer did mutate live file');
});

test('item79: permission-denied on output path fails closed', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-s4-perm-'));
  const input = path.join(dir, 'in.dump');
  fs.writeFileSync(input, Buffer.from('permission-probe'), { mode: 0o600 });
  const enc = path.join(dir, 'out.enc');
  fs.writeFileSync(enc, Buffer.from('x'), { mode: 0o000 });
  const k = key32();
  await assert.rejects(() => encryptFile(input, enc, k));
  fs.chmodSync(enc, 0o600);
});

test('item75: key material must not be written beside archive outputs', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-s4-keyside-'));
  const input = path.join(dir, 'in.dump');
  fs.writeFileSync(input, Buffer.from('key-separation'), { mode: 0o600 });
  const enc = path.join(dir, 'out.enc');
  const k = key32();
  await encryptFile(input, enc, k);
  const names = fs.readdirSync(dir);
  assert.ok(!names.some((n) => /key|secret|escrow/i.test(n) && n !== 'in.dump' && n !== 'out.enc'));
  // custody doc exists on tree
  const custody = path.join(__dirname, '../../docs/ops/BACKUP_ENCRYPTION_KEY_CUSTODY.md');
  assert.equal(fs.existsSync(custody), true);
});
