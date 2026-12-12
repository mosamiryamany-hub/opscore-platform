'use strict';

/**
 * OpsCore WS-03 / A1 — resolved Compose secret boundary.
 *
 * The previous A1 check grepped the YAML text of each service block. That cannot
 * see `env_file:` inheritance, so a shared env file silently handed every role
 * password to every service. This validator works on the *resolved* model that
 * Docker itself produces (`docker compose config --format json`) and fails when a
 * service can observe a DB role secret it must not hold.
 *
 * Exit codes:
 *   0  boundary holds
 *   1  boundary violated (fail-closed)
 *   2  compose CLI unavailable (caller decides; CI treats as failure)
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROLE_SECRET_KEYS = [
  'POSTGRES_SUPERUSER_PASSWORD',
  'OPSCORE_MIGRATOR_PASSWORD',
  'OPSCORE_RUNTIME_PASSWORD',
  'OPSCORE_WORKER_PASSWORD'
];
const BACKUP_SECRET_KEYS = ['OPSC_BACKUP_ENCRYPTION_KEY'];
const APP_SECRET_KEYS = ['OPSC_TOKEN_FP_KEY', 'OPSC_TENANT_CONTEXT_HMAC_KEY', 'OPSC_TENANT_CONTEXT_KEY_JSON'];
const OFFHOST_SECRET_KEYS = [
  'OPSC_OFFHOST_S3_ACCESS_KEY_ID',
  'OPSC_OFFHOST_S3_SECRET_ACCESS_KEY',
  'OPSC_OFFHOST_S3_SESSION_TOKEN',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'AWS_CONTAINER_AUTHORIZATION_TOKEN'
];
const SECRET_KEYS = [...ROLE_SECRET_KEYS, ...BACKUP_SECRET_KEYS, ...APP_SECRET_KEYS, ...OFFHOST_SECRET_KEYS];

// Which role secrets each service is allowed to observe.
// db creates the roles, so it holds all four. Every other service holds exactly
// the one role it connects as.
const POLICY = {
  db: ROLE_SECRET_KEYS.slice(),
  migrate: ['OPSCORE_MIGRATOR_PASSWORD'],
  app: ['OPSCORE_RUNTIME_PASSWORD', ...APP_SECRET_KEYS],
  'webhook-worker': ['OPSCORE_WORKER_PASSWORD', ...APP_SECRET_KEYS],
  'backup-tools': [...BACKUP_SECRET_KEYS, ...OFFHOST_SECRET_KEYS],
  caddy: []
};

function parseEnvFile(text) {
  const out = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

/**
 * @param {Record<string, Record<string, string>>} services resolved `services` map
 *        from `docker compose config --format json`
 * @param {Record<string, string>} secrets actual secret values, for value scanning
 */
function evaluateResolvedServices(services, secrets) {
  const violations = [];
  const scanned = [];
  for (const [service, envRaw] of Object.entries(services || {})) {
    const env = {};
    for (const [k, v] of Object.entries(envRaw || {})) {
      env[k] = v === null || v === undefined ? '' : String(v);
    }
    const allowed = Object.prototype.hasOwnProperty.call(POLICY, service) ? POLICY[service] : [];
    const forbidden = SECRET_KEYS.filter((k) => !allowed.includes(k));
    scanned.push({ service, envKeys: Object.keys(env).length, forbiddenKeysChecked: forbidden.length });

    for (const key of forbidden) {
      if (Object.prototype.hasOwnProperty.call(env, key)) {
        violations.push({ service, key, reason: 'FORBIDDEN_KEY_PRESENT' });
      }
    }

    // Value-level scan: an inherited secret may arrive under an unrelated key
    // (e.g. a composed URL or a copied *_PASSWORD alias). Only compare values
    // long enough to be non-trivial.
    const serialized = Object.entries(env)
      .map(([k, v]) => k + '=' + v)
      .join('\n');
    for (const key of forbidden) {
      const value = secrets && secrets[key];
      if (typeof value === 'string' && value.length >= 8 && serialized.includes(value)) {
        violations.push({ service, key, reason: 'FORBIDDEN_SECRET_VALUE_IN_ENV' });
      }
    }

    // A service must not carry a connection string for another role either.
    for (const other of Object.keys(POLICY)) {
      if (other === service) continue;
      if (other === 'db') continue;
      const roleName = other === 'migrate' ? 'opscore_migrator' : other === 'app' ? 'opscore_runtime' : other === 'webhook-worker' ? 'opscore_worker' : null;
      if (!roleName) continue;
      const allowedRole = service === 'migrate' ? 'opscore_migrator' : service === 'app' ? 'opscore_runtime' : service === 'webhook-worker' ? 'opscore_worker' : null;
      if (allowedRole === roleName) continue;
      for (const [k, v] of Object.entries(env)) {
        if (/DATABASE_URL|PG_URL|CONNECTION/i.test(k) && v.includes('://' + roleName + ':')) {
          violations.push({ service, key: k, reason: 'FOREIGN_ROLE_CONNECTION_STRING' });
        }
      }
    }
  }
  return { ok: violations.length === 0, violations, scanned };
}

function loadResolvedConfig(composeFile, envFile) {
  const args = ['compose', '--env-file', envFile, '-f', composeFile, 'config', '--format', 'json'];
  const res = spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (res.error || res.status !== 0) {
    return {
      ok: false,
      unavailable: true,
      detail: res.error ? res.error.message : String(res.stderr || '').slice(0, 600)
    };
  }
  try {
    const parsed = JSON.parse(res.stdout);
    return { ok: true, services: parsed.services || {} };
  } catch (err) {
    return { ok: false, unavailable: true, detail: 'compose json parse failed: ' + err.message };
  }
}

function main() {
  const backendRoot = path.resolve(__dirname, '..');
  const composeFile = process.argv[2] || path.join(backendRoot, 'docker-compose.self-hosted.yml');
  const envFile = process.argv[3] || process.env.OPSCORE_SELF_HOSTED_ENV_FILE || path.join(backendRoot, '.env.self-hosted');

  let secrets = {};
  if (fs.existsSync(envFile)) {
    const parsed = parseEnvFile(fs.readFileSync(envFile, 'utf8'));
    for (const key of SECRET_KEYS) if (parsed[key]) secrets[key] = parsed[key];
  }

  const resolved = loadResolvedConfig(composeFile, envFile);
  if (!resolved.ok) {
    console.error(JSON.stringify({
      schemaVersion: 'opscore.compose-secret-boundary.v1',
      status: 'COMPOSE_CLI_UNAVAILABLE',
      detail: resolved.detail
    }, null, 2));
    process.exit(2);
  }

  const result = evaluateResolvedServices(resolved.services, secrets);
  const report = {
    schemaVersion: 'opscore.compose-secret-boundary.v1',
    status: result.ok ? 'PASS' : 'FAIL',
    composeFile: path.relative(backendRoot, composeFile),
    servicesScanned: result.scanned,
    violations: result.violations
  };
  const out = process.env.OPSC_SECRET_BOUNDARY_REPORT;
  if (out) fs.writeFileSync(out, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(result.ok ? 0 : 1);
}

if (require.main === module) main();

module.exports = { evaluateResolvedServices, parseEnvFile, POLICY, ROLE_SECRET_KEYS, BACKUP_SECRET_KEYS, APP_SECRET_KEYS, OFFHOST_SECRET_KEYS, SECRET_KEYS };
