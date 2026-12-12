'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const net = require('node:net');
const { spawn } = require('node:child_process');

const REMOTE_NAME = 'opscore';
const MIN_RCLONE = [1, 76, 0];
const DAY_MS = 86400000;
const MAX_RETENTION_DAYS = 3650;
const LOCK_CLOCK_TOLERANCE_MS = 120000;
const SUPPORTED_BACKUP_SCHEMAS = new Set([
  'opscore.encrypted-postgres-backup.v1',
  'opscore.self-hosted-backup-bundle.v1'
]);

function fail(code) {
  throw new Error(code);
}

function resolveBackupSchemaVersion(value) {
  const schemaVersion = String(value || 'opscore.encrypted-postgres-backup.v1');
  if (!SUPPORTED_BACKUP_SCHEMAS.has(schemaVersion)) fail('OFFHOST_BACKUP_SCHEMA_UNSUPPORTED');
  return schemaVersion;
}

function isLoopbackHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (host === '::1') return true;
  if (net.isIP(host) !== 4) return false;
  const octets = host.split('.').map(Number);
  return octets.length === 4 && octets.every(value => Number.isInteger(value) && value >= 0 && value <= 255) && octets[0] === 127;
}

function parseBoolean(value, defaultValue, errorCode) {
  if (value === undefined || value === null || String(value).trim() === '') return defaultValue;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes'].includes(normalized)) return true;
  if (['false', '0', 'no'].includes(normalized)) return false;
  fail(errorCode);
}

function parseEndpoint(raw, testMode) {
  if (!raw) return null;
  let parsed;
  try { parsed = new URL(raw); } catch { fail('OFFHOST_ENDPOINT_INVALID'); }
  if (parsed.username || parsed.password || parsed.hash || parsed.search) fail('OFFHOST_ENDPOINT_INVALID');
  if (parsed.protocol !== 'https:' && !(testMode && parsed.protocol === 'http:' && isLoopbackHost(parsed.hostname))) {
    fail('OFFHOST_ENDPOINT_MUST_USE_HTTPS');
  }
  if (parsed.protocol === 'https:' && !parsed.hostname) fail('OFFHOST_ENDPOINT_INVALID');
  return parsed.toString().replace(/\/+$/, '');
}

function validateBucket(bucket) {
  const value = String(bucket || '');
  if (value.length < 3 || value.length > 63 ||
      !/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/.test(value) ||
      value.includes('..') || value.includes('.-') || value.includes('-.')) {
    fail('OFFHOST_BUCKET_INVALID');
  }
  return value;
}

function validatePrefix(prefix) {
  const value = String(prefix || '').replace(/^\/+|\/+$/g, '');
  if (!value) return '';
  const parts = value.split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || !/^[A-Za-z0-9._-]+$/.test(part))) {
    fail('OFFHOST_PREFIX_INVALID');
  }
  return parts.join('/');
}

function parseRetentionDays(raw) {
  const days = Number(raw);
  if (!Number.isInteger(days) || days < 1 || days > MAX_RETENTION_DAYS) fail('OFFHOST_RETENTION_DAYS_INVALID');
  return days;
}

