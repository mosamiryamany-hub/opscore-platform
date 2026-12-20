'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const {
  buildConfigFile,
  buildRemotePath,
  downloadEncryptedBackup,
  isVersionSupported,
  parseRemoteStat,
  parseRcloneVersion,
  resolveBackupSchemaVersion,
  parseBoolean,
  uploadEncryptedBackup,
  validateBucket,
  validateConfig,
  validatePrefix,
  verifyObjectLock,
  verifyObjectLockNotExpired
} = require('../scripts/offhost-backup-s3');

function localProtocolEnv(overrides = {}) {
  return {
    NODE_ENV: 'test',
    OPSC_OFFHOST_TEST_ALLOW_NONLOCKED: '1',
    OPSC_OFFHOST_S3_PROVIDER: 'Rclone',
    OPSC_OFFHOST_S3_ENDPOINT: 'http://127.0.0.1:8080',
    OPSC_OFFHOST_S3_BUCKET: 'opscore-test-bucket',
    OPSC_OFFHOST_S3_ACCESS_KEY_ID: 'test-access-key',
    OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'test-secret-key',
    OPSC_OFFHOST_S3_PREFIX: 'acceptance',
    OPSC_OFFHOST_S3_RETENTION_DAYS: '7',
    ...overrides
  };
}

function productionEnv(overrides = {}) {
  return {
    NODE_ENV: 'production',
    OPSC_OFFHOST_S3_PROVIDER: 'Other',
    OPSC_OFFHOST_S3_ENDPOINT: 'https://objects.example.invalid',
    OPSC_OFFHOST_S3_BUCKET: 'opscore-production-backups',
    OPSC_OFFHOST_S3_ACCESS_KEY_ID: 'unit-test-access-key',
    OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: 'unit-test-secret-key-value',
    OPSC_OFFHOST_S3_PREFIX: 'tenant-backups',
    OPSC_OFFHOST_S3_REGION: 'auto',
    OPSC_OFFHOST_S3_RETENTION_DAYS: '30',
    OPSC_OFFHOST_S3_OBJECT_LOCK_MODE: 'GOVERNANCE',
    ...overrides
  };
}

test('backup schema is strictly allowlisted for PostgreSQL and paired self-hosted bundles', () => {
  assert.equal(resolveBackupSchemaVersion(undefined), 'opscore.encrypted-postgres-backup.v1');
  assert.equal(resolveBackupSchemaVersion('opscore.encrypted-postgres-backup.v1'), 'opscore.encrypted-postgres-backup.v1');
  assert.equal(resolveBackupSchemaVersion('opscore.self-hosted-backup-bundle.v1'), 'opscore.self-hosted-backup-bundle.v1');
  assert.throws(() => resolveBackupSchemaVersion('opscore.unknown.v99'), /OFFHOST_BACKUP_SCHEMA_UNSUPPORTED/);
});

test('rclone minimum version is parsed and enforced', () => {
  assert.deepEqual(parseRcloneVersion('rclone v1.76.1\n- os/version: linux'), [1, 76, 1]);
  assert.equal(isVersionSupported([1, 76, 0]), false);
  assert.equal(isVersionSupported([1, 76, 1]), true);
  assert.equal(isVersionSupported([1, 77, 0]), true);
  assert.equal(isVersionSupported([1, 75, 9]), false);
  assert.throws(() => parseRcloneVersion('not-rclone'), /OFFHOST_RCLONE_VERSION_UNREADABLE/);
});

test('test endpoint parser accepts only valid numeric loopback IPv4/IPv6 addresses', () => {
  assert.equal(validateConfig(localProtocolEnv({ OPSC_OFFHOST_S3_ENDPOINT: 'http://127.0.0.1:8080' })).testMode, true);
  assert.equal(validateConfig(localProtocolEnv({ OPSC_OFFHOST_S3_ENDPOINT: 'http://[::1]:8080' })).testMode, true);
  assert.throws(
    () => validateConfig(localProtocolEnv({ OPSC_OFFHOST_S3_ENDPOINT: 'http://127.999.1.1:8080' })),
    /OFFHOST_ENDPOINT_INVALID/
  );
  assert.throws(
    () => validateConfig(localProtocolEnv({ OPSC_OFFHOST_S3_ENDPOINT: 'http://localhost:8080' })),
    /OFFHOST_ENDPOINT_MUST_USE_HTTPS/
  );
});

