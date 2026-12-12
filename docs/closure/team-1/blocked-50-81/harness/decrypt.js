#!/usr/bin/env node
// Decrypts one OPSCORE-BACKUP-AESGCM-V1 archive using the repository's own
// implementation (backend/scripts/backup-postgres-encrypted.js decryptFile),
// so the verifier cannot drift from the writer.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const repo = path.resolve(__dirname, '../../../../..');
const { decryptFile, readKey } = require(path.join(repo, 'backend/scripts/backup-postgres-encrypted.js'));
(async () => {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) { process.stderr.write('usage: decrypt.js <in> <out>\n'); process.exit(2); }
  const key = readKey(process.env.OPSC_BACKUP_ENCRYPTION_KEY);
  const started = Date.now();
  await decryptFile(input, output, key);
  const stat = fs.statSync(output);
  process.stdout.write(JSON.stringify({
    status: 'PASS', output, bytes: stat.size, mode: (stat.mode & 0o777).toString(8),
    durationMs: Date.now() - started
  }) + '\n');
})().catch(error => {
  process.stdout.write(JSON.stringify({ status: 'FAIL', code: error.code || null, message: error.message }) + '\n');
  process.exitCode = 1;
});