function parseRcloneVersion(output) {
  const match = String(output || '').match(/^rclone v?(\d+)\.(\d+)\.(\d+)(?:\s|$)/m);
  if (!match) fail('OFFHOST_RCLONE_VERSION_UNREADABLE');
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function isVersionSupported(version) {
  for (let i = 0; i < MIN_RCLONE.length; i += 1) {
    if (version[i] > MIN_RCLONE[i]) return true;
    if (version[i] < MIN_RCLONE[i]) return false;
  }
  return true;
}

function buildConfigFile(config) {
  const lines = [
    '[' + REMOTE_NAME + ']',
    'type = s3',
    'provider = ' + config.provider,
    'env_auth = ' + (config.useEnvAuth ? 'true' : 'false'),
    'region = ' + config.region,
    'force_path_style = ' + (config.forcePathStyle ? 'true' : 'false')
  ];
  if (config.endpoint) lines.push('endpoint = ' + config.endpoint);
  return lines.join('\n') + '\n';
}

function validateConfig(env = process.env) {
  const testMode = env.NODE_ENV === 'test' &&
    env.OPSC_OFFHOST_TEST_ALLOW_NONLOCKED === '1';
  if (!String(env.OPSC_OFFHOST_S3_BUCKET || '').trim()) fail('OFFHOST_BUCKET_REQUIRED');
  if (!testMode && !String(env.OPSC_OFFHOST_S3_PROVIDER || '').trim()) fail('OFFHOST_PROVIDER_REQUIRED');
  const bucket = validateBucket(env.OPSC_OFFHOST_S3_BUCKET);
  const endpoint = parseEndpoint(env.OPSC_OFFHOST_S3_ENDPOINT, testMode);
  const provider = String(env.OPSC_OFFHOST_S3_PROVIDER || (testMode ? 'Rclone' : 'Other'));
  if (!/^[A-Za-z][A-Za-z0-9]{0,31}$/.test(provider)) fail('OFFHOST_PROVIDER_INVALID');
  if (provider === 'Rclone' && !testMode) fail('OFFHOST_PROVIDER_TEST_ONLY');
  if (provider === 'AWS' && endpoint && !/^https:\/\//i.test(endpoint)) fail('OFFHOST_AWS_ENDPOINT_INVALID');
  if (provider !== 'AWS' && !endpoint) fail('OFFHOST_S3_ENDPOINT_REQUIRED');
  if (testMode && (!endpoint || !isLoopbackHost(new URL(endpoint).hostname))) fail('OFFHOST_TEST_MODE_LOOPBACK_ONLY');

  const accessKeyId = String(env.OPSC_OFFHOST_S3_ACCESS_KEY_ID || '');
  const secretAccessKey = String(env.OPSC_OFFHOST_S3_SECRET_ACCESS_KEY || '');
  const sessionToken = String(env.OPSC_OFFHOST_S3_SESSION_TOKEN || '');
  const hasAccessKey = accessKeyId.length > 0;
  const hasSecretKey = secretAccessKey.length > 0;
  if (hasAccessKey !== hasSecretKey) fail('OFFHOST_STATIC_CREDENTIAL_PAIR_INCOMPLETE');

  const useEnvAuth = parseBoolean(env.OPSC_OFFHOST_S3_USE_ENV_AUTH, false, 'OFFHOST_ENV_AUTH_BOOLEAN_INVALID');
  if (useEnvAuth && (provider !== 'AWS' || hasAccessKey || hasSecretKey)) {
    fail('OFFHOST_ENV_AUTH_CONFIGURATION_INVALID');
  }
  if (useEnvAuth && sessionToken) fail('OFFHOST_SESSION_TOKEN_WITH_ENV_AUTH_INVALID');
  if (!useEnvAuth && !hasAccessKey) fail('OFFHOST_S3_CREDENTIALS_REQUIRED');
  if (sessionToken && !hasAccessKey && !useEnvAuth) fail('OFFHOST_SESSION_TOKEN_WITHOUT_AUTH');

  const retentionDays = testMode ? parseRetentionDays(env.OPSC_OFFHOST_S3_RETENTION_DAYS || '7') :
    parseRetentionDays(env.OPSC_OFFHOST_S3_RETENTION_DAYS);
  const objectLockMode = String(env.OPSC_OFFHOST_S3_OBJECT_LOCK_MODE || '').toUpperCase();
  if (!testMode && !['GOVERNANCE', 'COMPLIANCE'].includes(objectLockMode)) fail('OFFHOST_OBJECT_LOCK_MODE_REQUIRED');
  if (objectLockMode && !['GOVERNANCE', 'COMPLIANCE'].includes(objectLockMode)) fail('OFFHOST_OBJECT_LOCK_MODE_INVALID');
  if (objectLockMode === 'COMPLIANCE' &&
      env.OPSC_OFFHOST_S3_COMPLIANCE_CONFIRM !== 'I_UNDERSTAND_COMPLIANCE_RETENTION_IS_IRREVERSIBLE') {
    fail('OFFHOST_COMPLIANCE_CONFIRMATION_REQUIRED');
  }

  const prefix = validatePrefix(env.OPSC_OFFHOST_S3_PREFIX || 'opscore');
  let region = String(env.OPSC_OFFHOST_S3_REGION || (provider === 'AWS' ? 'us-east-1' : 'auto'));
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(region)) fail('OFFHOST_REGION_INVALID');
  // B2 signs against the region in its account-specific S3 endpoint. A
  // mismatched region must fail before credentials or objects reach a remote.
  // This validates internal consistency, not account ownership: obtain the
  // endpoint from b2_authorize_account.storageApi.s3ApiUrl, never guess it.
  const b2Host = endpoint && new URL(endpoint).hostname.match(/^s3\.([a-z0-9-]+)\.backblazeb2\.com$/i);
  if (b2Host) {
    const endpointRegion = b2Host[1].toLowerCase();
    if (region === 'auto') region = endpointRegion;
    else if (region !== endpointRegion) fail('OFFHOST_B2_ENDPOINT_REGION_MISMATCH');
  }
  const forcePathStyle = parseBoolean(env.OPSC_OFFHOST_S3_FORCE_PATH_STYLE, provider !== 'AWS', 'OFFHOST_PATH_STYLE_BOOLEAN_INVALID');
  const setAfterUpload = parseBoolean(env.OPSC_OFFHOST_S3_SET_OBJECT_LOCK_AFTER_UPLOAD, false, 'OFFHOST_LOCK_UPLOAD_BOOLEAN_INVALID');
  if (testMode && objectLockMode) fail('OFFHOST_TEST_MODE_CANNOT_SET_OBJECT_LOCK');
  if (testMode && setAfterUpload) fail('OFFHOST_TEST_MODE_CANNOT_SET_OBJECT_LOCK');

  return {
    bucket,
    endpoint,
    provider,
    prefix,
    region,
    retentionDays,
    objectLockMode,
    useEnvAuth,
    accessKeyId,
    secretAccessKey,
    sessionToken,
    forcePathStyle,
    setAfterUpload,
    testMode
  };
}

function buildRemotePath(config, filePath, date = new Date()) {
  const basename = path.basename(filePath);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/.test(basename) || basename.startsWith('.')) {
    fail('OFFHOST_ARTIFACT_NAME_INVALID');
  }
  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const parts = [config.bucket];
  if (config.prefix) parts.push(config.prefix);
  parts.push(year, month, basename);
  return REMOTE_NAME + ':' + parts.join('/');
}

