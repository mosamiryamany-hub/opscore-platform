'use strict';

const { recordBackupSuccess, recordBackupFailure } = require('./ops-state');

process.umask(0o077);
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { Transform } = require('node:stream');
const { spawn } = require('node:child_process');
const { pipeline } = require('node:stream/promises');

const MAGIC = Buffer.from('OPSCORE-BACKUP-AESGCM-V1\n', 'utf8');
const KEY_ENV = 'OPSC_BACKUP_ENCRYPTION_KEY';

function parseDatabaseUrl(raw) {
  let url;
  try { url = new URL(String(raw || '')); } catch { throw new Error('BACKUP_DATABASE_URL_INVALID'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname ||
      !url.pathname || url.username === '' || !url.password ||
      url.searchParams.has('sslkey') || url.searchParams.has('sslcert')) {
    throw new Error('BACKUP_DATABASE_URL_INVALID');
  }
  return url;
}
function readKey(value) {
  let key;
  try { key = Buffer.from(String(value || ''), 'base64'); } catch { throw new Error('BACKUP_KEY_INVALID'); }
  if (key.length !== 32 || key.toString('base64').replace(/=+$/, '') !== String(value || '').replace(/=+$/, '')) {
    throw new Error('BACKUP_KEY_MUST_BE_BASE64_32_BYTES');
  }
  return key;
}
function resolveBackupTls(url, env = process.env, caFileOverride = '') {
  const nodeEnv = String(env.NODE_ENV || '').trim().toLowerCase();
  const sslMode = String(
    env.PGSSLMODE || url.searchParams.get('sslmode') || (nodeEnv === 'production' ? 'verify-full' : 'require')
  ).trim().toLowerCase();
  if (!['require', 'verify-full'].includes(sslMode)
      || (nodeEnv === 'production' && sslMode !== 'verify-full')) {
    throw new Error('BACKUP_POSTGRES_TLS_VERIFICATION_REQUIRED');
  }
  const rootCert = String(
    caFileOverride || env.PGSSLROOTCERT || env.OPSC_PG_CA_CERT || url.searchParams.get('sslrootcert') || ''
  ).trim();
  if (rootCert && rootCert.toLowerCase() !== 'system') {
    try { fs.accessSync(rootCert, fs.constants.R_OK); }
    catch { throw new Error('BACKUP_POSTGRES_CA_FILE_UNREADABLE'); }
  }
  return {
    PGSSLMODE: sslMode,
    ...(rootCert ? { PGSSLROOTCERT: rootCert } : {})
  };
}
function pgPassEscape(value) {
  const input = String(value);
  if (/[\r\n]/.test(input)) throw new Error('BACKUP_PGPASS_VALUE_INVALID');
  return input.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
}
async function sha256File(file) {
  const hash = crypto.createHash('sha256');
  const source = fs.createReadStream(file);
  for await (const chunk of source) hash.update(chunk);
  return hash.digest('hex');
}
function run(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', chunk => { if (stderr.length < 12000) stderr += chunk.toString('utf8'); });
    child.once('error', () => reject(new Error('BACKUP_TOOL_START_FAILED:' + path.basename(command))));
    child.once('close', code => code === 0 ? resolve() : reject(new Error('BACKUP_TOOL_FAILED:' + path.basename(command) + ':' + String(code) + ':' + stderr.replace(/password\s*=\s*\S+/ig, 'password=[REDACTED]').slice(0, 1000))));
  });
}
async function assertNonEmptyRegularFile(file, emptyCode, unreadableCode) {
  let handle;
  try {
    const stat = await fs.promises.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(unreadableCode);
    if (stat.size === 0) throw new Error(emptyCode);
    handle = await fs.promises.open(file, 'r');
    const opened = await handle.stat();
    if (!opened.isFile()) throw new Error(unreadableCode);
    if (opened.size === 0) throw new Error(emptyCode);
    return opened;
  } catch (error) {
    if (error && (error.message === emptyCode || error.message === unreadableCode)) throw error;
    throw new Error(unreadableCode);
  } finally {
    if (handle) await handle.close().catch(() => {});
  }
}
async function encryptFile(input, output, key) {
  await assertNonEmptyRegularFile(input, 'BACKUP_PLAINTEXT_EMPTY', 'BACKUP_PLAINTEXT_UNREADABLE');
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  const out = fs.createWriteStream(output, { flags: 'wx', mode: 0o600 });
  let outputCreated = false;
  out.once('open', () => { outputCreated = true; });
  let plaintextBytes = 0;
  const counter = new Transform({
    transform(chunk, encoding, callback) {
      plaintextBytes += chunk.length;
      callback(null, chunk);
    }
  });
  try {
    out.write(MAGIC);
    out.write(nonce);
    await pipeline(fs.createReadStream(input), counter, cipher, out);
    if (plaintextBytes === 0) throw new Error('BACKUP_PLAINTEXT_EMPTY');
    const tag = cipher.getAuthTag();
    await fs.promises.appendFile(output, tag, { mode: 0o600 });
    return { nonce, tag };
  } catch (error) {
    if (outputCreated) await fs.promises.rm(output, { force: true }).catch(() => {});
    if (error && ['ENOENT', 'EACCES', 'EPERM', 'EISDIR'].includes(error.code)) {
      throw new Error('BACKUP_PLAINTEXT_UNREADABLE');
    }
    throw error;
  }
}
async function decryptFile(input, output, key) {
  const handle = await fs.promises.open(input, 'r');
  try {
    const stat = await handle.stat();
    if (stat.size < MAGIC.length + 12 + 16 + 1) throw new Error('BACKUP_CIPHERTEXT_TRUNCATED');
    const header = Buffer.alloc(MAGIC.length + 12);
    await handle.read(header, 0, header.length, 0);
    if (!header.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('BACKUP_FORMAT_INVALID');
    const tag = Buffer.alloc(16);
    await handle.read(tag, 0, 16, stat.size - 16);
    const nonce = header.subarray(MAGIC.length);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, nonce);
    decipher.setAuthTag(tag);
    const source = fs.createReadStream(input, { start: header.length, end: stat.size - 17 });
    const restoredOutput = fs.createWriteStream(output, { flags: 'wx', mode: 0o600 });
    let outputCreated = false;
    restoredOutput.once('open', () => { outputCreated = true; });
    try {
      await pipeline(source, decipher, restoredOutput);
      await assertNonEmptyRegularFile(output, 'BACKUP_PLAINTEXT_EMPTY', 'BACKUP_PLAINTEXT_UNREADABLE');
    } catch (error) {
      if (outputCreated) await fs.promises.rm(output, { force: true });
      throw error;
    }
  } finally { await handle.close(); }
}

