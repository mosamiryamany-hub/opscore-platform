'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const storage = require('./self-hosted-storage-layout');

const ENCRYPTED_MAGIC = Buffer.from('OPSCORE-BACKUP-AESGCM-V1\n', 'utf8');
const PLAINTEXT_MAGIC = Buffer.from('OPSCORE-SELFHOSTED-BUNDLE-V1\n', 'utf8');
const KEY_ENV = 'OPSC_BACKUP_ENCRYPTION_KEY';
const MAX_MANIFEST_BYTES = 64 * 1024 * 1024;
const MAX_ENTRIES = 200000;
const MAX_TOTAL_BYTES = Number.MAX_SAFE_INTEGER;

function fail(code) {
  const error = new Error(code);
  error.code = code;
  throw error;
}
function readKey(value) {
  const raw = String(value || '');
  if (!/^[A-Za-z0-9+/]{43}=$/.test(raw)) fail('BACKUP_KEY_MUST_BE_BASE64_32_BYTES');
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32 || key.toString('base64') !== raw) fail('BACKUP_KEY_MUST_BE_BASE64_32_BYTES');
  return key;
}
function safeRelativePath(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 1024 ||
      value.includes('\\') || value.startsWith('/') || value.includes('\0')) {
    fail('BACKUP_BUNDLE_PATH_INVALID');
  }
  const parts = value.split('/');
  if (parts.some(part => !part || part === '.' || part === '..')) fail('BACKUP_BUNDLE_PATH_INVALID');
  if (parts.some(part => Buffer.byteLength(part, 'utf8') > 255)) fail('BACKUP_BUNDLE_PATH_COMPONENT_INVALID');
  return parts.join('/');
}
async function sha256File(file) {
  const hash = crypto.createHash('sha256');
  let bytes = 0;
  for await (const chunk of fs.createReadStream(file)) {
    bytes += chunk.length;
    hash.update(chunk);
  }
  return { sha256: hash.digest('hex'), bytes };
}
async function hashPath(file) {
  const hash = crypto.createHash('sha256');
  let bytes = 0;
  for await (const chunk of fs.createReadStream(file)) {
    bytes += chunk.length;
    hash.update(chunk);
  }
  return { sha256: hash.digest('hex'), bytes };
}
async function walkFiles(root) {
  let resolved;
  try { resolved = await fs.promises.realpath(path.resolve(root)); } catch { fail('BACKUP_FILES_ROOT_MISSING'); }
  let rootStat;
  try { rootStat = await fs.promises.lstat(resolved); } catch { fail('BACKUP_FILES_ROOT_MISSING'); }
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) fail('BACKUP_FILES_ROOT_INVALID');
  const entries = [];
  let totalBytes = 0;
  async function visit(directory, relative) {
    const names = (await fs.promises.readdir(directory)).sort();
    for (const name of names) {
      if (!name || name === '.' || name === '..' || name.includes('/') || name.includes('\\') || name.includes('\0')) {
        fail('BACKUP_FILES_ENTRY_NAME_INVALID');
      }
      const rel = relative ? relative + '/' + name : name;
      safeRelativePath(rel);
      const absolute = path.join(directory, name);
      const stat = await fs.promises.lstat(absolute);
      if (stat.isSymbolicLink()) fail('BACKUP_FILES_SYMLINK_REJECTED');
      if (stat.isDirectory()) {
        entries.push({ path: rel, type: 'directory', bytes: 0, mode: 0o700 });
        if (entries.length > MAX_ENTRIES) fail('BACKUP_FILES_ENTRY_LIMIT_EXCEEDED');
        await visit(absolute, rel);
      } else if (stat.isFile()) {
        if (stat.nlink > 1) fail('BACKUP_FILES_HARDLINK_REJECTED');
        const measured = await hashPath(absolute);
        if (measured.bytes !== stat.size) fail('BACKUP_FILES_CHANGED_DURING_SCAN');
        totalBytes += measured.bytes;
        if (!Number.isSafeInteger(totalBytes) || totalBytes > MAX_TOTAL_BYTES) fail('BACKUP_FILES_SIZE_LIMIT_EXCEEDED');
        entries.push({ path: rel, type: 'file', bytes: measured.bytes, sha256: measured.sha256, mode: 0o600 });
        if (entries.length > MAX_ENTRIES) fail('BACKUP_FILES_ENTRY_LIMIT_EXCEEDED');
      } else {
        fail('BACKUP_FILES_SPECIAL_FILE_REJECTED');
      }
    }
  }
  await visit(resolved, '');
  entries.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  return { entries, totalBytes };
}
async function writeAll(stream, chunk) {
  if (!stream.write(chunk)) await new Promise((resolve, reject) => {
    stream.once('drain', resolve);
    stream.once('error', reject);
  });
}
async function* plaintextChunks(databaseFile, filesRoot, header) {
  yield PLAINTEXT_MAGIC;
  const headerBytes = Buffer.from(JSON.stringify(header), 'utf8');
  if (headerBytes.length > MAX_MANIFEST_BYTES) fail('BACKUP_BUNDLE_MANIFEST_TOO_LARGE');
  const size = Buffer.alloc(4);
  size.writeUInt32BE(headerBytes.length, 0);
  yield size;
  yield headerBytes;

  const dbBefore = await sha256File(databaseFile);
  if (dbBefore.sha256 !== header.database.sha256 || dbBefore.bytes !== header.database.bytes) {
    fail('BACKUP_DATABASE_DUMP_CHANGED_DURING_BUNDLE');
  }
  yield* fs.createReadStream(databaseFile);

  for (const entry of header.files.entries) {
    if (entry.type !== 'file') continue;
    const file = path.join(filesRoot, ...entry.path.split('/'));
    const stat = await fs.promises.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink > 1) fail('BACKUP_FILES_ENTRY_CHANGED_TYPE');
    const hash = crypto.createHash('sha256');
    let bytes = 0;
    for await (const chunk of fs.createReadStream(file)) {
      bytes += chunk.length;
      hash.update(chunk);
      yield chunk;
    }
    if (bytes !== entry.bytes || hash.digest('hex') !== entry.sha256) {
      fail('BACKUP_FILES_CHANGED_DURING_BUNDLE');
    }
  }
}
async function encryptPlaintext(plainFile, encryptedFile, key) {
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  const out = fs.createWriteStream(encryptedFile, { flags: 'wx', mode: 0o600 });
  await writeAll(out, Buffer.concat([ENCRYPTED_MAGIC, nonce]));
  const appendTag = new Transform({
    transform(chunk, encoding, callback) { callback(null, chunk); },
    flush(callback) {
      try { this.push(cipher.getAuthTag()); callback(); }
      catch (error) { callback(error); }
    }
  });
  await pipeline(fs.createReadStream(plainFile), cipher, appendTag, out);
  const handle = await fs.promises.open(encryptedFile, 'r+');
  try { await handle.sync(); } finally { await handle.close(); }
}
async function decryptBundle(encryptedFile, plaintextFile, key) {
  const handle = await fs.promises.open(encryptedFile, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size < ENCRYPTED_MAGIC.length + 12 + 16 + 1) fail('BACKUP_CIPHERTEXT_TRUNCATED');
    const prefix = Buffer.alloc(ENCRYPTED_MAGIC.length + 12);
    await handle.read(prefix, 0, prefix.length, 0);
    if (!prefix.subarray(0, ENCRYPTED_MAGIC.length).equals(ENCRYPTED_MAGIC)) fail('BACKUP_FORMAT_INVALID');
    const tag = Buffer.alloc(16);
    await handle.read(tag, 0, 16, stat.size - 16);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, prefix.subarray(ENCRYPTED_MAGIC.length));
    decipher.setAuthTag(tag);
    const out = fs.createWriteStream(plaintextFile, { flags: 'wx', mode: 0o600 });
    try {
      await pipeline(fs.createReadStream(encryptedFile, { start: prefix.length, end: stat.size - 17 }), decipher, out);
      await fs.promises.chmod(plaintextFile, 0o600);
    } catch (error) {
      await fs.promises.rm(plaintextFile, { force: true });
      if (error && error.code === 'ERR_CRYPTO_AUTH_FAILED') fail('BACKUP_AUTHENTICATION_FAILED');
      throw error;
    }
  } finally { await handle.close(); }
}
async function readExactly(handle, length, position) {
  const buffer = Buffer.alloc(length);
  let offset = 0;
  while (offset < length) {
    const result = await handle.read(buffer, offset, length - offset, position + offset);
    if (!result.bytesRead) fail('BACKUP_BUNDLE_TRUNCATED');
    offset += result.bytesRead;
  }
  return buffer;
}
async function parsePlainBundle(plainFile) {
  const handle = await fs.promises.open(plainFile, 'r');
  try {
    const stat = await handle.stat();
    const magic = await readExactly(handle, PLAINTEXT_MAGIC.length, 0);
    if (!magic.equals(PLAINTEXT_MAGIC)) fail('BACKUP_BUNDLE_MAGIC_INVALID');
    const headerLength = (await readExactly(handle, 4, PLAINTEXT_MAGIC.length)).readUInt32BE(0);
    if (!headerLength || headerLength > MAX_MANIFEST_BYTES) fail('BACKUP_BUNDLE_MANIFEST_LENGTH_INVALID');
    let header;
    try { header = JSON.parse((await readExactly(handle, headerLength, PLAINTEXT_MAGIC.length + 4)).toString('utf8')); }
    catch { fail('BACKUP_BUNDLE_MANIFEST_INVALID'); }
    if (!header || header.schemaVersion !== 'opscore.self-hosted-backup-bundle.v1' ||
        !header.database || header.database.fileName !== 'database.dump' ||
        !Number.isSafeInteger(header.database.bytes) || header.database.bytes < 1 ||
        !/^[a-f0-9]{64}$/.test(header.database.sha256 || '') ||
        !header.files || !Array.isArray(header.files.entries) ||
        !Number.isSafeInteger(header.files.totalBytes) || header.files.totalBytes < 0 ||
        header.files.entries.length > MAX_ENTRIES) {
      fail('BACKUP_BUNDLE_MANIFEST_INVALID');
    }
    const seen = new Set();
    let totalFilesBytes = 0;
    for (const entry of header.files.entries) {
      const rel = safeRelativePath(entry.path);
      if (seen.has(rel)) fail('BACKUP_BUNDLE_DUPLICATE_PATH');
      seen.add(rel);
      if (entry.type === 'directory') {
        if (entry.bytes !== 0) fail('BACKUP_BUNDLE_DIRECTORY_SIZE_INVALID');
      } else if (entry.type === 'file') {
        if (!Number.isSafeInteger(entry.bytes) || entry.bytes < 0 ||
            !/^[a-f0-9]{64}$/.test(entry.sha256 || '')) fail('BACKUP_BUNDLE_FILE_ENTRY_INVALID');
        totalFilesBytes += entry.bytes;
        if (!Number.isSafeInteger(totalFilesBytes)) fail('BACKUP_BUNDLE_SIZE_INVALID');
      } else fail('BACKUP_BUNDLE_ENTRY_TYPE_INVALID');
    }
    if (totalFilesBytes !== header.files.totalBytes) fail('BACKUP_BUNDLE_TOTAL_SIZE_MISMATCH');
    const dataOffset = PLAINTEXT_MAGIC.length + 4 + headerLength;
    const expectedLength = dataOffset + header.database.bytes + totalFilesBytes;
    if (!Number.isSafeInteger(expectedLength) || expectedLength !== stat.size) fail('BACKUP_BUNDLE_PAYLOAD_LENGTH_MISMATCH');
    const dbDigest = await hashRange(plainFile, dataOffset, header.database.bytes);
    if (dbDigest.sha256 !== header.database.sha256 || dbDigest.bytes !== header.database.bytes) fail('BACKUP_BUNDLE_DATABASE_DIGEST_MISMATCH');
    return { header, dataOffset, totalLength: stat.size };
  } finally { await handle.close(); }
}
async function hashRange(file, start, bytes) {
  const hash = crypto.createHash('sha256');
  let count = 0;
  if (bytes) {
    for await (const chunk of fs.createReadStream(file, { start, end: start + bytes - 1 })) {
      count += chunk.length;
      hash.update(chunk);
    }
  }
  return { sha256: hash.digest('hex'), bytes: count };
}
function ensureSafeParents(root, relativePath) {
  const parts = safeRelativePath(relativePath).split('/');
  let current = root;
  for (const part of parts.slice(0, -1)) {
    current = path.join(current, part);
    try {
      const stat = fs.lstatSync(current);
      if (!stat.isDirectory() || stat.isSymbolicLink()) fail('BACKUP_RESTORE_PARENT_UNSAFE');
    } catch (error) {
      if (error && error.code === 'ENOENT') fs.mkdirSync(current, { mode: 0o700 });
      else throw error;
    }
  }
  return path.join(root, ...parts);
}
async function copyRangeToFile(source, offset, bytes, destination, expectedSha256) {
  const hash = crypto.createHash('sha256');
  let count = 0;
  const meter = new Transform({
    transform(chunk, encoding, callback) { count += chunk.length; hash.update(chunk); callback(null, chunk); }
  });
  const output = fs.createWriteStream(destination, { flags: 'wx', mode: 0o600 });
  try {
    if (bytes) {
      await pipeline(fs.createReadStream(source, { start: offset, end: offset + bytes - 1 }), meter, output);
    } else {
      output.end();
      await new Promise((resolve, reject) => { output.once('finish', resolve); output.once('error', reject); });
    }
  } catch (error) {
    await fs.promises.rm(destination, { force: true });
    throw error;
  }
  if (count !== bytes || hash.digest('hex') !== expectedSha256) {
    await fs.promises.rm(destination, { force: true });
    fail('BACKUP_RESTORE_FILE_DIGEST_MISMATCH');
  }
  // The recovery journal must never become durable before every staged file's
  // data and the generation's directory entries have reached stable storage.
  const handle = await fs.promises.open(destination, 'r+');
  try { await handle.sync(); } finally { await handle.close(); }
}
async function syncTreeDirectories(directory) {
  const entries = await fs.promises.readdir(directory);
  for (const name of entries) {
    const target = path.join(directory, name);
    const stat = await fs.promises.lstat(target);
    if (stat.isSymbolicLink()) fail('BACKUP_RESTORE_STAGED_SYMLINK_REJECTED');
    if (stat.isDirectory()) await syncTreeDirectories(target);
    else if (!stat.isFile()) fail('BACKUP_RESTORE_STAGED_SPECIAL_FILE_REJECTED');
    else {
      const handle = await fs.promises.open(target, 'r+');
      try { await handle.sync(); } finally { await handle.close(); }
    }
  }
  const handle = await fs.promises.open(directory, 'r');
  try { await handle.sync(); } finally { await handle.close(); }
}
async function stageFilesFromPlain(plainFile, parsed, root, recoveryMetadata) {
  const staging = storage.createStagingGeneration(root);
  let offset = parsed.dataOffset + parsed.header.database.bytes;
  try {
    for (const entry of parsed.header.files.entries) {
      const target = ensureSafeParents(staging.directory, entry.path);
      if (entry.type === 'directory') {
        try { fs.mkdirSync(target, { mode: 0o700 }); }
        catch (error) {
          if (error && error.code !== 'EEXIST') throw error;
          const stat = fs.lstatSync(target);
          if (!stat.isDirectory() || stat.isSymbolicLink()) fail('BACKUP_RESTORE_DIRECTORY_UNSAFE');
        }
        continue;
      }
      await copyRangeToFile(plainFile, offset, entry.bytes, target, entry.sha256);
      offset += entry.bytes;
    }
    if (offset !== parsed.totalLength) fail('BACKUP_BUNDLE_PAYLOAD_LENGTH_MISMATCH');
    await syncTreeDirectories(staging.directory);
    storage.syncDirectory(path.join(root, '.opscore', 'generations'));
    const encryptedSha = await sha256File(parsed.encryptedSource || plainFile);
    storage.registerPreparedRestore(root, staging.previousGeneration, staging.generationId, encryptedSha.sha256, recoveryMetadata);
    return { ...staging, bundleSha256: encryptedSha.sha256 };
  } catch (error) {
    // A directory-fsync error can happen after the journal rename. Never delete
    // a generation that an on-disk journal may already reference.
    let journalOwnsGeneration = true;
    try {
      const journal = storage.readJournal(root);
      journalOwnsGeneration = Boolean(journal && journal.targetGeneration === staging.generationId);
    } catch {
      journalOwnsGeneration = true;
    }
    if (!journalOwnsGeneration) {
      try {
        fs.rmSync(staging.directory, { recursive: true, force: true });
        storage.syncDirectory(path.join(root, '.opscore', 'generations'));
      } catch {}
    }
    throw error;
  }
}
async function pack(databaseInput, outputFile, env = process.env) {
  const key = readKey(env[KEY_ENV]);
  const filesRoot = path.resolve(env.OPSC_REPOSITORY_PATH || '/var/lib/opscore/files/.opscore/active');
  storage.assertReady(path.resolve(env.OPSC_FILES_VOLUME_ROOT || '/var/lib/opscore/files'));
  const temp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'opscore-bundle-pack-'));
  await fs.promises.chmod(temp, 0o700);
  const dbFile = path.join(temp, 'database.dump');
  const plainFile = path.join(temp, 'bundle.plain');
  const encryptedFile = path.join(temp, 'bundle.aesgcm');
  try {
    if (databaseInput === '-') {
      await pipeline(process.stdin, fs.createWriteStream(dbFile, { flags: 'wx', mode: 0o600 }));
    } else {
      await fs.promises.copyFile(databaseInput, dbFile, fs.constants.COPYFILE_EXCL);
      await fs.promises.chmod(dbFile, 0o600);
    }
    const database = await sha256File(dbFile);
    if (database.bytes < 1) fail('BACKUP_DUMP_EMPTY');
    const fileSnapshot = await walkFiles(filesRoot);
    const header = {
      schemaVersion: 'opscore.self-hosted-backup-bundle.v1',
      createdAt: new Date().toISOString(),
      encryption: 'AES-256-GCM',
      database: { fileName: 'database.dump', bytes: database.bytes, sha256: database.sha256 },
      files: { entries: fileSnapshot.entries, totalBytes: fileSnapshot.totalBytes }
    };
    await pipeline(Readable.from(plaintextChunks(dbFile, filesRoot, header)), fs.createWriteStream(plainFile, { flags: 'wx', mode: 0o600 }));
    await encryptPlaintext(plainFile, encryptedFile, key);
    const verifiedPlain = path.join(temp, 'verified.plain');
    await decryptBundle(encryptedFile, verifiedPlain, key);
    const verified = await parsePlainBundle(verifiedPlain);
    if (verified.header.database.sha256 !== database.sha256) fail('BACKUP_BUNDLE_SELF_VERIFICATION_FAILED');
    const encrypted = await sha256File(encryptedFile);
    if (!encrypted.bytes) fail('BACKUP_BUNDLE_EMPTY');
    await pipeline(fs.createReadStream(encryptedFile), process.stdout);
    process.stderr.write(JSON.stringify({
      status: 'PASS',
      schemaVersion: header.schemaVersion,
      encryption: 'AES-256-GCM',
      databaseBytes: database.bytes,
      databaseSha256: database.sha256,
      files: fileSnapshot.entries.length,
      fileBytes: fileSnapshot.totalBytes,
      bundleBytes: encrypted.bytes,
      bundleSha256: encrypted.sha256,
      fullBundleAuthenticated: true
    }) + '\n');
  } finally {
    await fs.promises.rm(temp, { recursive: true, force: true });
  }
}
async function unpack(env = process.env) {
  const key = readKey(env[KEY_ENV]);
  const root = path.resolve(env.OPSC_FILES_VOLUME_ROOT || '/var/lib/opscore/files');
  const temp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'opscore-bundle-restore-'));
  await fs.promises.chmod(temp, 0o700);
  const encryptedFile = path.join(temp, 'bundle.aesgcm');
  const plainFile = path.join(temp, 'bundle.plain');
  try {
    await pipeline(process.stdin, fs.createWriteStream(encryptedFile, { flags: 'wx', mode: 0o600 }));
    const encrypted = await sha256File(encryptedFile);
    await decryptBundle(encryptedFile, plainFile, key);
    const parsed = await parsePlainBundle(plainFile);
    parsed.encryptedSource = encryptedFile;
    const recoveryMetadata = {
      databaseName: env.OPSC_RESTORE_DATABASE_NAME,
      stagingDatabaseName: env.OPSC_RESTORE_STAGING_DATABASE_NAME,
      previousDatabaseName: env.OPSC_RESTORE_PREVIOUS_DATABASE_NAME,
      appWasRunning: env.OPSC_RESTORE_PREVIOUS_APP_RUNNING === '1',
      webhookWorkerWasRunning: env.OPSC_RESTORE_PREVIOUS_WEBHOOK_WORKER_RUNNING === '1'
    };
    const staged = await stageFilesFromPlain(plainFile, parsed, root, recoveryMetadata);
    const dbStart = parsed.dataOffset;
    const dbEnd = dbStart + parsed.header.database.bytes - 1;
    await pipeline(fs.createReadStream(plainFile, { start: dbStart, end: dbEnd }), process.stdout);
    process.stderr.write(JSON.stringify({
      status: 'PASS',
      phase: 'PREPARED',
      schemaVersion: parsed.header.schemaVersion,
      bundleSha256: staged.bundleSha256,
      databaseBytes: parsed.header.database.bytes,
      databaseSha256: parsed.header.database.sha256,
      stagedGeneration: staged.generationId,
      previousGeneration: staged.previousGeneration,
      fileEntries: parsed.header.files.entries.length,
      fileBytes: parsed.header.files.totalBytes
    }) + '\n');
  } finally {
    await fs.promises.rm(temp, { recursive: true, force: true });
  }
}
function main(argv = process.argv.slice(2)) {
  const command = argv[0];
  if (command === 'pack') return pack(argv[1] || '-', argv[2] || '-', process.env);
  if (command === 'unpack') return unpack(process.env);
  fail('SELF_HOSTED_BUNDLE_COMMAND_INVALID');
}
if (require.main === module) {
  main().catch(error => {
    process.stderr.write(String(error && error.code || error && error.message || 'SELF_HOSTED_BUNDLE_FAILED') + '\n');
    process.exitCode = 1;
  });
}
module.exports = {
  ENCRYPTED_MAGIC, PLAINTEXT_MAGIC, readKey, safeRelativePath, walkFiles, sha256File,
  parsePlainBundle, pack, unpack, encryptPlaintext, decryptBundle
};