function normalizeMetadata(input) {
  const normalized = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return normalized;
  for (const [key, value] of Object.entries(input)) {
    const cleanKey = key.toLowerCase().replace(/^x-amz-meta-/, '').replace(/[_\s]+/g, '-');
    normalized[cleanKey] = String(value);
  }
  return normalized;
}

function parseRemoteStat(output) {
  let parsed;
  try { parsed = JSON.parse(String(output || '')); } catch { fail('OFFHOST_REMOTE_STAT_INVALID'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail('OFFHOST_REMOTE_STAT_INVALID');
  return {
    size: Number(parsed.Size ?? parsed.size),
    metadata: normalizeMetadata(parsed.Metadata || parsed.metadata)
  };
}

function verifyObjectLock(metadata, expectedMode, startedAt, retentionDays) {
  const mode = String(metadata['object-lock-mode'] || '').toUpperCase();
  const untilRaw = metadata['object-lock-retain-until-date'] || '';
  const until = Date.parse(untilRaw);
  if (mode !== expectedMode || !Number.isFinite(until)) fail('OFFHOST_OBJECT_LOCK_READBACK_FAILED');
  const minimum = startedAt + retentionDays * DAY_MS - LOCK_CLOCK_TOLERANCE_MS;
  if (until < minimum) fail('OFFHOST_OBJECT_LOCK_RETENTION_TOO_SHORT');
  return new Date(until).toISOString();
}

function verifyObjectLockNotExpired(metadata, expectedMode, now = Date.now()) {
  const mode = String(metadata['object-lock-mode'] || '').toUpperCase();
  const untilRaw = metadata['object-lock-retain-until-date'] || '';
  const until = Date.parse(untilRaw);
  if (mode !== expectedMode || !Number.isFinite(until)) fail('OFFHOST_OBJECT_LOCK_READBACK_FAILED');
  if (until <= now) fail('OFFHOST_OBJECT_LOCK_RETENTION_EXPIRED');
  return new Date(until).toISOString();
}

function computeSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const input = fs.createReadStream(filePath);
    input.on('error', reject);
    input.on('data', chunk => hash.update(chunk));
    input.on('end', () => resolve(hash.digest('hex')));
  });
}