// Work-directory custody (Section 4 item 57): SIGKILL cannot run the finally
// block, so a hard-killed run would leave a 0700 workspace holding a 0600
// .pgpass. Each run therefore sweeps sibling workspaces it owns that are older
// than the grace period, the same orphan policy self-hosted-backup-bundle.js
// applies (WORKSPACE_ORPHAN_GRACE_MS), and a TERM/INT handler removes its own
// workspace immediately.
const WORK_PREFIX = 'opscore-pg-backup-';
const WORK_ORPHAN_GRACE_MS = 60 * 60 * 1000;

async function sweepStaleWorkDirs(tmpdir, graceMs = WORK_ORPHAN_GRACE_MS, keep = '') {
  const removed = [];
  let names;
  try { names = await fs.promises.readdir(tmpdir); } catch { return removed; }
  const now = Date.now();
  for (const name of names) {
    if (!name.startsWith(WORK_PREFIX)) continue;
    const dir = path.join(tmpdir, name);
    if (keep && path.resolve(dir) === path.resolve(keep)) continue;
    try {
      const stat = await fs.promises.lstat(dir);
      if (!stat.isDirectory() || stat.isSymbolicLink()) continue;
      if (process.getuid && stat.uid !== process.getuid()) continue;
      if (now - stat.mtimeMs < graceMs) continue;
      await fs.promises.rm(dir, { recursive: true, force: true });
      removed.push(name);
    } catch { /* another run owns it or it vanished; leave it alone */ }
  }
  return removed;
}

