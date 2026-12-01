'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { uploadEncryptedBackup } = require('./offhost-backup-s3');

function reservePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(error => error ? reject(error) : resolve(address.port));
    });
  });
}

function waitForPort(port, child, timeoutMs = 15000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tryConnect = () => {
      if (child.exitCode !== null) {
        reject(new Error('LOCAL_S3_SERVER_EXITED'));
        return;
      }
      const socket = net.connect({ host: '127.0.0.1', port });
      socket.once('connect', () => {
        socket.destroy();
        resolve();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() - started >= timeoutMs) {
          reject(new Error('LOCAL_S3_SERVER_START_TIMEOUT'));
          return;
        }
        setTimeout(tryConnect, 100);
      });
    };
    tryConnect();
  });
}

async function main() {
  const binary = process.env.OPSC_RCLONE_BIN || 'rclone';
  const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'opscore-rclone-s3-server-'));
  const artifactDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'opscore-rclone-s3-artifact-'));
  const artifact = path.join(artifactDir, 'opscore-local-protocol.pgdump.aesgcm');
  await fs.promises.writeFile(artifact, Buffer.concat([
    Buffer.from('OPSCORE-BACKUP-AESGCM-V1\n', 'utf8'),
    Buffer.from('local S3 protocol acceptance payload; not production backup data')
  ]), { mode: 0o600 });

  const port = await reservePort();
  const accessKey = 'OpsCoreLocalTestAccessKey';
  const secretKey = 'OpsCoreLocalTestSecretKeyOnly';
  const server = spawn(binary, [
    'serve', 's3',
    '--addr', '127.0.0.1:' + String(port),
    '--auth-key', accessKey + ',' + secretKey,
    '--vfs-cache-mode', 'off',
    root
  ], {
    env: { ...process.env, RCLONE_LOG_LEVEL: 'ERROR' },
    stdio: ['ignore', 'ignore', 'pipe']
  });
  let serverError = '';
  server.stderr.on('data', chunk => {
    if (serverError.length < 12000) serverError += chunk.toString('utf8');
  });

  const names = [
    'NODE_ENV',
    'OPSC_RCLONE_BIN',
    'OPSC_OFFHOST_TEST_ALLOW_NONLOCKED',
    'OPSC_OFFHOST_S3_PROVIDER',
    'OPSC_OFFHOST_S3_ENDPOINT',
    'OPSC_OFFHOST_S3_BUCKET',
    'OPSC_OFFHOST_S3_ACCESS_KEY_ID',
    'OPSC_OFFHOST_S3_SECRET_ACCESS_KEY',
    'OPSC_OFFHOST_S3_PREFIX',
    'OPSC_OFFHOST_S3_RETENTION_DAYS'
  ];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  try {
    await waitForPort(port, server);
    process.env.NODE_ENV = 'test';
    process.env.OPSC_RCLONE_BIN = binary;
    process.env.OPSC_OFFHOST_TEST_ALLOW_NONLOCKED = '1';
    process.env.OPSC_OFFHOST_S3_PROVIDER = 'Rclone';
    process.env.OPSC_OFFHOST_S3_ENDPOINT = 'http://127.0.0.1:' + String(port);
    process.env.OPSC_OFFHOST_S3_BUCKET = 'opscore-acceptance';
    process.env.OPSC_OFFHOST_S3_ACCESS_KEY_ID = accessKey;
    process.env.OPSC_OFFHOST_S3_SECRET_ACCESS_KEY = secretKey;
    process.env.OPSC_OFFHOST_S3_PREFIX = 'protocol-check';
    process.env.OPSC_OFFHOST_S3_RETENTION_DAYS = '7';

    const result = await uploadEncryptedBackup(artifact);
    assert.equal(result.status, 'PASS');
    assert.equal(result.remoteReadback, 'PASS');
    assert.equal(result.qualification, 'LOCAL_S3_PROTOCOL_ONLY');
    assert.equal(result.versioning, 'NOT_TESTED_LOCAL_PROTOCOL_ONLY');
    assert.equal(result.objectLock, 'NOT_TESTED_LOCAL_PROTOCOL_ONLY');
    process.stdout.write(JSON.stringify({
      status: 'PASS',
      qualification: 'LOCAL_S3_PROTOCOL_ONLY',
      server: 'rclone serve s3 loopback',
      remoteReadback: result.remoteReadback,
      bytes: result.bytes,
      sha256: result.sha256,
      objectLock: 'NOT_TESTED',
      bucketVersioning: 'NOT_TESTED',
      externalProviderAcceptance: false
    }, null, 2) + '\n');
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
    server.kill('SIGTERM');
    await new Promise(resolve => {
      if (server.exitCode !== null) return resolve();
      const timer = setTimeout(() => {
        server.kill('SIGKILL');
        resolve();
      }, 5000);
      server.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    await fs.promises.rm(root, { recursive: true, force: true });
    await fs.promises.rm(artifactDir, { recursive: true, force: true });
  }
}

main().catch(error => {
  const redact = value => String(value || '')
    .split('OpsCoreLocalTestAccessKey').join('[REDACTED]')
    .split('OpsCoreLocalTestSecretKeyOnly').join('[REDACTED]');
  process.stderr.write(JSON.stringify({
    status: 'FAIL',
    code: String(error && error.message || 'LOCAL_S3_PROTOCOL_ACCEPTANCE_FAILED').split(':')[0],
    detail: redact(error && error.message).slice(0, 1200)
  }) + '\n');
  process.exitCode = 1;
});