async function assertArtifact(filePath) {
  let before;
  try { before = await fs.promises.lstat(filePath); } catch { fail('OFFHOST_ARTIFACT_UNREADABLE'); }
  if (!before.isFile() || before.isSymbolicLink() || before.size <= 0) fail('OFFHOST_ARTIFACT_INVALID');
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const after = await handle.stat();
    if (!after.isFile() || after.size !== before.size || after.ino !== before.ino || after.dev !== before.dev) {
      fail('OFFHOST_ARTIFACT_CHANGED');
    }
    return { size: after.size, inode: after.ino, device: after.dev };
  } finally {
    await handle.close();
  }
}

function redact(text, secrets) {
  let output = String(text || '');
  for (const secret of secrets) {
    if (secret) output = output.split(secret).join('[REDACTED]');
  }
  return output;
}

function runProcess(binary, args, env, timeoutMs, secrets = []) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(binary, args, { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    } catch {
      reject(new Error('OFFHOST_RCLONE_START_FAILED'));
      return;
    }
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timedOut = false;
    let killTimer;
    const append = (current, chunk) => (current + chunk.toString('utf8')).slice(-65536);
    child.stdout.on('data', chunk => { stdout = append(stdout, chunk); });
    child.stderr.on('data', chunk => { stderr = append(stderr, chunk); });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      killTimer = setTimeout(() => child.kill('SIGKILL'), 5000);
      if (typeof killTimer.unref === 'function') killTimer.unref();
    }, timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();
    child.once('error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      reject(new Error('OFFHOST_RCLONE_START_FAILED'));
    });
    child.once('close', code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      if (timedOut) {
        reject(new Error('OFFHOST_RCLONE_COMMAND_TIMEOUT'));
        return;
      }
      const result = {
        code,
        stdout: redact(stdout, secrets),
        stderr: redact(stderr, secrets)
      };
      if (code !== 0) {
        const safeArgs = args.map(argument => redact(argument, secrets)).join(' ').slice(0, 1200);
        const summary = result.stderr.replace(/[\r\n]+/g, ' ').slice(0, 800);
        reject(new Error('OFFHOST_RCLONE_COMMAND_FAILED:' + String(code) + ':args=' + safeArgs + ':stderr=' + summary));
      } else {
        resolve(result);
      }
    });
  });
}

function copyAllowedAwsEnvironment(source, target) {
  const allowed = [
    'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN',
    'AWS_SECURITY_TOKEN', 'AWS_ROLE_ARN', 'AWS_WEB_IDENTITY_TOKEN_FILE',
    'AWS_ROLE_SESSION_NAME', 'AWS_REGION', 'AWS_DEFAULT_REGION',
    'AWS_SHARED_CREDENTIALS_FILE', 'AWS_CONFIG_FILE', 'AWS_PROFILE',
    'AWS_CONTAINER_CREDENTIALS_FULL_URI', 'AWS_CONTAINER_CREDENTIALS_RELATIVE_URI',
    'AWS_CONTAINER_AUTHORIZATION_TOKEN', 'AWS_EC2_METADATA_DISABLED',
    'AWS_STS_REGIONAL_ENDPOINTS'
  ];
  for (const name of allowed) if (source[name]) target[name] = source[name];
}

