#!/usr/bin/env node
'use strict';

// Runtime qualification of the backup/restore scratch directory.
//
// Rationale: `chmod 0600`, an owner/PID reaper and post-success cleanup are not
// guarantees against a crash or a power loss. If scratch sits on an ordinary
// disk, database.dump / verified.plain / bundle.plain can survive an abrupt
// stop and remain readable on the bare device. This module therefore reads the
// ACTUAL kernel mount table at runtime and refuses anything that is not
// verifiably volatile or verifiably encrypted.
//
// There is deliberately no environment-variable bypass and no testMode branch
// in this file: callers may inject readers (dependency injection) for tests,
// but the production entry point always uses the real kernel readers.

const fs = require('fs');
const path = require('path');

const MOUNTINFO = '/proc/self/mountinfo';
const SWAPS = '/proc/swaps';
const SYS_BLOCK = '/sys/block';

const VOLATILE_ALWAYS_SAFE = new Set(['ramfs']);
const VOLATILE_WITH_SWAP_RISK = new Set(['tmpfs']);
const UNENCRYPTED_LOCAL = new Set([
  'ext2', 'ext3', 'ext4', 'xfs', 'btrfs', 'f2fs', 'jfs', 'reiserfs',
  'vfat', 'exfat', 'ntfs', 'ntfs3', 'hfs', 'hfsplus', 'zfs', 'overlay',
  'squashfs', 'iso9660', 'udf'
]);
const NETWORK = new Set([
  'nfs', 'nfs4', 'cifs', 'smb3', 'smbfs', 'fuse.sshfs', '9p', 'ceph', 'glusterfs'
]);

function fail(code, detail) {
  const error = new Error(detail ? code + ': ' + detail : code);
  error.code = code;
  throw error;
}

// mountinfo escapes space, tab, newline and backslash as octal sequences.
function unescapeField(value) {
  return String(value).replace(/\\([0-7]{3})/g, (_, oct) =>
    String.fromCharCode(parseInt(oct, 8)));
}

// Each line: id parent major:minor root mountpoint per-mount-opts optional... - fstype source super-opts
function parseMountInfo(raw) {
  const entries = [];
  for (const line of String(raw).split('\n')) {
    if (!line.trim()) continue;
    const separator = line.indexOf(' - ');
    if (separator < 0) continue;
    const left = line.slice(0, separator).split(' ');
    const right = line.slice(separator + 3).split(' ');
    if (left.length < 6 || right.length < 2) continue;
    entries.push({
      mountPoint: unescapeField(left[4]),
      mountOptions: left[5],
      fsType: unescapeField(right[0]),
      source: unescapeField(right[1])
    });
  }
  return entries;
}

// The effective filesystem for a path is the one with the longest matching
// mount point, not the last entry in the table.
function resolveMountFor(target, entries) {
  const resolved = path.resolve(target);
  let best = null;
  for (const entry of entries) {
    const mountPoint = entry.mountPoint === '/' ? '/' : entry.mountPoint.replace(/\/+$/, '');
    const matches = mountPoint === '/'
      ? resolved.startsWith('/')
      : resolved === mountPoint || resolved.startsWith(mountPoint + '/');
    if (!matches) continue;
    if (!best || mountPoint.length > best.mountPoint.length) best = { ...entry, mountPoint };
  }
  return best;
}

function readSwaps(raw) {
  const lines = String(raw).split('\n').slice(1).filter(line => line.trim());
  return lines.map(line => {
    const parts = line.trim().split(/\s+/);
    return { filename: parts[0], type: parts[1], size: Number(parts[2]) || 0 };
  }).filter(entry => entry.size > 0);
}

// A swap file/partition that is NOT on a CRYPT- device can receive tmpfs pages.
function swapIsEncrypted(swap, blockDevices) {
  const base = path.basename(swap.filename);
  const candidates = blockDevices.filter(device => device.cryptUuid);
  if (!candidates.length) return false;
  // A swap area is treated as encrypted only when its device resolves to a
  // dm-crypt mapper: either the /dev/mapper/<name> entry matches the mapper's
  // own /sys/block/dm-N/dm/name, or the swap path names the dm device itself.
  for (const device of candidates) {
    if (device.dmName && base === device.dmName) return true;
    if (base === device.name) return true;
    if (swap.filename.includes('/mapper/' + device.name)) return true;
  }
  return false;
}

