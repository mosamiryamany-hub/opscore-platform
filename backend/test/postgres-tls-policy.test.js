'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

function withEnv(envPatch, fn) {
  const prior = { ...process.env };
  for (const [k, v] of Object.entries(envPatch)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return fn();
  } finally {
    for (const k of Object.keys(process.env)) {
      if (!(k in prior)) delete process.env[k];
    }
    Object.assign(process.env, prior);
  }
}

test('production forbids disable TLS and non-verify-full modes', () => {
  const { createPostgresPool } = require('../src/adapters/postgres');
  withEnv({ NODE_ENV: 'production', OPSC_PG_SSL_MODE: 'disable' }, () => {
    assert.throws(
      () => createPostgresPool({ connectionString: 'postgresql://u:p@db.example/opscore' }),
      /POSTGRES_TLS_REQUIRED/
    );
  });
  withEnv({ NODE_ENV: 'production', OPSC_PG_SSL_MODE: 'require' }, () => {
    assert.throws(
      () => createPostgresPool({ connectionString: 'postgresql://u:p@db.example/opscore' }),
      /POSTGRES_TLS_VERIFICATION_REQUIRED/
    );
  });
});

test('normalizePostgresConnectionString accepts sslrootcert=system', () => {
  const { normalizePostgresConnectionString } = require('../src/adapters/postgres');
  const n = normalizePostgresConnectionString(
    'postgresql://u:p@host/db?sslmode=verify-full&sslrootcert=system'
  );
  assert.equal(n.tls.ca, undefined);
  assert.ok(typeof n.connectionString === 'string');
});

test('production rejectUnauthorized cannot be turned off via env', () => {
  const { createPostgresPool } = require('../src/adapters/postgres');
  withEnv({
    NODE_ENV: 'production',
    OPSC_PG_SSL_MODE: 'verify-full',
    OPSC_PG_SSL_REJECT_UNAUTHORIZED: 'false'
  }, () => {
    assert.throws(
      () => createPostgresPool({ connectionString: 'postgresql://u:p@db.example/opscore' }),
      /POSTGRES_TLS_VERIFICATION_REQUIRED/
    );
  });
});