async function uploadEncryptedBackup(filePath, options = {}) {
  const env = options.env || process.env;
  const run = options.runCommand || runProcess;
  const config = validateConfig(env);
  const schemaVersion = resolveBackupSchemaVersion(options.schemaVersion || env.OPSC_OFFHOST_BACKUP_SCHEMA);
  const fileInfo = await assertArtifact(filePath);
  const initialHash = await computeSha256(filePath);
  const binary = env.OPSC_RCLONE_BIN || 'rclone';
  const timeoutRaw = Number(env.OPSC_OFFHOST_S3_COMMAND_TIMEOUT_MS || 86400000);
  if (!Number.isInteger(timeoutRaw) || timeoutRaw < 120000 || timeoutRaw > 172800000) {
    fail('OFFHOST_COMMAND_TIMEOUT_INVALID');
  }

  const workspace = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'opscore-offhost-s3-'));
  try {
    await fs.promises.chmod(workspace, 0o700);
  const configPath = path.join(workspace, 'rclone.conf');
  const configBody = buildConfigFile(config);
  await fs.promises.writeFile(configPath, configBody, { mode: 0o600, flag: 'wx' });
  await fs.promises.chmod(configPath, 0o600);

  const childEnv = {
    PATH: env.PATH || '/usr/local/bin:/usr/bin:/bin',
    HOME: env.HOME || workspace,
    TMPDIR: workspace,
    RCLONE_CONFIG: configPath
  };
  const secretValues = [];
  if (config.useEnvAuth) {
    copyAllowedAwsEnvironment(env, childEnv);
    secretValues.push(env.AWS_ACCESS_KEY_ID, env.AWS_SECRET_ACCESS_KEY, env.AWS_SESSION_TOKEN);
  } else {
    childEnv.RCLONE_CONFIG_OPSCORE_ACCESS_KEY_ID = config.accessKeyId;
    childEnv.RCLONE_CONFIG_OPSCORE_SECRET_ACCESS_KEY = config.secretAccessKey;
    if (config.sessionToken) childEnv.RCLONE_CONFIG_OPSCORE_SESSION_TOKEN = config.sessionToken;
    secretValues.push(config.accessKeyId, config.secretAccessKey, config.sessionToken);
  }

    const version = await run(binary, ['--config', configPath, 'version'], childEnv, Math.min(timeoutRaw, 120000), secretValues);
    const parsedVersion = parseRcloneVersion(version.stdout);
    if (!isVersionSupported(parsedVersion)) fail('OFFHOST_RCLONE_VERSION_UNSUPPORTED');

    const remoteObject = buildRemotePath(config, filePath, options.now || new Date());
    const startedAt = Date.now();
    if (!config.testMode) {
      const bucketStatus = await run(
        binary,
        ['--config', configPath, 'backend', 'versioning', REMOTE_NAME + ':' + config.bucket],
        childEnv,
        Math.min(timeoutRaw, 120000),
        secretValues
      );
      if (!/\benabled\b/i.test(bucketStatus.stdout) || /\bsuspended\b/i.test(bucketStatus.stdout)) {
        fail('OFFHOST_BUCKET_VERSIONING_NOT_ENABLED');
      }
    } else {
      await run(binary, ['--config', configPath, 'mkdir', REMOTE_NAME + ':' + config.bucket],
        childEnv, Math.min(timeoutRaw, 120000), secretValues);
    }

    const uploadArgs = [
      '--config', configPath, 'copyto', filePath, remoteObject,
      '--immutable',
      '--metadata-set', 'opscore-sha256=' + initialHash,
      '--metadata-set', 'opscore-backup-schema=' + schemaVersion,
      '--stats', '0'
    ];
    if (!config.testMode) {
      // The versioning probe above already proved the bucket exists and is visible
      // to this key. Backblaze B2 denies HeadBucket/CreateBucket to bucket-scoped
      // keys, so rclone's own existence check turns a valid upload into 403
      // AccessDenied: not entitled. Skip the redundant check.
      uploadArgs.push('--s3-no-check-bucket');
      uploadArgs.push('--s3-object-lock-mode', config.objectLockMode);
      uploadArgs.push('--s3-object-lock-retain-until-date', String(config.retentionDays) + 'd');
      if (config.setAfterUpload) uploadArgs.push('--s3-object-lock-set-after-upload');
    }
    await run(binary, uploadArgs, childEnv, timeoutRaw, secretValues);

    const statResult = await run(
      binary,
      ['--config', configPath, 'lsjson', '--stat', '--metadata', remoteObject],
      childEnv,
      Math.min(timeoutRaw, 120000),
      secretValues
    );
    const stat = parseRemoteStat(statResult.stdout);
    if (stat.size !== fileInfo.size) fail('OFFHOST_REMOTE_SIZE_MISMATCH');
    if (!config.testMode) {
      // Backblaze B2 does not round-trip S3 user metadata (x-amz-meta-*) on every
      // object, so an absent key is not evidence of a bad upload. A key that IS
      // returned must still match exactly. Content integrity is proven by the
      // rclone check --download below, which re-reads the stored object and
      // compares its bytes with the local artifact.
      if (stat.metadata['opscore-sha256'] && stat.metadata['opscore-sha256'] !== initialHash) {
        fail('OFFHOST_REMOTE_SHA256_METADATA_MISMATCH');
      }
      if (stat.metadata['opscore-backup-schema'] && stat.metadata['opscore-backup-schema'] !== schemaVersion) {
        fail('OFFHOST_REMOTE_SCHEMA_METADATA_MISMATCH');
      }
    } else {
      // The loopback rclone serve s3 fixture does not expose x-amz-meta-* in
      // lsjson on every supported build. If it does return those fields, reject
      // a mismatch; otherwise the E2E restore supplies the source SHA separately.
      if (stat.metadata['opscore-sha256'] && stat.metadata['opscore-sha256'] !== initialHash) {
        fail('OFFHOST_TEST_REMOTE_SHA256_METADATA_MISMATCH');
      }
      if (stat.metadata['opscore-backup-schema'] && stat.metadata['opscore-backup-schema'] !== schemaVersion) {
        fail('OFFHOST_TEST_REMOTE_SCHEMA_METADATA_MISMATCH');
      }
    }
    const lockUntil = config.testMode ? null :
      verifyObjectLock(stat.metadata, config.objectLockMode, startedAt, config.retentionDays);

    const remoteDirectory = remoteObject.slice(0, remoteObject.lastIndexOf('/'));
    const artifactName = path.basename(filePath);
    await run(binary, [
      '--config', configPath, 'check', path.dirname(filePath), remoteDirectory,
      '--download', '--one-way', '--checkers', '1',
      '--include', '/' + artifactName
    ], childEnv, timeoutRaw, secretValues);

    const finalHash = await computeSha256(filePath);
    const finalInfo = await assertArtifact(filePath);
    if (finalHash !== initialHash || finalInfo.size !== fileInfo.size ||
        finalInfo.inode !== fileInfo.inode || finalInfo.device !== fileInfo.device) {
      fail('OFFHOST_ARTIFACT_CHANGED_DURING_UPLOAD');
    }

    return {
      status: 'PASS',
      provider: config.provider,
      bucket: config.bucket,
      objectKey: remoteObject.slice(REMOTE_NAME.length + 1 + config.bucket.length + 1),
      bytes: finalInfo.size,
      sha256: finalHash,
      schemaVersion,
      encryption: 'AES-256-GCM (pre-encrypted artifact)',
      versioning: config.testMode ? 'NOT_TESTED_LOCAL_PROTOCOL_ONLY' : 'ENABLED',
      objectLock: config.testMode ? 'NOT_TESTED_LOCAL_PROTOCOL_ONLY' : config.objectLockMode,
      retainUntil: lockUntil,
      remoteReadback: 'PASS',
      qualification: config.testMode ? 'LOCAL_S3_PROTOCOL_ONLY' : 'EXTERNAL_PROVIDER'
    };
  } finally {
    await fs.promises.rm(workspace, { recursive: true, force: true });
  }
}