function readBlockDevices(root = SYS_BLOCK) {
  const devices = [];
  let names = [];
  try { names = fs.readdirSync(root); } catch { return devices; }
  for (const name of names) {
    const uuidPath = path.join(root, name, 'dm', 'uuid');
    let cryptUuid = null;
    try { cryptUuid = fs.readFileSync(uuidPath, 'utf8').trim(); } catch { continue; }
    if (!cryptUuid) continue;
    // dm-crypt uuids are CRYPT-<cipher>-<key>-<iv>-<sector>
    if (!cryptUuid.startsWith('CRYPT-')) continue;
    let backingName = '';
    try {
      backingName = String(fs.readFileSync(path.join(root, name, 'slaves', (fs.readdirSync(path.join(root, name, 'slaves'))[0] || '')), 'device/model', 'utf8')).trim();
    } catch { backingName = ''; }
    devices.push({ name, cryptUuid, backingName });
  }
  return devices;
}

// Returns a decision object; never throws for the "inspect" case.
function qualifyScratch(target, deps = {}) {
  const readFile = deps.readFile || ((file) => fs.readFileSync(file, 'utf8'));
  const readdir = deps.readdir || ((dir) => fs.readdirSync(dir));
  const lstat = deps.lstat || ((file) => fs.lstatSync(file));
  const realpath = deps.realpath || ((file) => fs.realpathSync(file));
  const getuid = deps.getuid || (typeof process.getuid === 'function' ? () => process.getuid() : () => null);

  if (!target) fail('BACKUP_SCRATCH_UNSET', 'OPSC_BACKUP_TMP_DIR must be set explicitly');
  const requested = path.resolve(String(target));

  let stat;
  try { stat = lstat(requested); } catch { fail('BACKUP_SCRATCH_MISSING', requested); }
  if (stat.isSymbolicLink()) fail('BACKUP_SCRATCH_SYMLINK_REJECTED', requested);
  if (!stat.isDirectory()) fail('BACKUP_SCRATCH_NOT_A_DIRECTORY', requested);

  const uid = getuid();
  if (uid !== null && stat.uid !== uid) fail('BACKUP_SCRATCH_OWNER_INVALID',
    'owner ' + stat.uid + ' != ' + uid);

  const mode = stat.mode & 0o777;
  if (mode & 0o077) fail('BACKUP_SCRATCH_PERMISSIONS_TOO_OPEN', mode.toString(8));

  const resolved = realpath(requested);

  let mountInfoRaw;
  try { mountInfoRaw = readFile(MOUNTINFO); } catch { fail('BACKUP_SCRATCH_MOUNTINFO_UNAVAILABLE', MOUNTINFO); }
  const entries = parseMountInfo(mountInfoRaw);
  const mount = resolveMountFor(resolved, entries);
  if (!mount) fail('BACKUP_SCRATCH_MOUNT_UNRESOLVED', resolved);

  const base = {
    directory: resolved,
    fsType: mount.fsType,
    source: mount.source,
    mountPoint: mount.mountPoint
  };

  if (NETWORK.has(mount.fsType)) {
    fail('BACKUP_SCRATCH_NETWORK_FILESYSTEM_REJECTED', mount.fsType + ' on ' + mount.mountPoint);
  }

  if (VOLATILE_ALWAYS_SAFE.has(mount.fsType)) {
    return { ...base, qualified: true, mechanism: 'VOLATILE_RAMFS', swapRisk: 'NOT_APPLICABLE' };
  }

  if (VOLATILE_WITH_SWAP_RISK.has(mount.fsType)) {
    let swapsRaw = '';
    try { swapsRaw = readFile(SWAPS); } catch { swapsRaw = ''; }
    const swaps = readSwaps(swapsRaw);
    if (!swaps.length) {
      return { ...base, qualified: true, mechanism: 'VOLATILE_TMPFS', swapRisk: 'NONE' };
    }
    const devices = readBlockDevicesSync(readdir, readFile);
    const encrypted = swaps.every(swap => swapIsEncrypted(swap, devices));
    if (encrypted) {
      return { ...base, qualified: true, mechanism: 'VOLATILE_TMPFS_ENCRYPTED_SWAP', swapRisk: 'ENCRYPTED' };
    }
    fail('BACKUP_SCRATCH_TMPFS_WITH_UNENCRYPTED_SWAP',
      swaps.length + ' active swap area(s) could receive plaintext pages');
  }

  // A block-backed mount is only acceptable when the backing device is dm-crypt.
  const devices = readBlockDevicesSync(readdir, readFile);
  const sourceName = path.basename(mount.source);
  const cryptDevice = devices.find(device =>
    sourceName === device.name ||
    (device.dmName && sourceName === device.dmName) ||
    mount.source.includes('/mapper/' + device.name));

  if (cryptDevice) {
    return {
      ...base,
      qualified: true,
      mechanism: 'DM_CRYPT_ENCRYPTED_BLOCK',
      cryptUuidPrefix: cryptDevice.cryptUuid.slice(0, 12),
      swapRisk: 'NOT_APPLICABLE'
    };
  }

  if (UNENCRYPTED_LOCAL.has(mount.fsType)) {
    fail('BACKUP_SCRATCH_UNENCRYPTED_DISK_REJECTED',
      mount.fsType + ' on ' + mount.mountPoint + ' (' + mount.source + ')');
  }

  fail('BACKUP_SCRATCH_FILESYSTEM_NOT_QUALIFIED',
    mount.fsType + ' on ' + mount.mountPoint);
}

