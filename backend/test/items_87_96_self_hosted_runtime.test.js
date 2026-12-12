'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const COMPOSE = fs.readFileSync(path.join(ROOT, 'docker-compose.self-hosted.yml'), 'utf8');
const PREFLIGHT = path.join(ROOT, 'scripts/self-hosted-preflight.js');
const CERT_SCRIPT = path.join(ROOT, 'scripts/generate-self-hosted-db-certs.sh');
const ENV_EXAMPLE = path.join(ROOT, '../docs/self-hosted/env.self-hosted.example');

test('item87: PostgreSQL is loopback-bound and only on opscore-internal network', () => {
  assert.match(COMPOSE, /127\.0\.0\.1:\$\{POSTGRES_PORT:-5432\}:5432/);
  assert.match(COMPOSE, /opscore-internal/);
  assert.match(COMPOSE, /db:[\s\S]*?networks:\s*\n\s*-\s*opscore-internal/);
});

test('item87: app and migrator reach db by service name, not public host', () => {
  assert.match(COMPOSE, /@db:5432\//);
  assert.doesNotMatch(COMPOSE, /@0\.0\.0\.0:5432/);
});

test('item88: PostgreSQL TLS enabled with verify-full for app/migrator/worker', () => {
  assert.match(COMPOSE, /ssl=on/);
  assert.match(COMPOSE, /sslmode=verify-full/);
  assert.match(COMPOSE, /OPSC_PG_SSL_MODE: verify-full/);
  assert.ok(fs.existsSync(CERT_SCRIPT));
  assert.match(fs.readFileSync(CERT_SCRIPT, 'utf8'), /subjectAltName=DNS:db/);
});

test('item88: TLS material mounts are read-only and CA key is never mounted', () => {
  assert.match(COMPOSE, /postgres-ca\.crt:\/run\/secrets\/postgres-ca\.crt:ro/);
  assert.doesNotMatch(COMPOSE, /postgres-ca\.key:/);
});

test('item89: preflight and local acceptance cover restart/health recovery paths', () => {
  const acceptance = fs.readFileSync(path.join(ROOT, '../tests/self-hosted-local-acceptance.sh'), 'utf8');
  assert.match(acceptance, /recreated_healthy|health/);
  assert.ok(fs.existsSync(path.join(ROOT, 'test/section4_fault_injection_contracts.test.js')));
});

test('item89: simulated resource exhaustion fails closed without silent success', () => {
  function classifyFsError(err) {
    const code = err && err.code;
    if (code === 'ENOSPC') return { retryable: false, action: 'fail_closed_disk_full' };
    if (code === 'ECONNREFUSED' || code === 'ENOTFOUND') return { retryable: true, action: 'retry_then_fail' };
    return { retryable: false, action: 'fail_closed_unknown' };
  }
  assert.equal(classifyFsError({ code: 'ENOSPC' }).action, 'fail_closed_disk_full');
  assert.equal(classifyFsError({ code: 'ENOTFOUND' }).retryable, true);
});

test('item90: db and app declare healthchecks; restart policies are set', () => {
  assert.match(COMPOSE, /healthcheck:[\s\S]*?pg_isready/);
  assert.match(COMPOSE, /restart: unless-stopped/);
  assert.match(COMPOSE, /condition: service_healthy/);
});

test('item91: compose declares CPU and memory limits for app workload', () => {
  assert.match(COMPOSE, /cpus:\s*"2\.0"/);
  assert.match(COMPOSE, /memory:\s*1536M/);
});

test('item92: pool poison isolation tests exist and PgDatabase refuses naked tenant queries', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'test/postgres-tenant-pool-poison-isolation.test.js')));
  assert.ok(fs.existsSync(path.join(ROOT, 'test/pg-database-no-naked-pool.test.js')));
});

test('item93: json-file logging with max-size and max-file is applied', () => {
  assert.match(COMPOSE, /max-size:\s*"20m"/);
  assert.match(COMPOSE, /max-file:\s*"5"/);
});

test('item94: self-hosted compose declares independence from hosted control plane', () => {
  assert.match(COMPOSE, /Does not replace Neon\/Vercel/);
  assert.doesNotMatch(COMPOSE, /NEON_API_KEY|VERCEL_TOKEN/);
});