function parseRemoteObjectLocator(locator, config) {
  let parsed;
  try { parsed = new URL(String(locator || '')); } catch { fail('OFFHOST_REMOTE_OBJECT_LOCATOR_INVALID'); }
  if (parsed.protocol !== 's3:' || parsed.hostname !== config.bucket ||
      parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash) {
    fail('OFFHOST_REMOTE_OBJECT_LOCATOR_INVALID');
  }
  let key;
  try { key = decodeURIComponent(parsed.pathname.replace(/^\/+/, '')); }
  catch { fail('OFFHOST_REMOTE_OBJECT_LOCATOR_INVALID'); }
  const parts = key.split('/');
  if (!key || parts.some(part => !part || part === '.' || part === '..' ||
      !/^[A-Za-z0-9._-]+$/.test(part))) {
    fail('OFFHOST_REMOTE_OBJECT_KEY_INVALID');
  }
  if (config.prefix && !(key === config.prefix || key.startsWith(config.prefix + '/'))) {
    fail('OFFHOST_REMOTE_OBJECT_OUTSIDE_CONFIGURED_PREFIX');
  }
  if (!parts[parts.length - 1].endsWith('.bundle.aesgcm')) {
    fail('OFFHOST_REMOTE_OBJECT_FORMAT_INVALID');
  }
  return {
    key,
    remoteObject: REMOTE_NAME + ':' + config.bucket + '/' + key,
    basename: parts[parts.length - 1],
    remoteDirectory: REMOTE_NAME + ':' + config.bucket + '/' + parts.slice(0, -1).join('/')
  };
}

