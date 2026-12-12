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
const DEFAULT_MAX_TOTAL_BYTES = 50 * 1024 * 1024 * 1024;
const HARD_MAX_TOTAL_BYTES = 1024 * 1024 * 1024 * 1024;
const WORKSPACE_OWNER_FILE = '.opscore-workspace-owner.json';
const WORKSPACE_ORPHAN_GRACE_MS = 60 * 60 * 1000;
const WORKSPACE_PREFIXES = ['opscore-bundle-pack-', 'opscore-bundle-restore-'];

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
function resolveMaxTotalBytes(env = process.env) {
  const raw = env.OPSC_BACKUP_MAX_TOTAL_BYTES;
  if (raw === undefined || raw === null || String(raw).trim() === '') return DEFAULT_MAX_TOTAL_BYTES;
  const text = String(raw).trim();
  if (!/^\d+$/.test(text)) fail('BACKUP_MAX_TOTAL_BYTES_INVALID');
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < 1 || value > HARD_MAX_TOTAL_BYTES) {
    fail('BACKUP_MAX_TOTAL_BYTES_INVALID');
  }
  return value;
}
function readProcessStartTicks(pid) {
  try {
    const stat = fs.readFileSync('/proc/' + String(pid) + '/stat', 'utf8');
    const close = stat.lastIndexOf(')');
    if (close < 0) return null;
    // /proc/<pid>/stat starts with state (field 3) after the command name;
    // starttime is field 22, therefore token index 19 in this suffix.
    return stat.slice(close + 2).trim().split(/\s+/)[19] || null;
  } catch {
    return null;
  }
}
function workspaceOwnerIsAlive(owner) {
  if (!owner || !Number.isSafeInteger(owner.pid) || owner.pid < 1 ||
      typeof owner.startTicks !== 'string' || !owner.startTicks) return false;
  try { process.kill(owner.pid, 0); }
  catch (error) {
    if (error && error.code === 'ESRCH') return false;
    if (error && error.code === 'EPERM') return true;
    return true;
  }
  const observedStartTicks = readProcessStartTicks(owner.pid);
  // If /proc is unavailable, retain the workspace rather than risk deleting
  // plaintext belonging to a live operation.
  if (observedStartTicks === null) return true;
  return observedStartTicks === owner.startTicks;
}
async function syncDirectory(directory) {
  const handle = await fs.promises.open(directory, 'r');
  try { await handle.sync(); } finally { await handle.close(); }
}
async function cleanupOrphanedWorkspaces(baseDirectory, now = Date.now()) {
  let removed = 0;
  const names = await fs.promises.readdir(baseDirectory);
  for (const name of names) {
    if (!WORKSPACE_PREFIXES.some(prefix => name.startsWith(prefix))) continue;
    const directory = path.join(baseDirectory, name);
    let stat;
    try { stat = await fs.promises.lstat(directory); } catch { continue; }
    if (!stat.isDirectory() || stat.isSymbolicLink()) continue;
    let owner = null;
    try {
      owner = JSON.parse(await fs.promises.readFile(path.join(directory, WORKSPACE_OWNER_FILE), 'utf8'));
    } catch {}
    if (owner && workspaceOwnerIsAlive(owner)) continue;
    // If an operation was killed between mkdir and writing its owner record,
    // retain the ambiguous directory for one hour before treating it as orphaned.
    if (!owner && now - stat.mtimeMs < WORKSPACE_ORPHAN_GRACE_MS) continue;
    await fs.promises.rm(directory, { recursive: true, force: true });
    removed += 1;
  }
  if (removed) await syncDirectory(baseDirectory);
  return removed;
}
async function createWorkspace(kind, env = process.env) {
  if (!['pack', 'restore'].includes(kind)) fail('BACKUP_WORKSPACE_KIND_INVALID');
  const requestedBase = env.OPSC_BACKUP_TMP_DIR
    ? path.resolve(String(env.OPSC_BACKUP_TMP_DIR))
    : path.join(os.tmpdir(), 'opscore-backup-workspaces');
  await fs.promises.mkdir(requestedBase, { recursive: true, mode: 0o700 });
  const baseStat = await fs.promises.lstat(requestedBase);
  if (!baseStat.isDirectory() || baseStat.isSymbolicLink()) fail('BACKUP_WORKSPACE_ROOT_INVALID');
  if (typeof process.getuid === 'function' && baseStat.uid !== process.getuid()) {
    fail('BACKUP_WORKSPACE_ROOT_OWNER_INVALID');
  }
  await fs.promises.chmod(requestedBase, 0o700);
  const baseDirectory = await fs.promises.realpath(requestedBase);
  await cleanupOrphanedWorkspaces(baseDirectory);
  const directory = await fs.promises.mkdtemp(path.join(baseDirectory, 'opscore-bundle-' + kind + '-'));
  await fs.promises.chmod(directory, 0o700);
  const owner = {
    pid: process.pid,
    startTicks: readProcessStartTicks(process.pid),
    createdAt: new Date().toISOString()
  };
  if (!owner.startTicks) {
    await fs.promises.rm(directory, { recursive: true, force: true });
    fail('BACKUP_WORKSPACE_PROCESS_IDENTITY_UNAVAILABLE');
  }
  const ownerPath = path.join(directory, WORKSPACE_OWNER_FILE);
  const ownerHandle = await fs.promises.open(ownerPath, 'wx', 0o600);
  try {
    await ownerHandle.writeFile(JSON.stringify(owner) + '\n');
    await ownerHandle.sync();
  } finally { await ownerHandle.close(); }
  await syncDirectory(directory);
  await syncDirectory(baseDirectory);
  return {
    directory,
    baseDirectory,
    async cleanup() {
      await fs.promises.rm(directory, { recursive: true, force: true });
      await syncDirectory(baseDirectory);
    }
  };
}
function makeLimitError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}
async function writeLimitedStream(input, outputFile, maximumBytes, errorCode) {
  let totalBytes = 0;
  let outputCreated = false;
  const meter = new Transform({
    transform(chunk, encoding, callback) {
      totalBytes += chunk.length;
      if (!Number.isSafeInteger(totalBytes) || totalBytes > maximumBytes) {
        callback(makeLimitError(errorCode));
        return;
      }
      callback(null, chunk);
    },
    flush(callback) {
      if (totalBytes === 0) callback(makeLimitError('BACKUP_PLAINTEXT_EMPTY'));
      else callback();
    }
  });
  const output = fs.createWriteStream(outputFile, { flags: 'wx', mode: 0o600 });
  output.once('open', () => { outputCreated = true; });
  try {
    await pipeline(input, meter, output);
    return totalBytes;
  } catch (error) {
    if (outputCreated) await fs.promises.rm(outputFile, { force: true }).catch(() => {});
    throw error;
  }
}
async function copyFileLimited(sourceFile, outputFile, maximumBytes, errorCode) {
  let initial;
  try { initial = await fs.promises.lstat(sourceFile); }
  catch { fail('BACKUP_DUMP_UNREADABLE'); }
  if (!initial.isFile() || initial.isSymbolicLink() || initial.nlink > 1) {
    fail('BACKUP_DUMP_UNREADABLE');
  }
  if (initial.size > maximumBytes) fail(errorCode);
  const noFollow = fs.constants.O_NOFOLLOW || 0;
  let sourceHandle;
  try {
    sourceHandle = await fs.promises.open(sourceFile, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | noFollow);
    const opened = await sourceHandle.stat();
    if (!opened.isFile() || opened.nlink > 1 || opened.dev !== initial.dev ||
        opened.ino !== initial.ino || opened.size !== initial.size) {
      fail('BACKUP_DUMP_CHANGED_DURING_OPEN');
    }
    const input = fs.createReadStream(sourceFile, { fd: sourceHandle.fd, autoClose: false });
    const copiedBytes = await writeLimitedStream(input, outputFile, maximumBytes, errorCode);
    const finalSource = await sourceHandle.stat();
    if (finalSource.dev !== opened.dev || finalSource.ino !== opened.ino ||
        finalSource.size !== opened.size || copiedBytes !== opened.size) {
      await fs.promises.rm(outputFile, { force: true }).catch(() => {});
      fail('BACKUP_DUMP_CHANGED_DURING_COPY');
    }
    return copiedBytes;
  } catch (error) {
    await fs.promises.rm(outputFile, { force: true }).catch(() => {});
    throw error;
  } finally {
    if (sourceHandle) await sourceHandle.close().catch(() => {});
  }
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
async function walkFiles(root, maximumBytes = DEFAULT_MAX_TOTAL_BYTES) {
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
        if (!Number.isSafeInteger(totalBytes) || totalBytes > maximumBytes) fail('BACKUP_FILES_SIZE_LIMIT_EXCEEDED');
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
async function* plaintextChunks(databaseFile, filesRoot, header, maximumBytes = DEFAULT_MAX_TOTAL_BYTES) {
  const headerBytes = Buffer.from(JSON.stringify(header), 'utf8');
  if (headerBytes.length > MAX_MANIFEST_BYTES) fail('BACKUP_BUNDLE_MANIFEST_TOO_LARGE');
  const size = Buffer.alloc(4);
  size.writeUInt32BE(headerBytes.length, 0);
  let uncompressedBytes = PLAINTEXT_MAGIC.length + size.length + headerBytes.length;
  if (!Number.isSafeInteger(uncompressedBytes) || uncompressedBytes > maximumBytes) {
    fail('BACKUP_BUNDLE_SIZE_LIMIT_EXCEEDED');
  }
  yield PLAINTEXT_MAGIC;
  yield size;
  yield headerBytes;

  const dbBefore = await sha256File(databaseFile);
  if (dbBefore.sha256 !== header.database.sha256 || dbBefore.bytes !== header.database.bytes) {
    fail('BACKUP_DATABASE_DUMP_CHANGED_DURING_BUNDLE');
  }
  for await (const chunk of fs.createReadStream(databaseFile)) {
    uncompressedBytes += chunk.length;
    if (!Number.isSafeInteger(uncompressedBytes) || uncompressedBytes > maximumBytes) {
      fail('BACKUP_BUNDLE_SIZE_LIMIT_EXCEEDED');
    }
    yield chunk;
  }

  for (const entry of header.files.entries) {
    if (entry.type !== 'file') continue;
    const file = path.join(filesRoot, ...entry.path.split('/'));
    const stat = await fs.promises.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink > 1) fail('BACKUP_FILES_ENTRY_CHANGED_TYPE');
    const hash = crypto.createHash('sha256');
    let bytes = 0;
    for await (const chunk of fs.createReadStream(file)) {
      bytes += chunk.length;
      uncompressedBytes += chunk.length;
      if (!Number.isSafeInteger(uncompressedBytes) || uncompressedBytes > maximumBytes) {
        fail('BACKUP_BUNDLE_SIZE_LIMIT_EXCEEDED');
      }
      hash.update(chunk);
      yield chunk;
    }
    if (bytes !== entry.bytes || hash.digest('hex') !== entry.sha256) {
      fail('BACKUP_FILES_CHANGED_DURING_BUNDLE');
    }
  }
}
async function encryptPlaintextStream(plaintextStream, encryptedFile, key, maximumBytes) {
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  const out = fs.createWriteStream(encryptedFile, { flags: 'wx', mode: 0o600 });
  let outputCreated = false;
  out.once('open', () => { outputCreated = true; });
  let totalBytes = 0;
  const meter = new Transform({
    transform(chunk, encoding, callback) {
      totalBytes += chunk.length;
      if (!Number.isSafeInteger(totalBytes) || totalBytes > maximumBytes) {
        callback(makeLimitError('BACKUP_BUNDLE_SIZE_LIMIT_EXCEEDED'));
        return;
      }
      callback(null, chunk);
    },
    flush(callback) {
      if (totalBytes === 0) callback(makeLimitError('BACKUP_PLAINTEXT_EMPTY'));
      else callback();
    }
  });
  const appendTag = new Transform({
    transform(chunk, encoding, callback) { callback(null, chunk); },
    flush(callback) {
      try { this.push(cipher.getAuthTag()); callback(); }
      catch (error) { callback(error); }
    }
  });
  try {
    await new Promise((resolve, reject) => {
      out.once('open', resolve);
      out.once('error', reject);
    });
    await writeAll(out, Buffer.concat([ENCRYPTED_MAGIC, nonce]));
    await pipeline(plaintextStream, meter, cipher, appendTag, out);
    const handle = await fs.promises.open(encryptedFile, 'r+');
    try { await handle.sync(); } finally { await handle.close(); }
  } catch (error) {
    out.destroy();
    if (outputCreated) await fs.promises.rm(encryptedFile, { force: true }).catch(() => {});
    throw error;
  }
}
async function encryptPlaintext(plainFile, encryptedFile, key) {
  return encryptPlaintextStream(fs.createReadStream(plainFile), encryptedFile, key,
    DEFAULT_MAX_TOTAL_BYTES);
}
async function decryptBundle(encryptedFile, plaintextFile, key, maximumBytes = DEFAULT_MAX_TOTAL_BYTES) {
  const handle = await fs.promises.open(encryptedFile, 'r');
  try {
    const stat = await handle.stat();
    const maximumEncryptedBytes = maximumBytes + ENCRYPTED_MAGIC.length + 12 + 16;
    if (stat.size > maximumEncryptedBytes) fail('BACKUP_BUNDLE_SIZE_LIMIT_EXCEEDED');
    if (!stat.isFile() || stat.size < ENCRYPTED_MAGIC.length + 12 + 16 + 1) fail('BACKUP_CIPHERTEXT_TRUNCATED');
    const prefix = Buffer.alloc(ENCRYPTED_MAGIC.length + 12);
    await handle.read(prefix, 0, prefix.length, 0);
    if (!prefix.subarray(0, ENCRYPTED_MAGIC.length).equals(ENCRYPTED_MAGIC)) fail('BACKUP_FORMAT_INVALID');
    const tag = Buffer.alloc(16);
    await handle.read(tag, 0, 16, stat.size - 16);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, prefix.subarray(ENCRYPTED_MAGIC.length));
    decipher.setAuthTag(tag);
    const out = fs.createWriteStream(plaintextFile, { flags: 'wx', mode: 0o600 });
    let outputCreated = false;
    out.once('open', () => { outputCreated = true; });
    try {
      await pipeline(fs.createReadStream(encryptedFile, { start: prefix.length, end: stat.size - 17 }), decipher, out);
      await fs.promises.chmod(plaintextFile, 0o600);
    } catch (error) {
      out.destroy();
      if (outputCreated) await fs.promises.rm(plaintextFile, { force: true }).catch(() => {});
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
async function parsePlainBundle(plainFile, maximumBytes = DEFAULT_MAX_TOTAL_BYTES) {
  const handle = await fs.promises.open(plainFile, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > maximumBytes) fail('BACKUP_BUNDLE_SIZE_LIMIT_EXCEEDED');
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
    const hasSnapshotBinding = header.snapshotId !== undefined ||
      header.database.snapshotId !== undefined || header.files.snapshotId !== undefined;
    if (hasSnapshotBinding) {
      const snapshotId = header.snapshotId;
      if (typeof snapshotId !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(snapshotId) ||
          header.database.snapshotId !== snapshotId ||
          header.files.snapshotId !== snapshotId) {
        fail('BACKUP_BUNDLE_SNAPSHOT_ID_MISMATCH');
      }
    }
    const seen = new Set();
    let totalFilesBytes = 0;
    let fileEntryCount = 0;
    for (const entry of header.files.entries) {
      const rel = safeRelativePath(entry.path);
      if (seen.has(rel)) fail('BACKUP_BUNDLE_DUPLICATE_PATH');
      seen.add(rel);
      if (entry.type === 'directory') {
        if (entry.bytes !== 0) fail('BACKUP_BUNDLE_DIRECTORY_SIZE_INVALID');
      } else if (entry.type === 'file') {
        fileEntryCount += 1;
        if (!Number.isSafeInteger(entry.bytes) || entry.bytes < 0 ||
            !/^[a-f0-9]{64}$/.test(entry.sha256 || '')) fail('BACKUP_BUNDLE_FILE_ENTRY_INVALID');
        totalFilesBytes += entry.bytes;
        if (!Number.isSafeInteger(totalFilesBytes)) fail('BACKUP_BUNDLE_SIZE_INVALID');
      } else fail('BACKUP_BUNDLE_ENTRY_TYPE_INVALID');
    }
    if (totalFilesBytes !== header.files.totalBytes) fail('BACKUP_BUNDLE_TOTAL_SIZE_MISMATCH');
    // A paired bundle is database + attachments. Zero file entries means the
    // attachment half is missing; never stage, journal or switch such a bundle.
    if (fileEntryCount < 1) fail('BACKUP_BUNDLE_ATTACHMENTS_EMPTY');
    const totalPayloadBytes = header.database.bytes + totalFilesBytes;
    if (!Number.isSafeInteger(totalPayloadBytes) || totalPayloadBytes > maximumBytes) {
      fail('BACKUP_BUNDLE_SIZE_LIMIT_EXCEEDED');
    }
    const dataOffset = PLAINTEXT_MAGIC.length + 4 + headerLength;
    const expectedLength = dataOffset + totalPayloadBytes;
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
// Pack-side policy: a paired bundle is database + attachments. Producing a
// database-only artifact is refused at the source so no such bundle can exist.
function assertAttachmentPresence(entries) {
  const list = Array.isArray(entries) ? entries : [];
  if (!list.some(entry => entry && entry.type === 'file')) fail('ATTACHMENT_ARCHIVE_MISSING');
  return list.length;
}
function countStagedFiles(directory) {
  let files = 0;
  const stack = [directory];
  while (stack.length) {
    const current = stack.pop();
    let entries;
    try { entries = fs.readdirSync(current, { withFileTypes: true }); }
    catch { fail('ATTACHMENT_VOLUME_UNVERIFIED'); }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) fail('BACKUP_RESTORE_STAGED_SYMLINK_REJECTED');
      if (entry.isDirectory()) stack.push(path.join(current, entry.name));
      else if (entry.isFile()) files += 1;
    }
  }
  return files;
}
// #564 guard chain, renamed for the encrypted paired path:
//   ATTACHMENT_ARCHIVE_MISSING   - the bundle/staging carries no attachment files
//   ATTACHMENT_VOLUME_UNVERIFIED - the staged generation is unreadable or not a directory
// ATTACHMENT_RESTORE_FAILED lives in the installer hook that wraps this verifier.
function verifyStagedAttachments(root = storage.rootPath()) {
  const journal = storage.readJournal(root);
  if (!journal || journal.phase !== 'PREPARED') fail('SELF_HOSTED_RESTORE_NOT_PREPARED');
  const generation = path.join(root, '.opscore', journal.targetGeneration);
  let stat;
  try { stat = fs.statSync(generation); } catch { fail('ATTACHMENT_VOLUME_UNVERIFIED'); }
  if (!stat.isDirectory()) fail('ATTACHMENT_VOLUME_UNVERIFIED');
  const attachmentFiles = countStagedFiles(generation);
  if (attachmentFiles < 1) fail('ATTACHMENT_ARCHIVE_MISSING');
  return { status: 'PASS', phase: 'PREPARED', stagedGeneration: journal.targetGeneration, attachmentFiles };
}
function attachmentsVerify(env = process.env) {
  const root = path.resolve(env.OPSC_FILES_VOLUME_ROOT || '/var/lib/opscore/files');
  process.stdout.write(JSON.stringify(verifyStagedAttachments(root)) + '\n');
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
  const maximumBytes = resolveMaxTotalBytes(env);
  const filesRoot = path.resolve(env.OPSC_REPOSITORY_PATH || '/var/lib/opscore/files/.opscore/active');
  storage.assertReady(path.resolve(env.OPSC_FILES_VOLUME_ROOT || '/var/lib/opscore/files'));
  const workspace = await createWorkspace('pack', env);
  const temp = workspace.directory;
  const dbFile = path.join(temp, 'database.dump');
  const encryptedFile = path.join(temp, 'bundle.aesgcm');
  const verifiedPlain = path.join(temp, 'verified.plain');
  try {
    if (databaseInput === '-') {
      await writeLimitedStream(process.stdin, dbFile, maximumBytes, 'BACKUP_DATABASE_SIZE_LIMIT_EXCEEDED');
    } else {
      await copyFileLimited(databaseInput, dbFile, maximumBytes, 'BACKUP_DATABASE_SIZE_LIMIT_EXCEEDED');
      await fs.promises.chmod(dbFile, 0o600);
    }
    const database = await sha256File(dbFile);
    if (database.bytes < 1) fail('BACKUP_DUMP_EMPTY');
    if (database.bytes > maximumBytes) fail('BACKUP_DATABASE_SIZE_LIMIT_EXCEEDED');
    const fileSnapshot = await walkFiles(filesRoot, maximumBytes - database.bytes);
    assertAttachmentPresence(fileSnapshot.entries);
    const totalPayloadBytes = database.bytes + fileSnapshot.totalBytes;
    if (!Number.isSafeInteger(totalPayloadBytes) || totalPayloadBytes > maximumBytes) {
      fail('BACKUP_BUNDLE_SIZE_LIMIT_EXCEEDED');
    }
    // One immutable identifier binds the DB dump and the attachment manifest
    // to the same logical snapshot before either stream is encrypted.
    const snapshotId = crypto.randomUUID();
    const header = {
      schemaVersion: 'opscore.self-hosted-backup-bundle.v1',
      snapshotId,
      createdAt: new Date().toISOString(),
      encryption: 'AES-256-GCM',
      database: { snapshotId, fileName: 'database.dump', bytes: database.bytes, sha256: database.sha256 },
      files: { snapshotId, entries: fileSnapshot.entries, totalBytes: fileSnapshot.totalBytes }
    };
    const headerBytes = Buffer.from(JSON.stringify(header), 'utf8');
    if (headerBytes.length > MAX_MANIFEST_BYTES) fail('BACKUP_BUNDLE_MANIFEST_TOO_LARGE');
    const totalUncompressedBundleBytes = PLAINTEXT_MAGIC.length + 4 + headerBytes.length + totalPayloadBytes;
    if (!Number.isSafeInteger(totalUncompressedBundleBytes) || totalUncompressedBundleBytes > maximumBytes) {
      fail('BACKUP_BUNDLE_SIZE_LIMIT_EXCEEDED');
    }
    await encryptPlaintextStream(
      Readable.from(plaintextChunks(dbFile, filesRoot, header, maximumBytes)),
      encryptedFile,
      key,
      maximumBytes
    );
    // The original database dump is no longer needed once the authenticated
    // bundle has been emitted to private scratch storage.
    await fs.promises.rm(dbFile, { force: true });
    await decryptBundle(encryptedFile, verifiedPlain, key, maximumBytes);
    const verified = await parsePlainBundle(verifiedPlain, maximumBytes);
    if (verified.header.database.sha256 !== database.sha256 ||
        verified.header.database.bytes !== database.bytes ||
        verified.header.files.totalBytes !== fileSnapshot.totalBytes) {
      fail('BACKUP_BUNDLE_SELF_VERIFICATION_FAILED');
    }
    // Remove the authenticated plaintext verification copy before publishing
    // the encrypted artifact to the caller.
    await fs.promises.rm(verifiedPlain, { force: true });
    const encrypted = await sha256File(encryptedFile);
    if (!encrypted.bytes) fail('BACKUP_BUNDLE_EMPTY');
    await pipeline(fs.createReadStream(encryptedFile), process.stdout);
    process.stderr.write(JSON.stringify({
      status: 'PASS',
      schemaVersion: header.schemaVersion,
      snapshotId: header.snapshotId,
      encryption: 'AES-256-GCM',
      databaseBytes: database.bytes,
      databaseSha256: database.sha256,
      files: fileSnapshot.entries.length,
      fileBytes: fileSnapshot.totalBytes,
      totalPayloadBytes,
      totalUncompressedBundleBytes,
      configuredMaxTotalBytes: maximumBytes,
      bundleBytes: encrypted.bytes,
      bundleSha256: encrypted.sha256,
      fullBundleAuthenticated: true
    }) + '\n');
  } finally {
    await workspace.cleanup();
  }
}
async function unpack(env = process.env) {
  const key = readKey(env[KEY_ENV]);
  const maximumBytes = resolveMaxTotalBytes(env);
  const maximumEncryptedBytes = maximumBytes + ENCRYPTED_MAGIC.length + 12 + 16;
  const root = path.resolve(env.OPSC_FILES_VOLUME_ROOT || '/var/lib/opscore/files');
  const workspace = await createWorkspace('restore', env);
  const temp = workspace.directory;
  const encryptedFile = path.join(temp, 'bundle.aesgcm');
  const plainFile = path.join(temp, 'bundle.plain');
  try {
    await writeLimitedStream(process.stdin, encryptedFile, maximumEncryptedBytes, 'BACKUP_BUNDLE_SIZE_LIMIT_EXCEEDED');
    const encrypted = await sha256File(encryptedFile);
    await decryptBundle(encryptedFile, plainFile, key, maximumBytes);
    const parsed = await parsePlainBundle(plainFile, maximumBytes);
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
      snapshotId: parsed.header.snapshotId || null,
      bundleSha256: staged.bundleSha256,
      databaseBytes: parsed.header.database.bytes,
      databaseSha256: parsed.header.database.sha256,
      stagedGeneration: staged.generationId,
      previousGeneration: staged.previousGeneration,
      fileEntries: parsed.header.files.entries.length,
      fileBytes: parsed.header.files.totalBytes,
      totalPayloadBytes: parsed.header.database.bytes + parsed.header.files.totalBytes,
      totalUncompressedBundleBytes: parsed.totalLength,
      configuredMaxTotalBytes: maximumBytes
    }) + '\n');
  } finally {
    await workspace.cleanup();
  }
}
// main must always return a Promise: sync command paths (attachments-verify)
// previously returned undefined and crashed `main().catch` with a TypeError
// exactly when verification SUCCEEDED (latent until run 46666211304).
async function main(argv = process.argv.slice(2)) {
  const command = argv[0];
  if (command === 'pack') return pack(argv[1] || '-', argv[2] || '-', process.env);
  if (command === 'unpack') return unpack(process.env);
  if (command === 'attachments-verify') return attachmentsVerify(process.env);
  fail('SELF_HOSTED_BUNDLE_COMMAND_INVALID');
}
if (require.main === module) {
  main().catch(error => {
    process.stderr.write(String(error && error.code || error && error.message || 'SELF_HOSTED_BUNDLE_FAILED') + '\n');
    process.exitCode = 1;
  });
}
module.exports = {
  ENCRYPTED_MAGIC, PLAINTEXT_MAGIC, DEFAULT_MAX_TOTAL_BYTES, HARD_MAX_TOTAL_BYTES,
  readKey, resolveMaxTotalBytes, safeRelativePath, walkFiles, sha256File, copyFileLimited, writeLimitedStream,
  parsePlainBundle, pack, unpack, encryptPlaintext, decryptBundle, verifyStagedAttachments, attachmentsVerify,
  assertAttachmentPresence,
  createWorkspace, cleanupOrphanedWorkspaces
};