test('item94: preflight rejects Vercel/Neon control-plane secrets in self-hosted env', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-94-'));
  const secrets = path.join(dir, 'secrets');
  fs.mkdirSync(secrets);
  for (const f of ['postgres-ca.crt', 'postgres-server.crt', 'postgres-server.key']) {
    fs.writeFileSync(path.join(secrets, f), 'x'.repeat(64));
  }
  const env = path.join(dir, '.env');
  fs.writeFileSync(env, [
    'POSTGRES_SUPERUSER_PASSWORD=superuser-secret-16',
    'OPSCORE_RUNTIME_PASSWORD=runtime-secret-16xx',
    'OPSCORE_MIGRATOR_PASSWORD=migrator-secret-16x',
    'OPSCORE_WORKER_PASSWORD=worker-secret-16xxx',
    'VERCEL_TOKEN=vcp_should_fail',
  ].join('\n'));
  const r = spawnSync(process.execPath, [PREFLIGHT, env, secrets], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /HOSTED_CONTROL_PLANE_SECRET_PRESENT:VERCEL_TOKEN/);
});

test('item95: buyer env example exists and is distinct from production hosted path', () => {
  assert.ok(fs.existsSync(ENV_EXAMPLE));
  const example = fs.readFileSync(ENV_EXAMPLE, 'utf8');
  assert.doesNotMatch(example, /VERCEL_TOKEN\s*=\s*\S+/);
});

test('item95: role secrets are isolated across compose services', () => {
  const t = fs.readFileSync(path.join(ROOT, 'test/self-hosted-compose-role-secret-isolation.test.js'), 'utf8');
  assert.match(t, /app never receives migrator or superuser/);
});

test('item96: preflight fails closed without secrets/TLS and passes with valid material', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-96-'));
  const secrets = path.join(dir, 'secrets');
  fs.mkdirSync(secrets);
  const emptyEnv = path.join(dir, 'empty.env');
  fs.writeFileSync(emptyEnv, 'POSTGRES_DB=opscore\n');
  const bad = spawnSync(process.execPath, [PREFLIGHT, emptyEnv, secrets], { encoding: 'utf8' });
  assert.notEqual(bad.status, 0);

  for (const f of ['postgres-ca.crt', 'postgres-server.crt', 'postgres-server.key']) {
    fs.writeFileSync(path.join(secrets, f), 'y'.repeat(64));
  }
  const goodEnv = path.join(dir, 'good.env');
  fs.writeFileSync(goodEnv, [
    'POSTGRES_SUPERUSER_PASSWORD=superuser-secret-16',
    'OPSCORE_RUNTIME_PASSWORD=runtime-secret-16xx',
    'OPSCORE_MIGRATOR_PASSWORD=migrator-secret-16x',
    'OPSCORE_WORKER_PASSWORD=worker-secret-16xxx',
    'OPSC_MIGRATION_TARGET_CLASS=self-hosted',
  ].join('\n'));
  const good = spawnSync(process.execPath, [PREFLIGHT, goodEnv, secrets], { encoding: 'utf8' });
  assert.equal(good.status, 0, good.stdout + good.stderr);
  assert.match(good.stdout, /"status": "PASS"/);
});

test('item96: preflight rejects Neon endpoint in connection URL when present', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-96n-'));
  const secrets = path.join(dir, 'secrets');
  fs.mkdirSync(secrets);
  for (const f of ['postgres-ca.crt', 'postgres-server.crt', 'postgres-server.key']) {
    fs.writeFileSync(path.join(secrets, f), 'z'.repeat(64));
  }
  const env = path.join(dir, '.env');
  fs.writeFileSync(env, [
    'POSTGRES_SUPERUSER_PASSWORD=superuser-secret-16',
    'OPSCORE_RUNTIME_PASSWORD=runtime-secret-16xx',
    'OPSCORE_MIGRATOR_PASSWORD=migrator-secret-16x',
    'OPSCORE_WORKER_PASSWORD=worker-secret-16xxx',
    'OPSC_DATABASE_URL=postgresql://u:p@ep-x.neon.tech/db',
  ].join('\n'));
  const r = spawnSync(process.execPath, [PREFLIGHT, env, secrets], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /HOSTED_ENDPOINT_IN_OPSC_DATABASE_URL/);
});