async function downloadEncryptedBackup(locator, options = {}) {
  const env = options.env || process.env;
  const run = options.runCommand || runProcess;
  const config = validateConfig(env);
  const schemaVersion = resolveBackupSchemaVersion(options.schemaVersion || env.OPSC_OFFHOST_BACKUP_SCHEMA ||
    'opscore.self-hosted-backup-bundle.v1');
  const outputFile = options.outputFile;
  if (!outputFile || typeof outputFile !== 'string') fail('OFFHOST_DOWNLOAD_OUTPUT_REQUIRED');
  const remote = parseRemoteObjectLocator(locator, config);
  const binary = env.OPSC_RCLONE_BIN || 'rclone';
  const timeoutRaw = Number(env.OPSC_OFFHOST_S3_COMMAND_TIMEOUT_MS || 86400000);
  if (!Number.isInteger(timeoutRaw) || timeoutRaw < 120000 || timeoutRaw > 172800000) {
    fail('OFFHOST_COMMAND_TIMEOUT_INVALID');
  }
  let outputExists = false;
  try { await fs.promises.lstat(outputFile); outputExists = true; } catch {}
  if (outputExists) fail('OFFHOST_DOWNLOAD_OUTPUT_ALREADY_EXISTS');

  const workspace = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'opscore-offhost-download-'));
  try {
    await fs.promises.chmod(workspace, 0o700);
    const configPath = path.join(workspace, 'rclone.conf');
    const configBody = buildConfigFile(config);
    await fs.promises.writeFile(configPath, configBody, { mode: 0o600, flag: 'wx' });
    await fs.promises.chmod(configPath, 0o600);

    const childEnv = {
      PATH: env.PATH || '/usr/local/bin:/usr/bin:/bin',
      HOME: env.HOME || workspace,
      TMPDIR: workspace,
      RCLONE_CONFIG: configPath
    };
    const secretValues = [];
    if (config.useEnvAuth) {
      copyAllowedAwsEnvironment(env, childEnv);
      secretValues.push(env.AWS_ACCESS_KEY_ID, env.AWS_SECRET_ACCESS_KEY,
        env.AWS_SESSION_TOKEN, env.AWS_CONTAINER_AUTHORIZATION_TOKEN);
    } else {
      childEnv.RCLONE_CONFIG_OPSCORE_ACCESS_KEY_ID = config.accessKeyId;
      childEnv.RCLONE_CONFIG_OPSCORE_SECRET_ACCESS_KEY = config.secretAccessKey;
      if (config.sessionToken) childEnv.RCLONE_CONFIG_OPSCORE_SESSION_TOKEN = config.sessionToken;
      secretValues.push(config.accessKeyId, config.secretAccessKey, config.sessionToken);
    }

    const versionResult = await run(binary, ['--config', configPath, 'version'],
      childEnv, Math.min(timeoutRaw, 120000), secretValues);
    const parsedVersion = parseRcloneVersion(versionResult.stdout);
    if (!isVersionSupported(parsedVersion)) fail('OFFHOST_RCLONE_VERSION_UNSUPPORTED');

    if (!config.testMode) {
      const bucketStatus = await run(
        binary,
        ['--config', configPath, 'backend', 'versioning', REMOTE_NAME + ':' + config.bucket],
        childEnv,
        Math.min(timeoutRaw, 120000),
        secretValues
      );
      if (!/\benabled\b/i.test(bucketStatus.stdout) || /\bsuspended\b/i.test(bucketStatus.stdout)) {
        fail('OFFHOST_BUCKET_VERSIONING_NOT_ENABLED');
      }
    }

    const statResult = await run(binary,
      ['--config', configPath, 'lsjson', '--stat', '--metadata', remote.remoteObject],
      childEnv, Math.min(timeoutRaw, 120000), secretValues);
    const stat = parseRemoteStat(statResult.stdout);
    if (!Number.isSafeInteger(stat.size) || stat.size < 1) fail('OFFHOST_REMOTE_SIZE_INVALID');
    const expectedDownloadSha256 = String(options.expectedSha256 || env.OPSC_OFFHOST_EXPECTED_DOWNLOAD_SHA256 || '');
    if (config.testMode) {
      if (!/^[a-f0-9]{64}$/.test(expectedDownloadSha256)) {
        fail('OFFHOST_TEST_EXPECTED_DOWNLOAD_SHA256_REQUIRED');
      }
      if (stat.metadata['opscore-sha256'] && stat.metadata['opscore-sha256'] !== expectedDownloadSha256) {
        fail('OFFHOST_TEST_REMOTE_SHA256_METADATA_MISMATCH');
      }
      if (stat.metadata['opscore-backup-schema'] && stat.metadata['opscore-backup-schema'] !== schemaVersion) {
        fail('OFFHOST_TEST_REMOTE_SCHEMA_METADATA_MISMATCH');
      }
    } else {
      // Same provider rule as the upload path: Backblaze B2 does not always
      // return S3 user metadata, so the expected digest supplied by the caller
      // is the source of truth and the downloaded object is hashed locally.
      // A metadata value that IS returned must still match it exactly.
      if (!/^[a-f0-9]{64}$/.test(expectedDownloadSha256)) {
        fail('OFFHOST_EXPECTED_DOWNLOAD_SHA256_REQUIRED');
      }
      if (stat.metadata['opscore-sha256'] && stat.metadata['opscore-sha256'] !== expectedDownloadSha256) {
        fail('OFFHOST_REMOTE_SHA256_METADATA_MISMATCH');
      }
      if (stat.metadata['opscore-backup-schema'] && stat.metadata['opscore-backup-schema'] !== schemaVersion) {
        fail('OFFHOST_REMOTE_SCHEMA_METADATA_MISMATCH');
      }
    }
    const lockUntil = config.testMode ? null :
      verifyObjectLockNotExpired(stat.metadata, config.objectLockMode, Date.now());

    await run(binary, ['--config', configPath, 'copyto', remote.remoteObject, outputFile, '--stats', '0'],
      childEnv, timeoutRaw, secretValues);
    await fs.promises.chmod(outputFile, 0o600);
    const downloadedInfo = await assertArtifact(outputFile);
    if (downloadedInfo.size !== stat.size) fail('OFFHOST_DOWNLOAD_SIZE_MISMATCH');
    const downloadedHash = await computeSha256(outputFile);
    if (downloadedHash !== expectedDownloadSha256) fail('OFFHOST_DOWNLOAD_SHA256_MISMATCH');

    const outputDirectory = path.dirname(outputFile);
    await run(binary, [
      '--config', configPath, 'check', outputDirectory, remote.remoteDirectory,
      '--download', '--one-way', '--checkers', '1',
      '--include', '/' + remote.basename
    ], childEnv, timeoutRaw, secretValues);

    const finalInfo = await assertArtifact(outputFile);
    const finalHash = await computeSha256(outputFile);
    if (finalHash !== downloadedHash || finalInfo.size !== downloadedInfo.size ||
        finalInfo.inode !== downloadedInfo.inode || finalInfo.device !== downloadedInfo.device) {
      fail('OFFHOST_DOWNLOAD_ARTIFACT_CHANGED');
    }

    return {
      status: 'PASS',
      provider: config.provider,
      bucket: config.bucket,
      objectKey: remote.key,
      bytes: finalInfo.size,
      sha256: finalHash,
      schemaVersion,
      encryption: 'AES-256-GCM (authenticated paired bundle)',
      versioning: config.testMode ? 'NOT_TESTED_LOCAL_PROTOCOL_ONLY' : 'ENABLED',
      objectLock: config.testMode ? 'NOT_TESTED_LOCAL_PROTOCOL_ONLY' : config.objectLockMode,
      retainUntil: lockUntil,
      remoteReadback: 'PASS',
      qualification: config.testMode ? 'LOCAL_S3_PROTOCOL_ONLY' : 'EXTERNAL_PROVIDER'
    };
  } catch (error) {
    await fs.promises.rm(outputFile, { force: true }).catch(() => {});
    throw error;
  } finally {
    await fs.promises.rm(workspace, { recursive: true, force: true });
  }
}

async function main() {
  const filePath = process.argv[2];
  if (!filePath) fail('OFFHOST_ARTIFACT_PATH_REQUIRED');
  const result = await uploadEncryptedBackup(path.resolve(filePath));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(JSON.stringify({
      status: 'FAIL',
      code: String(error && error.message || 'OFFHOST_BACKUP_FAILED').split(':')[0]
    }) + '\n');
    process.exitCode = 1;
  });
}

module.exports = {
  buildConfigFile,
  buildRemotePath,
  isLoopbackHost,
  isVersionSupported,
  normalizeMetadata,
  parseRemoteStat,
  parseRetentionDays,
  resolveBackupSchemaVersion,
  parseRcloneVersion,
  uploadEncryptedBackup,
  downloadEncryptedBackup,
  parseRemoteObjectLocator,
  validateBucket,
  validateConfig,
  parseBoolean,
  validatePrefix,
  verifyObjectLock,
  verifyObjectLockNotExpired
};