test('boolean configuration rejects ambiguous values instead of silently disabling controls', () => {
  assert.equal(parseBoolean('true', false, 'INVALID'), true);
  assert.equal(parseBoolean('0', true, 'INVALID'), false);
  assert.throws(() => parseBoolean('enabled', false, 'INVALID'), /INVALID/);
  assert.throws(() => validateConfig(productionEnv({ OPSC_OFFHOST_S3_USE_ENV_AUTH: 'enabled' })), /OFFHOST_ENV_AUTH_BOOLEAN_INVALID/);
  assert.throws(() => validateConfig(productionEnv({ OPSC_OFFHOST_S3_FORCE_PATH_STYLE: 'sometimes' })), /OFFHOST_PATH_STYLE_BOOLEAN_INVALID/);
});

test('bucket and prefix validation reject traversal and unsafe paths', () => {
  assert.equal(validateBucket('opscore-backups-prod'), 'opscore-backups-prod');
  assert.throws(() => validateBucket('bad_bucket'), /OFFHOST_BUCKET_INVALID/);
  assert.throws(() => validateBucket('ab'), /OFFHOST_BUCKET_INVALID/);
  assert.equal(validatePrefix('/opscore/2026/backup/'), 'opscore/2026/backup');
  assert.throws(() => validatePrefix('safe/../escape'), /OFFHOST_PREFIX_INVALID/);
  assert.throws(() => validatePrefix('safe//empty'), /OFFHOST_PREFIX_INVALID/);
});

test('bucket and provider identity are explicit for real destinations', () => {
  assert.throws(
    () => validateConfig(productionEnv({ OPSC_OFFHOST_S3_BUCKET: '' })),
    /OFFHOST_BUCKET_REQUIRED/
  );
  assert.throws(
    () => validateConfig(productionEnv({ OPSC_OFFHOST_S3_PROVIDER: '' })),
    /OFFHOST_PROVIDER_REQUIRED/
  );
});

test('production configuration fails closed without versioning and object-lock policy inputs', () => {
  assert.throws(
    () => validateConfig(productionEnv({ OPSC_OFFHOST_S3_OBJECT_LOCK_MODE: '' })),
    /OFFHOST_OBJECT_LOCK_MODE_REQUIRED/
  );
  assert.throws(
    () => validateConfig(productionEnv({ OPSC_OFFHOST_S3_RETENTION_DAYS: '0' })),
    /OFFHOST_RETENTION_DAYS_INVALID/
  );
  assert.throws(
    () => validateConfig(productionEnv({ OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: '' })),
    /OFFHOST_STATIC_CREDENTIAL_PAIR_INCOMPLETE/
  );
  assert.throws(
    () => validateConfig(productionEnv({
      OPSC_OFFHOST_S3_PROVIDER: 'AWS',
      OPSC_OFFHOST_S3_USE_ENV_AUTH: 'true',
      OPSC_OFFHOST_S3_ACCESS_KEY_ID: '',
      OPSC_OFFHOST_S3_SECRET_ACCESS_KEY: '',
      OPSC_OFFHOST_S3_SESSION_TOKEN: 'ignored-token'
    })),
    /OFFHOST_SESSION_TOKEN_WITH_ENV_AUTH_INVALID/
  );
});

test('COMPLIANCE retention requires an explicit irreversible-retention acknowledgement', () => {
  assert.throws(
    () => validateConfig(productionEnv({ OPSC_OFFHOST_S3_OBJECT_LOCK_MODE: 'COMPLIANCE' })),
    /OFFHOST_COMPLIANCE_CONFIRMATION_REQUIRED/
  );
  const config = validateConfig(productionEnv({
    OPSC_OFFHOST_S3_OBJECT_LOCK_MODE: 'COMPLIANCE',
    OPSC_OFFHOST_S3_COMPLIANCE_CONFIRM: 'I_UNDERSTAND_COMPLIANCE_RETENTION_IS_IRREVERSIBLE'
  }));
  assert.equal(config.objectLockMode, 'COMPLIANCE');
});

test('local non-locking mode is restricted to explicit test runs on loopback', () => {
  const config = validateConfig(localProtocolEnv());
  assert.equal(config.testMode, true);
  assert.throws(
    () => validateConfig(localProtocolEnv({ OPSC_OFFHOST_S3_ENDPOINT: 'http://storage.example.invalid:8080' })),
    /OFFHOST_ENDPOINT_MUST_USE_HTTPS/
  );
  assert.throws(
    () => validateConfig(localProtocolEnv({ OPSC_OFFHOST_S3_ENDPOINT: 'https://storage.example.invalid' })),
    /OFFHOST_TEST_MODE_LOOPBACK_ONLY/
  );
  assert.throws(
    () => validateConfig({
      ...localProtocolEnv(),
      NODE_ENV: 'production',
      OPSC_OFFHOST_S3_ENDPOINT: 'https://127.0.0.1:8080'
    }),
    /OFFHOST_PROVIDER_TEST_ONLY/
  );
});

