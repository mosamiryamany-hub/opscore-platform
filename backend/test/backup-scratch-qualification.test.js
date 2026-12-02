'use strict';

// Defect prevented: plaintext scratch (database.dump / verified.plain /
// bundle.plain) surviving a crash or power loss on an ordinary disk.
// Each case states the production failure it blocks.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');

const {
  parseMountInfo,
  resolveMountFor,
  readSwaps,
  qualifyScratch
} = require('../scripts/backup-scratch-qualification.js');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'backup-scratch-qualification.js');

function makeScratch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-scratch-'));
  fs.chmodSync(dir, 0o700);
  return dir;
}

function depsWith({ mountInfo, swaps = '', blockDevices = [] }) {
  return {
    readFile: (file) => {
      if (file.endsWith('mountinfo')) return mountInfo;
      if (file.endsWith('swaps')) return swaps;
      if (file.endsWith('/dm/name')) {
        const device = blockDevices.find(d => file.includes('/' + d.name + '/'));
        if (!device || !device.dmName) throw new Error('ENOENT');
        return device.dmName + '\n';
      }
      if (file.endsWith('uuid')) {
        const device = blockDevices.find(d => file.includes('/' + d.name + '/'));
        if (!device) throw new Error('ENOENT');
        return device.cryptUuid + '\n';
      }
      throw new Error('ENOENT ' + file);
    },
    readdir: (dir) => {
      if (dir === '/sys/block') return blockDevices.map(d => d.name).concat(['sda']);
      if (dir.endsWith('/slaves')) return blockDevices.length ? ['sda1'] : [];
      throw new Error('ENOENT ' + dir);
    },
    lstat: (file) => fs.lstatSync(file),
    realpath: (file) => fs.realpathSync(file),
    getuid: () => process.getuid()
  };
}

// mountinfo line for the real sandbox root, used to build realistic tables.
function mountLine(id, mountPoint, fsType, source) {
  return [id, 1, '0:1', '/', mountPoint, 'rw,relatime', '-', fsType, source, 'rw'].join(' ');
}

