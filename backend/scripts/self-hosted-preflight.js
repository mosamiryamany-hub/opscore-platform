#!/usr/bin/env node
'use strict';
/**
 * Section 5 / item 96 — configuration preflight before self-hosted start.
 * Fail-closed: missing role secrets, missing TLS material, hosted-only knobs.
 */
const fs = require('node:fs');
const path = require('node:path');

const REQUIRED = [
  'POSTGRES_SUPERUSER_PASSWORD',
  'OPSCORE_RUNTIME_PASSWORD',
  'OPSCORE_MIGRATOR_PASSWORD',
  'OPSCORE_WORKER_PASSWORD'
];

function parseEnv(file) {
  const out = {};
  if (!fs.existsSync(file)) throw new Error('PREFLIGHT_ENV_MISSING:' + file);
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 0) continue;
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}

function main() {
  const backendRoot = path.resolve(__dirname, '..');
  const envFile = process.argv[2] || process.env.OPSCORE_SELF_HOSTED_ENV_FILE || path.join(backendRoot, '.env.self-hosted');
  const secretsDir = process.argv[3] || path.join(backendRoot, '.secrets');
  const env = parseEnv(envFile);
  const failures = [];

  for (const k of REQUIRED) {
    if (!env[k] || String(env[k]).length < 16) failures.push('WEAK_OR_MISSING:' + k);
  }
  for (const hosted of ['VERCEL_TOKEN', 'VERCEL_ORG_ID', 'NEON_API_KEY']) {
    if (env[hosted] && String(env[hosted]).trim()) {
      failures.push('HOSTED_CONTROL_PLANE_SECRET_PRESENT:' + hosted);
    }
  }
  if (String(env.OPSC_MIGRATION_TARGET_CLASS || '') === 'production-neon') {
    failures.push('MIGRATION_TARGET_CLASS_MUST_NOT_BE_HOSTED_NEON');
  }
  const target = String(env.OPSC_MIGRATION_TARGET_CLASS || '').trim();
  if (target && target !== 'self-hosted') {
    failures.push('MIGRATION_TARGET_CLASS_MUST_BE_SELF_HOSTED_OR_EMPTY');
  }
  for (const key of ['OPSC_DATABASE_URL', 'OPSC_MIGRATION_DATABASE_URL', 'DATABASE_URL']) {
    const v = String(env[key] || '');
    if (/neon\.tech|vercel\.app/i.test(v)) failures.push('HOSTED_ENDPOINT_IN_' + key);
  }
  const needFiles = ['postgres-ca.crt', 'postgres-server.crt', 'postgres-server.key'];
  for (const f of needFiles) {
    const p = path.join(secretsDir, f);
    if (!fs.existsSync(p) || fs.statSync(p).size < 32) failures.push('TLS_MATERIAL_MISSING:' + f);
  }
  const roles = REQUIRED.map((k) => env[k]);
  if (new Set(roles).size !== roles.length) failures.push('ROLE_PASSWORDS_MUST_BE_DISTINCT');

  const result = {
    schemaVersion: 'opscore.self-hosted.preflight.v1',
    status: failures.length ? 'FAIL' : 'PASS',
    failures,
    checks: {
      roleSecrets: REQUIRED.length,
      tlsMaterialDir: secretsDir,
      targetClass: env.OPSC_MIGRATION_TARGET_CLASS || null
    }
  };
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  if (failures.length) process.exit(1);
}

if (require.main === module) {
  try { main(); } catch (e) {
    process.stderr.write(String(e && e.message || e) + '\n');
    process.exit(2);
  }
}

module.exports = { parseEnv };