test('rclone config file contains no static access key or secret', () => {
  const config = validateConfig(productionEnv());
  const body = buildConfigFile(config);
  assert.match(body, /type = s3/);
  assert.match(body, /provider = Other/);
  assert.doesNotMatch(body, /unit-test-access-key|unit-test-secret-key-value/);
});

test('remote restore requires an unexpired Object Lock deadline but not a fresh full retention period', () => {
  const now = Date.now();
  const metadata = {
    'object-lock-mode': 'GOVERNANCE',
    'object-lock-retain-until-date': new Date(now + 2 * 86400000).toISOString()
  };
  assert.equal(
    verifyObjectLockNotExpired(metadata, 'GOVERNANCE', now),
    metadata['object-lock-retain-until-date']
  );
  assert.throws(
    () => verifyObjectLockNotExpired({
      'object-lock-mode': 'GOVERNANCE',
      'object-lock-retain-until-date': new Date(now - 1000).toISOString()
    }, 'GOVERNANCE', now),
    /OFFHOST_OBJECT_LOCK_RETENTION_EXPIRED/
  );
  assert.throws(
    () => verifyObjectLockNotExpired(metadata, 'COMPLIANCE', now),
    /OFFHOST_OBJECT_LOCK_READBACK_FAILED/
  );
});

test('remote object path is partitioned by UTC year/month and safe basename', () => {
  const config = validateConfig(localProtocolEnv());
  const remote = buildRemotePath(config, '/tmp/opscore-2026-11.pgdump.aesgcm', new Date('2026-11-30T20:00:00.000Z'));
  assert.equal(remote, 'opscore:opscore-test-bucket/acceptance/2026/11/opscore-2026-11.pgdump.aesgcm');
  const yearEnd = buildRemotePath(config, '/tmp/opscore-year-boundary.pgdump.aesgcm', new Date('2026-12-31T23:59:59.999Z'));
  assert.equal(yearEnd, 'opscore:opscore-test-bucket/acceptance/2026/12/opscore-year-boundary.pgdump.aesgcm');
  const yearStart = buildRemotePath(config, '/tmp/opscore-year-boundary.pgdump.aesgcm', new Date('2027-01-01T00:00:00.000Z'));
  assert.equal(yearStart, 'opscore:opscore-test-bucket/acceptance/2027/01/opscore-year-boundary.pgdump.aesgcm');
  assert.throws(
    () => buildRemotePath(config, '/tmp/bad backup name'),
    /OFFHOST_ARTIFACT_NAME_INVALID/
  );
});

test('remote stat parsing normalizes S3 metadata keys', () => {
  const stat = parseRemoteStat(JSON.stringify({
    Size: 124,
    Metadata: {
      'opscore-sha256': 'a'.repeat(64),
      'Object-Lock-Mode': 'GOVERNANCE',
      'Object_Lock_Retain_Until_Date': '2027-01-01T00:00:00Z'
    }
  }));
  assert.equal(stat.size, 124);
  assert.equal(stat.metadata['opscore-sha256'], 'a'.repeat(64));
  assert.equal(stat.metadata['object-lock-mode'], 'GOVERNANCE');
  assert.equal(stat.metadata['object-lock-retain-until-date'], '2027-01-01T00:00:00Z');
  assert.throws(() => parseRemoteStat('[]'), /OFFHOST_REMOTE_STAT_INVALID/);
});

test('object-lock readback rejects wrong mode and insufficient retention', () => {
  const start = Date.now();
  const metadata = {
    'object-lock-mode': 'GOVERNANCE',
    'object-lock-retain-until-date': new Date(start + 31 * 86400000).toISOString()
  };
  assert.equal(
    verifyObjectLock(metadata, 'GOVERNANCE', start, 30),
    metadata['object-lock-retain-until-date']
  );
  assert.throws(
    () => verifyObjectLock(metadata, 'COMPLIANCE', start, 30),
    /OFFHOST_OBJECT_LOCK_READBACK_FAILED/
  );
  assert.throws(
    () => verifyObjectLock({
      'object-lock-mode': 'GOVERNANCE',
      'object-lock-retain-until-date': new Date(start + 5 * 86400000).toISOString()
    }, 'GOVERNANCE', start, 30),
    /OFFHOST_OBJECT_LOCK_RETENTION_TOO_SHORT/
  );
});