test('rejects the real scratch filesystem when it is an ordinary disk (unmocked)', () => {
  const dir = makeScratch();
  try {
    // No injected readers: reads the kernel's own /proc table.
    let code = null;
    try { qualifyScratch(dir); } catch (error) { code = error.code; }
    assert.ok(code, 'real scratch on a non-volatile, non-encrypted filesystem must be rejected');
    assert.match(code, /BACKUP_SCRATCH_(UNENCRYPTED_DISK_REJECTED|FILESYSTEM_NOT_QUALIFIED|TMPFS_WITH_UNENCRYPTED_SWAP)/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('rejects overlay/ext4/xfs even when chmod 0700 and owner are correct', () => {
  for (const fsType of ['overlay', 'ext4', 'xfs', 'btrfs']) {
    const dir = makeScratch();
    try {
      assert.throws(() => qualifyScratch(dir, depsWith({
        mountInfo: mountLine(30, dir, fsType, '/dev/sda1')
      })), /BACKUP_SCRATCH_UNENCRYPTED_DISK_REJECTED/, fsType + ' must be rejected');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('rejects tmpfs while an unencrypted swap area is active', () => {
  const dir = makeScratch();
  try {
    const swaps = [
      'Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority',
      '/dev/sda2                               partition\t2097148\t\t0\t\t-2'
    ].join('\n');
    assert.throws(() => qualifyScratch(dir, depsWith({
      mountInfo: mountLine(40, dir, 'tmpfs', 'tmpfs'),
      swaps,
      blockDevices: []
    })), /BACKUP_SCRATCH_TMPFS_WITH_UNENCRYPTED_SWAP/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('accepts tmpfs with no swap, and tmpfs whose swap is dm-crypt', () => {
  const dir = makeScratch();
  try {
    const noSwap = qualifyScratch(dir, depsWith({
      mountInfo: mountLine(41, dir, 'tmpfs', 'tmpfs'),
      swaps: 'Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority\n'
    }));
    assert.equal(noSwap.mechanism, 'VOLATILE_TMPFS');

    const swaps = [
      'Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority',
      '/dev/mapper/cryptswap                   partition\t2097148\t\t0\t\t-2'
    ].join('\n');
    const encrypted = qualifyScratch(dir, depsWith({
      mountInfo: mountLine(42, dir, 'tmpfs', 'tmpfs'),
      swaps,
      blockDevices: [{ name: 'dm-0', cryptUuid: 'CRYPT-LUKS2-abc-swap', backingName: 'sda3', dmName: 'cryptswap' }]
    }));
    assert.equal(encrypted.mechanism, 'VOLATILE_TMPFS_ENCRYPTED_SWAP');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('accepts a dm-crypt backed block device and reports the CRYPT- uuid prefix', () => {
  const dir = makeScratch();
  try {
    const result = qualifyScratch(dir, depsWith({
      mountInfo: mountLine(50, dir, 'ext4', '/dev/mapper/cryptscratch'),
      blockDevices: [{ name: 'dm-0', cryptUuid: 'CRYPT-LUKS2-1f2e-scratch', backingName: 'sda4', dmName: 'cryptscratch' }]
    }));
    assert.equal(result.mechanism, 'DM_CRYPT_ENCRYPTED_BLOCK');
    assert.equal(result.cryptUuidPrefix, 'CRYPT-LUKS2-');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('rejects network filesystems regardless of encryption claims', () => {
  const dir = makeScratch();
  try {
    assert.throws(() => qualifyScratch(dir, depsWith({
      mountInfo: mountLine(60, dir, 'nfs4', '10.0.0.5:/export')
    })), /BACKUP_SCRATCH_NETWORK_FILESYSTEM_REJECTED/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('rejects symlink, wrong owner and group/world reachable scratch', () => {
  const dir = makeScratch();
  const link = path.join(os.tmpdir(), 'opscore-scratch-link-' + process.pid);
  try {
    fs.symlinkSync(dir, link);
    assert.throws(() => qualifyScratch(link, depsWith({
      mountInfo: mountLine(70, dir, 'tmpfs', 'tmpfs')
    })), /BACKUP_SCRATCH_SYMLINK_REJECTED/);

    fs.chmodSync(dir, 0o755);
    assert.throws(() => qualifyScratch(dir, depsWith({
      mountInfo: mountLine(71, dir, 'tmpfs', 'tmpfs')
    })), /BACKUP_SCRATCH_PERMISSIONS_TOO_OPEN/);

    fs.chmodSync(dir, 0o700);
    const foreignOwner = depsWith({ mountInfo: mountLine(72, dir, 'tmpfs', 'tmpfs') });
    foreignOwner.getuid = () => process.getuid() + 4242;
    assert.throws(() => qualifyScratch(dir, foreignOwner), /BACKUP_SCRATCH_OWNER_INVALID/);
  } finally {
    try { fs.rmSync(link, { force: true }); } catch {}
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('selects the longest matching mount point, not the first or last entry', () => {
  const entries = parseMountInfo([
    mountLine(1, '/', 'overlay', 'overlay'),
    mountLine(2, '/scratch', 'ext4', '/dev/sdb1'),
    mountLine(3, '/scratch/volatile', 'tmpfs', 'tmpfs')
  ].join('\n'));
  const mount = resolveMountFor('/scratch/volatile/bundle', entries);
  assert.equal(mount.fsType, 'tmpfs');
  assert.equal(mount.mountPoint, '/scratch/volatile');
});

test('parses octal escapes and ignores malformed mountinfo lines', () => {
  const entries = parseMountInfo([
    'garbage',
    '36 35 98:0 / /mnt/with\\040space rw - tmpfs tmpfs rw'
  ].join('\n'));
  assert.equal(entries.length, 1);
  assert.equal(entries[0].mountPoint, '/mnt/with space');
});

test('readSwaps ignores header and zero-size entries', () => {
  const swaps = readSwaps([
    'Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority',
    '/dev/sda2 partition 0 0 -2',
    '/swapfile file 1048572 0 -3'
  ].join('\n'));
  assert.equal(swaps.length, 1);
  assert.equal(swaps[0].filename, '/swapfile');
});

test('there is no environment bypass: production path ignores OPSC_* overrides', () => {
  const dir = makeScratch();
  const saved = { ...process.env };
  try {
    process.env.OPSC_BACKUP_TMP_DIR_ALLOW_UNENCRYPTED = '1';
    process.env.NODE_ENV = 'production';
    let code = null;
    try { qualifyScratch(dir); } catch (error) { code = error.code; }
    assert.ok(code, 'no env variable may qualify an unencrypted disk');
  } finally {
    process.env = saved;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI exits 1 with a machine-readable JSON failure on an unqualified path', () => {
  const dir = makeScratch();
  try {
    let result;
    try {
      execFileSync(process.execPath, [SCRIPT, 'assert', dir], { encoding: 'utf8', stdio: 'pipe' });
      assert.fail('CLI must exit non-zero');
    } catch (error) {
      result = error;
    }
    assert.equal(result.status, 1);
    const payload = JSON.parse(String(result.stderr).trim());
    assert.equal(payload.status, 'FAIL');
    assert.match(payload.code, /^BACKUP_SCRATCH_/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI rejects an unset scratch directory instead of defaulting silently', () => {
  let result;
  try {
    execFileSync(process.execPath, [SCRIPT, 'assert'], { encoding: 'utf8', stdio: 'pipe' });
    assert.fail('CLI must exit non-zero when scratch is unset');
  } catch (error) { result = error; }
  assert.equal(result.status, 1);
  assert.match(String(result.stderr), /BACKUP_SCRATCH_UNSET/);
});

test('production CLI entry of the bundle packer refuses before writing plaintext', () => {
  // Proves the qualifier is wired into the real entry point, not merely exported.
  const bundle = path.join(__dirname, '..', 'scripts', 'self-hosted-backup-bundle.js');
  const env = { ...process.env };
  delete env.OPSC_BACKUP_TMP_DIR;
  let result;
  try {
    execFileSync(process.execPath, [bundle, 'pack', '-', '-'], {
      encoding: 'utf8', stdio: 'pipe', env, timeout: 20000
    });
    assert.fail('packer must exit non-zero without qualified scratch');
  } catch (error) { result = error; }
  assert.equal(result.status, 1);
  assert.match(String(result.stderr), /BACKUP_SCRATCH_(UNSET|UNENCRYPTED_DISK_REJECTED|FILESYSTEM_NOT_QUALIFIED|TMPFS_WITH_UNENCRYPTED_SWAP)/);
});

test('production CLI entry refuses an unqualified ordinary-disk scratch directory', () => {
  const dir = makeScratch();
  const bundle = path.join(__dirname, '..', 'scripts', 'self-hosted-backup-bundle.js');
  try {
    let result;
    try {
      execFileSync(process.execPath, [bundle, 'pack', '-', '-'], {
        encoding: 'utf8', stdio: 'pipe',
        env: { ...process.env, OPSC_BACKUP_TMP_DIR: dir }, timeout: 20000
      });
      assert.fail('packer must exit non-zero on an unencrypted disk');
    } catch (error) { result = error; }
    assert.equal(result.status, 1);
    assert.match(String(result.stderr), /BACKUP_SCRATCH_UNENCRYPTED_DISK_REJECTED/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