function readBlockDevicesSync(readdir, readFile) {
  const devices = [];
  let names = [];
  try { names = readdir(SYS_BLOCK); } catch { return devices; }
  for (const name of names) {
    let cryptUuid = '';
    try { cryptUuid = String(readFile(path.join(SYS_BLOCK, name, 'dm', 'uuid'))).trim(); } catch { continue; }
    if (!cryptUuid.startsWith('CRYPT-')) continue;
    let backingName = '';
    try {
      const slaves = readdir(path.join(SYS_BLOCK, name, 'slaves'));
      if (slaves.length) backingName = String(slaves[0]);
    } catch { backingName = ''; }
    let dmName = '';
    try { dmName = String(readFile(path.join(SYS_BLOCK, name, 'dm', 'name'))).trim(); } catch { dmName = ''; }
    devices.push({ name, cryptUuid, backingName, dmName });
  }
  return devices;
}

function assertScratchQualified(target, deps) {
  return qualifyScratch(target, deps);
}

module.exports = {
  MOUNTINFO,
  SWAPS,
  parseMountInfo,
  resolveMountFor,
  readSwaps,
  readBlockDevices: readBlockDevicesSync,
  qualifyScratch,
  assertScratchQualified
};

if (require.main === module) {
  const command = process.argv[2];
  const target = process.argv[3] || process.env.OPSC_BACKUP_TMP_DIR;
  if (command !== 'assert') {
    process.stderr.write('usage: backup-scratch-qualification.js assert <dir>\n');
    process.exit(2);
  }
  try {
    const result = assertScratchQualified(target);
    process.stdout.write(JSON.stringify({
      status: 'PASS',
      scratch: result.directory,
      fsType: result.fsType,
      mechanism: result.mechanism,
      swapRisk: result.swapRisk,
      mountPoint: result.mountPoint
    }) + '\n');
  } catch (error) {
    process.stderr.write(JSON.stringify({
      status: 'FAIL',
      code: error.code || 'BACKUP_SCRATCH_QUALIFICATION_FAILED',
      detail: error.message
    }) + '\n');
    process.exit(1);
  }
}