async function main() {
  const startedAt = Date.now();
  const rawUrl = process.env.OPSC_BACKUP_DATABASE_URL || process.env.OPSC_DATABASE_URL;
  const url = parseDatabaseUrl(rawUrl);
  const key = readKey(process.env[KEY_ENV]);
  const outputDir = path.resolve(process.env.OPSC_BACKUP_DIR || './data/backups');
  const retention = Number(process.env.OPSC_BACKUP_RETENTION_DAYS || 30);
  if (!Number.isInteger(retention) || retention < 1 || retention > 3650) throw new Error('BACKUP_RETENTION_INVALID');
  // Enforce directory type, owner and 0700 mode before creating any backup material.
  await ensureBackupDir(outputDir);
  const graceRaw = Number(process.env.OPSC_BACKUP_WORKDIR_GRACE_MS);
  const graceMs = Number.isFinite(graceRaw) && graceRaw >= 0 ? graceRaw : WORK_ORPHAN_GRACE_MS;
  await sweepStaleWorkDirs(os.tmpdir(), graceMs);
  const work = await fs.promises.mkdtemp(path.join(os.tmpdir(), WORK_PREFIX));
  const onSignal = signal => {
    try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* best effort */ }
    process.stderr.write(JSON.stringify({ schemaVersion: 'opscore.encrypted-postgres-backup.v1', status: 'FAIL', code: 'BACKUP_INTERRUPTED:' + signal }) + '\n');
    process.exit(1);
  };
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => onSignal(signal));
  const dump = path.join(work, 'database.dump');
  const verified = path.join(work, 'verified.dump');
  const passFile = path.join(work, '.pgpass');
  const host = url.hostname;
  const port = url.port || '5432';
  const database = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  const username = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const finalPath = path.join(outputDir, 'opscore-' + stamp + '-' + crypto.randomBytes(8).toString('hex') + '.pgdump.aesgcm');
  const tempPath = finalPath + '.tmp';
  try {
    await fs.promises.chmod(work, 0o700);
    await fs.promises.writeFile(passFile, [host, port, database, username, password].map(pgPassEscape).join(':') + '\n', { mode: 0o600, flag: 'wx' });
    let inlineCaFile = '';
    const caValue = String(process.env.OPSC_PG_CA_CERT || '').trim();
    if (caValue.includes('-----BEGIN CERTIFICATE-----')) {
      inlineCaFile = path.join(work, 'postgres-ca.pem');
      await fs.promises.writeFile(inlineCaFile, caValue, { mode: 0o600, flag: 'wx' });
    }
    const tlsEnv = resolveBackupTls(url, process.env, inlineCaFile);
    const env = { ...process.env, ...tlsEnv, PGPASSFILE: passFile };
    delete env.PGPASSWORD;
    // ACL contract (ledger item 48): the default strips object ownership and ACLs so a
    // restore into a differently-provisioned cluster still succeeds. Setting
    // OPSC_BACKUP_ACL_MODE=preserve keeps ownership and GRANT/REVOKE in the archive so the
    // restore target reproduces them; that path is proven by
    // backend/test/postgres-restore-owner-acl.test.js against PostgreSQL 18.
    const aclMode = String(process.env.OPSC_BACKUP_ACL_MODE || 'strip').trim();
    if (aclMode !== 'strip' && aclMode !== 'preserve') throw new Error('BACKUP_ACL_MODE_INVALID');
    const aclFlags = aclMode === 'preserve' ? [] : ['--no-owner', '--no-acl'];
    await run('pg_dump', ['--format=custom', ...aclFlags, '--file', dump, '--host', host, '--port', port, '--username', username, '--dbname', database], env);
    await assertNonEmptyRegularFile(dump, 'BACKUP_DUMP_EMPTY', 'BACKUP_DUMP_UNREADABLE');
    await encryptFile(dump, tempPath, key);
    await decryptFile(tempPath, verified, key);
    await run('pg_restore', ['--list', verified], env);
    const digest = await sha256File(tempPath);
    const backupBytes = (await fs.promises.stat(tempPath)).size;
    await fs.promises.link(tempPath, finalPath);
    await fs.promises.unlink(tempPath);
    const now = Date.now();
    for (const name of await fs.promises.readdir(outputDir)) {
      if (!/^opscore-.*\.pgdump\.aesgcm$/.test(name)) continue;
      const file = path.join(outputDir, name);
      const stat = await fs.promises.lstat(file);
      if (stat.isFile() && !stat.isSymbolicLink() && now - stat.mtimeMs > retention * 86400000) await fs.promises.unlink(file);
    }
    // Observability contract (Section 11 item 181): the operator state file is what the
    // textfile exporter reads for OpscoreBackupStale / OpscoreBackupFailures. A state write
    // failure is reported but never converts a verified backup into a failure.
    try {
      recordBackupSuccess(process.env.OPSC_BACKUP_STATE_FILE, {
        durationMs: Date.now() - startedAt,
        bytes: backupBytes,
        artifact: path.basename(finalPath),
      });
    } catch (stateError) {
      process.stderr.write('BACKUP_STATE_WRITE_FAILED ' + String(stateError.code || stateError.message) + '\n');
    }
    process.stdout.write(JSON.stringify({
      schemaVersion: 'opscore.encrypted-postgres-backup.v1',
      status: 'PASS',
      file: path.basename(finalPath),
      bytes: backupBytes,
      sha256: digest,
      encryption: 'AES-256-GCM',
      restoreListValidation: 'PASS',
      aclMode,
      retentionDays: retention,
      warning: 'pg_restore --list validates archive readability, not a full database restore. Perform scheduled isolated restore drills.'
    }, null, 2) + '\n');
  } finally {
    await fs.promises.rm(work, { recursive: true, force: true });
    await fs.promises.rm(tempPath, { force: true });
  }
}
if (require.main === module) {
  main().catch(error => {
    try {
      recordBackupFailure(process.env.OPSC_BACKUP_STATE_FILE, { code: error.message });
    } catch (stateError) {
      process.stderr.write('BACKUP_STATE_WRITE_FAILED ' + String(stateError.code || stateError.message) + '\n');
    }
    process.stderr.write(JSON.stringify({ schemaVersion: 'opscore.encrypted-postgres-backup.v1', status: 'FAIL', code: error.message }) + '\n');
    process.exitCode = 1;
  });
}


// Directory custody contract (Section 4 item 58): the backup output directory
// must exist as a real directory (never a symlink), be owned by the current
// user, and carry mode 0700. Fail closed on any violation.
async function ensureBackupDir(dir) {
  let stat;
  try { stat = await fs.promises.lstat(dir); } catch {
    await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });
    stat = await fs.promises.lstat(dir);
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('BACKUP_OUTPUT_DIR_INVALID');
  if (process.getuid && stat.uid !== process.getuid()) throw new Error('BACKUP_OUTPUT_DIR_OWNER_MISMATCH');
  await fs.promises.chmod(dir, 0o700);
  const final = await fs.promises.lstat(dir);
  if (final.isSymbolicLink() || (final.mode & 0o777) !== 0o700) throw new Error('BACKUP_OUTPUT_DIR_PERMS_FAILED');
  return { path: dir, mode: (final.mode & 0o777).toString(8) };
}

module.exports = { parseDatabaseUrl, readKey, pgPassEscape, resolveBackupTls, run, assertNonEmptyRegularFile, encryptFile, decryptFile, MAGIC, ensureBackupDir, sweepStaleWorkDirs };
