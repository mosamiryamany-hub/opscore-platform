'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const { safeError, safeLogPayload } = require('../src/egress-guard');
const { redactSensitive, redactString } = require('../src/observability');

const backendRoot = path.resolve(__dirname, '..');
const workspace = path.resolve(backendRoot, '..');

function requiredReportPath() {
  const value = String(process.env.OPSC_SECRET_CANARY_REPORT_PATH || '').trim();
  if (!value) throw new Error('OPSC_SECRET_CANARY_REPORT_PATH_REQUIRED');
  return path.resolve(value);
}
async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}
function containsCanary(text, canaries) {
  const value = Buffer.isBuffer(text) ? text.toString('utf8') : String(text || '');
  return canaries.some(secret => secret && value.includes(secret));
}
function scanFiles(roots, canaries) {
  const findings = [];
  const scanErrors = [];
  let filesScanned = 0;
  const visited = new Set();
  const allowed = /\.(?:json|log|txt|out|err|xml|sha256|zip)$/i;
  function scanBuffer(buffer, file) {
    filesScanned++;
    if (containsCanary(buffer, canaries)) findings.push({ path: file, reason: 'SYNTHETIC_CANARY_FOUND' });
  }
  function walk(target) {
    if (!target || visited.has(target) || !fs.existsSync(target)) return;
    visited.add(target);
    let stat;
    try { stat = fs.statSync(target); } catch (error) { scanErrors.push({ path: target, reason: 'STAT_FAILED' }); return; }
    if (stat.isDirectory()) {
      let entries = [];
      try { entries = fs.readdirSync(target, { withFileTypes: true }); } catch (error) { scanErrors.push({ path: target, reason: 'DIRECTORY_READ_FAILED' }); return; }
      for (const entry of entries) {
        if (entry.isDirectory() && ['.git', 'node_modules', '.expo', 'vendor'].includes(entry.name)) continue;
        walk(path.join(target, entry.name));
      }
      return;
    }
    if (!stat.isFile() || !allowed.test(target)) return;
    if (stat.size > 32 * 1024 * 1024) {
      scanErrors.push({ path: target, reason: 'FILE_TOO_LARGE_TO_SCAN' });
      return;
    }
    let buffer;
    try { buffer = fs.readFileSync(target); } catch (error) { scanErrors.push({ path: target, reason: 'FILE_READ_FAILED' }); return; }
    if (target.toLowerCase().endsWith('.zip')) {
      const list = spawnSync('unzip', ['-Z1', target], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
      if (list.error || list.status !== 0) {
        scanErrors.push({ path: target, reason: 'ZIP_DIRECTORY_SCAN_FAILED' });
        return;
      }
      for (const name of list.stdout.split(/\r?\n/).filter(Boolean)) {
        const item = spawnSync('unzip', ['-p', target, name], { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 });
        if (item.error || item.status !== 0) {
          scanErrors.push({ path: target + '!' + name, reason: 'ZIP_ENTRY_SCAN_FAILED' });
          continue;
        }
        scanBuffer(item.stdout, target + '!' + name);
      }
      return;
    }
    scanBuffer(buffer, target);
  }
  for (const root of roots.filter(Boolean)) walk(path.resolve(root));
  return { filesScanned, findings, scanErrors };
}
function restoreEnv(previous) {
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
async function waitForHealth(base, child, timeoutMs = 30000) {
  const started = Date.now();
  let lastError = 'not-ready';
  while (Date.now() - started < timeoutMs) {
    if (child.exitCode !== null) throw new Error('CANARY_HTTP_SERVER_EXITED:' + child.exitCode);
    try {
      const response = await fetch(base + '/api/health', { signal: AbortSignal.timeout(1200) });
      if (response.ok) return;
      lastError = 'HTTP_' + response.status;
    } catch (error) {
      lastError = String(error && error.code || error && error.name || 'FETCH_FAILED');
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('CANARY_HTTP_SERVER_NOT_READY:' + lastError);
}
async function main() {
  const reportPath = requiredReportPath();
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-secret-canary-'));
  const marker = 'OPSC_SYNTHETIC_CANARY_' + crypto.randomBytes(8).toString('hex').toUpperCase() + '_';
  const hmacCanary = crypto.randomBytes(32).toString('hex');
  const backupCanary = crypto.randomBytes(32).toString('base64');
  const canaries = [hmacCanary, backupCanary];
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  const previous = {
    OPSC_TENANT_CONTEXT_HMAC_KEY: process.env.OPSC_TENANT_CONTEXT_HMAC_KEY,
    OPSC_BACKUP_ENCRYPTION_KEY: process.env.OPSC_BACKUP_ENCRYPTION_KEY
  };
  const env = {
    ...process.env,
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: String(port),
    PUBLIC_ORIGIN: base,
    DATABASE_ENGINE: 'sqlite',
    SQLITE_PATH: path.join(work, 'canary.sqlite'),
    AUTH_MODE: 'local',
    OPSC_TENANT_CONTEXT_HMAC_KEY: hmacCanary,
    OPSC_TENANT_CONTEXT_KEY_ID: 'synthetic-canary-key',
    OPSC_BACKUP_ENCRYPTION_KEY: backupCanary,
    OPSC_TEST_SCRYPT_N: '32768'
  };
  // Exercise the parent-process redactors with the same synthetic values passed to child processes.
  // Restore the caller environment in finally; never read or modify production credentials.
  process.env.OPSC_TENANT_CONTEXT_HMAC_KEY = hmacCanary;
  process.env.OPSC_BACKUP_ENCRYPTION_KEY = backupCanary;
  const captured = [];
  let child = null;
  const responses = [];
  const checks = {
    sourceValueRedaction: 'NOT_RUN',
    observabilityErrorRedaction: 'NOT_RUN',
    structuredLogRedaction: 'NOT_RUN',
    backupCliErrorRedaction: 'NOT_RUN',
    apiErrorRedaction: 'NOT_RUN',
    serverLogRedaction: 'NOT_RUN',
    artifactScanNegativeControl: 'NOT_RUN',
    artifactScan: 'NOT_RUN'
  };
  try {
    const directPayload = JSON.stringify(safeLogPayload({
      field: 'api diagnostic ' + hmacCanary,
      nested: { detail: 'backup diagnostic ' + backupCanary }
    }));
    const observedError = JSON.stringify(redactSensitive(new Error('synthetic diagnostic ' + hmacCanary + ' / ' + backupCanary)));
    const plainText = redactString('raw diagnostic ' + hmacCanary + ' / ' + backupCanary);
    const safe = JSON.stringify(safeError(new Error('synthetic diagnostic ' + hmacCanary + ' / ' + backupCanary)));
    if ([directPayload, observedError, plainText, safe].some(value => containsCanary(value, canaries))) {
      throw new Error('KNOWN_SECRET_VALUE_REDACTION_FAILED');
    }
    checks.sourceValueRedaction = 'PASS';
    checks.observabilityErrorRedaction = 'PASS';
    checks.structuredLogRedaction = 'PASS';

    const logger = spawnSync(process.execPath, ['-e',
      "const { warn } = require('./src/observability'); warn('synthetic_secret_canary_probe', { error: new Error('diagnostic=' + process.env.OPSC_TENANT_CONTEXT_HMAC_KEY + '|' + process.env.OPSC_BACKUP_ENCRYPTION_KEY), detail: 'value=' + process.env.OPSC_TENANT_CONTEXT_HMAC_KEY });"
    ], { cwd: backendRoot, env, encoding: 'utf8', timeout: 10000 });
    if (logger.error || logger.status !== 0 || containsCanary(logger.stdout + logger.stderr, canaries)) {
      throw new Error('SYNTHETIC_LOG_CANARY_LEAK_OR_LOGGER_FAILED');
    }
    captured.push(logger.stdout || '', logger.stderr || '');

    const backup = spawnSync(process.execPath, ['scripts/backup-postgres-encrypted.js'], {
      cwd: backendRoot,
      env: { ...env, OPSC_BACKUP_DATABASE_URL: 'postgresql://synthetic:synthetic@127.0.0.1:1/opscore' },
      encoding: 'utf8',
      timeout: 10000
    });
    if (backup.status === 0 || containsCanary(backup.stdout + backup.stderr, canaries)) {
      throw new Error('BACKUP_CLI_CANARY_LEAK_OR_NEGATIVE_CONTROL_FAILED');
    }
    const backupLines = String(backup.stderr || '').trim().split(/\r?\n/).filter(Boolean);
    let backupFailure = null;
    try { backupFailure = JSON.parse(backupLines[backupLines.length - 1] || 'null'); } catch { /* rejected below */ }
    if (!backupFailure || backupFailure.status !== 'FAIL' || typeof backupFailure.code !== 'string' || !backupFailure.code.startsWith('BACKUP_')) {
      throw new Error('BACKUP_CLI_FAILURE_CONTRACT_INVALID');
    }
    captured.push(backup.stdout || '', backup.stderr || '');
    checks.backupCliErrorRedaction = 'PASS';

    child = spawn(process.execPath, ['src/server.js'], {
      cwd: backendRoot,
      env,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    child.stdout.on('data', chunk => captured.push(chunk.toString('utf8')));
    child.stderr.on('data', chunk => captured.push(chunk.toString('utf8')));
    await waitForHealth(base, child);

    async function probe(pathname, options = {}) {
      const response = await fetch(base + pathname, {
        ...options,
        signal: AbortSignal.timeout(5000)
      });
      const body = await response.text();
      responses.push({ path: pathname, status: response.status, body });
      return { status: response.status, body };
    }
    const unauthenticated = await probe('/api/v1/sessions');
    if (![401, 403].includes(unauthenticated.status)) throw new Error('CANARY_UNAUTHENTICATED_API_CONTRACT_FAILED');
    const invalidLogin = await probe('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'canary-missing@example.invalid', password: 'Invalid-Canary-Password-2026' })
    });
    if (invalidLogin.status !== 401) throw new Error('CANARY_INVALID_LOGIN_CONTRACT_FAILED');
    const malformedJson = await probe('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{'
    });
    if (malformedJson.status < 400) throw new Error('CANARY_MALFORMED_JSON_NOT_REJECTED');
    const apiSurface = responses.map(row => row.body).join('\n');
    if (containsCanary(apiSurface, canaries)) throw new Error('SYNTHETIC_CANARY_LEAKED_IN_API_ERROR_RESPONSE');
    checks.apiErrorRedaction = 'PASS';

    await new Promise(resolve => setTimeout(resolve, 150));
    const runtimeLogs = captured.join('\n');
    if (containsCanary(runtimeLogs, canaries)) throw new Error('SYNTHETIC_CANARY_LEAKED_IN_SERVER_LOGS');
    checks.serverLogRedaction = 'PASS';

    const negativePath = path.join(work, 'scanner-negative-control.log');
    fs.writeFileSync(negativePath, 'intentional scanner negative control ' + hmacCanary + ' ' + backupCanary);
    const negative = scanFiles([work], canaries);
    fs.rmSync(negativePath, { force: true });
    if (negative.findings.length === 0) throw new Error('ARTIFACT_SCANNER_NEGATIVE_CONTROL_FAILED');
    checks.artifactScanNegativeControl = 'PASS';

    const roots = [
      work,
      process.env.RUNNER_TEMP || '',
      process.env.GITHUB_WORKSPACE || workspace,
      path.join(workspace, 'backend', 'docs', 'verification'),
      path.join(workspace, 'docs', 'baseline', 'closure')
    ];
    const scanned = scanFiles(roots, canaries);
    if (scanned.scanErrors.length) throw new Error('ARTIFACT_SCAN_INCOMPLETE:' + scanned.scanErrors.length);
    if (scanned.findings.length) throw new Error('SYNTHETIC_CANARY_FOUND_IN_ARTIFACTS:' + scanned.findings.length);
    checks.artifactScan = 'PASS';

    const report = {
      schemaVersion: 'opscore.secret-canary-acceptance.v1',
      generatedAt: new Date().toISOString(),
      status: 'PASS',
      canaryClasses: ['tenant-context-hmac-key', 'backup-encryption-key'],
      surfaces: checks,
      apiRequests: responses.map(row => ({ path: row.path, status: row.status, bodyBytes: Buffer.byteLength(row.body) })),
      structuredLogBytes: Buffer.byteLength(runtimeLogs),
      artifactFilesScanned: scanned.filesScanned,
      artifactScanErrors: scanned.scanErrors.length,
      artifactNegativeControl: negative.findings.length > 0 ? 'DETECTED' : 'MISSED',
      artifactNegativeControlScanErrors: negative.scanErrors.length,
      sourceCommit: process.env.GITHUB_SHA || null,
      note: 'Random synthetic canaries only. No production keys or credentials were read or changed.'
    };
    const serialized = JSON.stringify(report, null, 2) + '\n';
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, serialized, 'utf8');
    fs.writeFileSync(reportPath + '.sha256',
      crypto.createHash('sha256').update(serialized, 'utf8').digest('hex') +
      '  ' + path.basename(reportPath) + '\n', 'utf8');
    process.stdout.write('SECRET_CANARY_ACCEPTANCE ' + JSON.stringify({ status: 'PASS', surfaces: checks, artifactFilesScanned: scanned.filesScanned }) + '\n');
  } catch (error) {
    const report = {
      schemaVersion: 'opscore.secret-canary-acceptance.v1',
      generatedAt: new Date().toISOString(),
      status: 'FAIL',
      surfaces: checks,
      errorCode: String(error && (error.code || error.message) || 'SECRET_CANARY_FAILED').split(':')[0].replace(/[^A-Z0-9_]/gi, '_').slice(0, 96),
      note: 'Random synthetic canaries only. Raw canary values are never written to the report.'
    };
    try {
      fs.mkdirSync(path.dirname(reportPath), { recursive: true });
      const serialized = JSON.stringify(report, null, 2) + '\n';
      fs.writeFileSync(reportPath, serialized, 'utf8');
      fs.writeFileSync(reportPath + '.sha256',
        crypto.createHash('sha256').update(serialized, 'utf8').digest('hex') +
        '  ' + path.basename(reportPath) + '\n', 'utf8');
    } catch (_) { /* preserve original acceptance failure */ }
    process.stderr.write('SECRET_CANARY_ACCEPTANCE_FAILED ' + report.errorCode + '\n');
    process.exitCode = 1;
  } finally {
    if (child && child.exitCode === null) {
      child.kill('SIGTERM');
      await new Promise(resolve => {
        const timer = setTimeout(resolve, 3000);
        child.once('exit', () => { clearTimeout(timer); resolve(); });
      });
    }
    restoreEnv(previous);
    fs.rmSync(work, { recursive: true, force: true });
  }
}

main().catch(error => {
  process.stderr.write('SECRET_CANARY_ACCEPTANCE_FATAL ' + String(error && error.message || error).split(':')[0] + '\n');
  process.exitCode = 1;
});