test('external upload readback path follows injected UTC year/month instead of runner wall clock', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-offhost-unit-'));
  const artifact = path.join(workspace, 'opscore-unit.pgdump.aesgcm');
  const bytes = Buffer.from('encrypted-artifact-content-for-offhost-unit-test');
  fs.writeFileSync(artifact, bytes, { mode: 0o600 });
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  const expectedRetain = new Date(Date.now() + 31 * 86400000).toISOString();
  const calls = [];
  let configPath = '';
  try {
    const result = await uploadEncryptedBackup(artifact, {
      schemaVersion: 'opscore.self-hosted-backup-bundle.v1',
      env: productionEnv(),
      now: new Date('2026-12-01T00:00:00.000Z'),
      runCommand: async (binary, args, childEnv) => {
        calls.push(args.slice());
        if (args[args.length - 1] === 'version') {
          configPath = childEnv.RCLONE_CONFIG;
          const stat = fs.statSync(configPath);
          assert.equal(stat.mode & 0o777, 0o600);
          const configText = fs.readFileSync(configPath, 'utf8');
          assert.doesNotMatch(configText, /unit-test-access-key|unit-test-secret-key-value/);
          return { code: 0, stdout: 'rclone v1.76.1\n', stderr: '' };
        }
        if (args.includes('versioning')) return { code: 0, stdout: 'Enabled\n', stderr: '' };
        if (args.includes('copyto')) return { code: 0, stdout: '', stderr: '' };
        if (args.includes('lsjson')) {
          return {
            code: 0,
            stdout: JSON.stringify({
              Size: bytes.length,
              Metadata: {
                'opscore-sha256': digest,
                'opscore-backup-schema': 'opscore.self-hosted-backup-bundle.v1',
                'object-lock-mode': 'GOVERNANCE',
                'object-lock-retain-until-date': expectedRetain
              }
            }),
            stderr: ''
          };
        }
        if (args.includes('check')) return { code: 0, stdout: '', stderr: '' };
        throw new Error('UNEXPECTED_RCLONE_COMMAND');
      }
    });
    assert.equal(result.status, 'PASS');
    assert.equal(result.schemaVersion, 'opscore.self-hosted-backup-bundle.v1');
    assert.equal(result.remoteReadback, 'PASS');
    assert.equal(result.versioning, 'ENABLED');
    assert.equal(result.objectLock, 'GOVERNANCE');
    assert.equal(result.sha256, digest);
    const upload = calls.find(args => args.includes('copyto'));
    assert.ok(upload, 'encrypted artifact upload command must be issued');
    assert.equal(
      upload.includes('opscore-backup-schema=opscore.self-hosted-backup-bundle.v1'),
      true,
      'upload must tag the paired self-hosted bundle schema explicitly'
    );
    const readback = calls.find(args => args.includes('check'));
    assert.ok(readback, 'full remote readback command must be issued');
    const checkIndex = readback.indexOf('check');
    assert.equal(readback[checkIndex + 1], path.dirname(artifact));
    const now = new Date('2026-12-01T00:00:00.000Z');
    const utcYear = String(now.getUTCFullYear());
    const utcMonth = String(now.getUTCMonth() + 1).padStart(2, '0');
    assert.equal(
      readback[checkIndex + 2],
      `opscore:opscore-production-backups/tenant-backups/${utcYear}/${utcMonth}`
    );
    assert.equal(readback.includes('--download'), true);
    assert.equal(readback[readback.indexOf('--include') + 1], '/opscore-unit.pgdump.aesgcm');
    assert.equal(fs.existsSync(configPath), false, 'ephemeral rclone configuration must be removed');
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

test('remote paired bundle download validates bucket, key prefix, metadata, digest and complete bytes', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-offhost-download-'));
  const remoteArtifact = path.join(workspace, 'remote.bundle.aesgcm');
  const outputArtifact = path.join(workspace, 'downloaded.bundle.aesgcm');
  const bytes = Buffer.from('authenticated paired bundle test fixture');
  fs.writeFileSync(remoteArtifact, bytes, { mode: 0o600 });
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  const calls = [];
  const env = localProtocolEnv();
  try {
    const result = await downloadEncryptedBackup(
      's3://opscore-test-bucket/acceptance/2026/11/opscore-20261130.bundle.aesgcm',
      {
        outputFile: outputArtifact,
        schemaVersion: 'opscore.self-hosted-backup-bundle.v1',
        expectedSha256: digest,
        env,
        runCommand: async (_binary, args) => {
          calls.push(args.slice());
          if (args[args.length - 1] === 'version') {
            return { code: 0, stdout: 'rclone v1.76.1\n', stderr: '' };
          }
          if (args.includes('lsjson')) {
            return {
              code: 0,
              stdout: JSON.stringify({
                Size: bytes.length,
                Metadata: {
                  'opscore-sha256': digest,
                  'opscore-backup-schema': 'opscore.self-hosted-backup-bundle.v1'
                }
              }),
              stderr: ''
            };
          }
          if (args.includes('copyto')) {
            await fs.promises.copyFile(remoteArtifact, outputArtifact);
            return { code: 0, stdout: '', stderr: '' };
          }
          if (args.includes('check')) return { code: 0, stdout: '', stderr: '' };
          throw new Error('UNEXPECTED_RCLONE_COMMAND');
        }
      }
    );
    assert.equal(result.status, 'PASS');
    assert.equal(result.schemaVersion, 'opscore.self-hosted-backup-bundle.v1');
    assert.equal(result.remoteReadback, 'PASS');
    assert.equal(result.qualification, 'LOCAL_S3_PROTOCOL_ONLY');
    assert.equal(result.sha256, digest);
    assert.deepEqual(fs.readFileSync(outputArtifact), bytes);
    assert.equal(calls.some(args => args.includes('--download')), true);
    assert.equal(fs.statSync(outputArtifact).mode & 0o777, 0o600);
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

test('remote paired bundle download rejects bucket and prefix escape attempts before rclone', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-offhost-download-reject-'));
  const calls = [];
  try {
    await assert.rejects(
      () => downloadEncryptedBackup('s3://another-bucket/acceptance/2026/11/file.bundle.aesgcm', {
        outputFile: path.join(workspace, 'out.bundle.aesgcm'),
        env: localProtocolEnv(),
        runCommand: async (_binary, args) => {
          calls.push(args.slice());
          return { code: 0, stdout: 'rclone v1.76.1\n', stderr: '' };
        }
      }),
      /OFFHOST_REMOTE_OBJECT_LOCATOR_INVALID/
    );
    await assert.rejects(
      () => downloadEncryptedBackup('s3://opscore-test-bucket/other/2026/11/file.bundle.aesgcm', {
        outputFile: path.join(workspace, 'out.bundle.aesgcm'),
        env: localProtocolEnv(),
        runCommand: async (_binary, args) => {
          calls.push(args.slice());
          return { code: 0, stdout: 'rclone v1.76.1\n', stderr: '' };
        }
      }),
      /OFFHOST_REMOTE_OBJECT_OUTSIDE_CONFIGURED_PREFIX/
    );
    assert.equal(calls.length, 0, 'invalid remote locators must fail before an external command is started');
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});

test('missing object-lock metadata prevents external backup success', async () => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-offhost-no-lock-'));
  const artifact = path.join(workspace, 'opscore-no-lock.pgdump.aesgcm');
  const artifactBytes = Buffer.from('encrypted-artifact');
  fs.writeFileSync(artifact, artifactBytes, { mode: 0o600 });
  const digest = crypto.createHash('sha256').update(artifactBytes).digest('hex');
  const calls = [];
  try {
    await assert.rejects(
      () => uploadEncryptedBackup(artifact, {
        env: productionEnv(),
        runCommand: async (_binary, args) => {
          calls.push(args.slice());
          if (args[args.length - 1] === 'version') return { code: 0, stdout: 'rclone v1.76.1\n', stderr: '' };
          if (args.includes('versioning')) return { code: 0, stdout: 'Enabled\n', stderr: '' };
          if (args.includes('copyto')) return { code: 0, stdout: '', stderr: '' };
          if (args.includes('lsjson')) return {
            code: 0,
            stdout: JSON.stringify({
              Size: artifactBytes.length,
              Metadata: {
                'opscore-sha256': digest,
                'opscore-backup-schema': 'opscore.encrypted-postgres-backup.v1'
              }
            }),
            stderr: ''
          };
          throw new Error('UNEXPECTED_RCLONE_COMMAND');
        }
      }),
      /OFFHOST_OBJECT_LOCK_READBACK_FAILED/
    );
    assert.equal(calls.some(args => args.includes('check')), false, 'readback is not labelled complete when retention evidence is absent');
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
});
