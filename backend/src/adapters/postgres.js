'use strict';
/**
 * Optional production adapter.
 * Install the buyer-approved compatible `pg` driver before using this module.
 * The adapter deliberately fails when `pg` is absent; there is no fake fallback.
 */
const fs = require('node:fs');
const crypto = require('node:crypto');
const { createSignedRlsSessionContext } = require('../signed-tenant-context');
const DEFAULTS = Object.freeze({
  statementTimeoutMs: 5000,
  idleInTransactionSessionTimeoutMs: 3000,
  keepAliveInitialDelayMs: 10000
});
const CONNECTION_STRING_SSL_OPTIONS = Object.freeze({
  sslrootcert: 'ca',
  sslcert: 'cert',
  sslkey: 'key'
});
const CONNECTION_STRING_SSL_MODE = 'sslmode';

function normalizePostgresConnectionString(connectionString, env = process.env) {
  let url;
  try {
    url = new URL(String(connectionString));
  } catch {
    throw new Error('POSTGRES_CONNECTION_STRING_INVALID');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error('POSTGRES_CONNECTION_STRING_PROTOCOL_INVALID');
  }
  const tls = {};
  const configuredCaRaw = String(env.OPSC_PG_CA_CERT || '');
  const configuredCa = configuredCaRaw.trim();
  for (const [parameter, property] of Object.entries(CONNECTION_STRING_SSL_OPTIONS)) {
    const filePath = url.searchParams.get(parameter);
    // libpq accepts sslrootcert=system for the OS trust store. node-pg has no
    // file in that case; leave ca unset so rejectUnauthorized uses platform CAs.
    if (parameter === 'sslrootcert' && String(filePath || '').trim().toLowerCase() === 'system') {
      url.searchParams.delete(parameter);
      continue;
    }
    if (filePath && !(parameter === 'sslrootcert' && configuredCa)) {
      try {
        tls[property] = fs.readFileSync(filePath);
      } catch {
        throw new Error('POSTGRES_TLS_CERTIFICATE_FILE_UNREADABLE:' + parameter);
      }
    }
    url.searchParams.delete(parameter);
  }
  url.searchParams.delete(CONNECTION_STRING_SSL_MODE);
  if (configuredCa && configuredCa.toLowerCase() !== 'system') {
    if (configuredCa.includes('-----BEGIN CERTIFICATE-----')) {
      tls.ca = configuredCaRaw;
    } else {
      try {
        tls.ca = fs.readFileSync(configuredCa);
      } catch {
        throw new Error('POSTGRES_TLS_CA_FILE_UNREADABLE');
      }
    }
  }
  if (Boolean(tls.cert) !== Boolean(tls.key)) {
    throw new Error('POSTGRES_TLS_CLIENT_CERTIFICATE_KEY_PAIR_REQUIRED');
  }
  // All TLS options are passed directly to pg. node-postgres documents that
  // sslmode/sslcert/sslkey/sslrootcert in a connection URL replace the ssl object.
  // Move file-backed settings to the explicit TLS object before removing them.
  return { connectionString: url.toString(), tls };
}

function boundedInteger(value, fallback, min, max) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}
function createPostgresPool({
  connectionString = process.env.DATABASE_URL,
  max = 10,
  statementTimeoutMs = process.env.OPSC_PG_STATEMENT_TIMEOUT_MS,
  idleInTransactionSessionTimeoutMs = process.env.OPSC_PG_IDLE_IN_TRANSACTION_TIMEOUT_MS,
  keepAliveInitialDelayMs = process.env.OPSC_PG_KEEPALIVE_INITIAL_DELAY_MS
} = {}) {
  if (!connectionString)
    throw new Error('DATABASE_URL_REQUIRED');
  let Pool;
  try {
    ({Pool} = require('pg'));
  } catch {
    throw new Error('POSTGRES_DRIVER_MISSING: install pg before using the PostgreSQL adapter');
  }
  const isProduction = String(process.env.NODE_ENV || 'development').trim().toLowerCase() === 'production';
  // Production must verify both the certificate chain and the database hostname.
  // Keep the less strict "require" mode available only for non-production development
  // and isolated test environments.
  const sslMode = String(process.env.OPSC_PG_SSL_MODE || (isProduction ? 'verify-full' : 'require')).trim().toLowerCase();
  if (!['disable', 'require', 'verify-full'].includes(sslMode)) throw new Error('POSTGRES_SSL_MODE_INVALID');
  if (isProduction && sslMode === 'disable') throw new Error('POSTGRES_TLS_REQUIRED');
  if (isProduction && sslMode !== 'verify-full') throw new Error('POSTGRES_TLS_VERIFICATION_REQUIRED');
  if (isProduction && String(process.env.OPSC_PG_SSL_REJECT_UNAUTHORIZED || 'true').toLowerCase() !== 'true') throw new Error('POSTGRES_TLS_VERIFICATION_REQUIRED');
  const ssl = sslMode === 'disable' ? false : sslMode === 'verify-full' ? { rejectUnauthorized: true, ca: process.env.OPSC_PG_CA_CERT || undefined } : { rejectUnauthorized: true };
  const normalizedConnection = normalizePostgresConnectionString(connectionString);
  const normalizedSsl = ssl === false ? false : {
    ...ssl,
    ca: normalizedConnection.tls.ca || undefined,
    cert: normalizedConnection.tls.cert || undefined,
    key: normalizedConnection.tls.key || undefined
  };
  return new Pool({
    connectionString: normalizedConnection.connectionString,
    ssl: normalizedSsl,
    max: boundedInteger(max, 10, 1, 200),
    application_name: 'opscore-starter',
    statement_timeout: boundedInteger(statementTimeoutMs, DEFAULTS.statementTimeoutMs, 100, 120000),
    idle_in_transaction_session_timeout: boundedInteger(
      idleInTransactionSessionTimeoutMs,
      DEFAULTS.idleInTransactionSessionTimeoutMs,
      100,
      120000
    ),
    keepAlive: true,
    keepAliveInitialDelayMillis: boundedInteger(
      keepAliveInitialDelayMs,
      DEFAULTS.keepAliveInitialDelayMs,
      1000,
      120000
    )
  });
}
async function pingPostgres(pool) {
  const result = await pool.query("SELECT current_database() AS database, current_setting('server_version') AS server_version");
  return result.rows[0];
}

/**
 * Multi-tenant transaction-bound signed context.
 * Tenant assertions are bound to the exact backend PID + PostgreSQL transaction ID.
 * All context GUCs are transaction-local; release commits/rolls back and verifies
 * that no tenant context survives before returning the connection to the pool.
 */
async function acquireTenantClient(pool, organizationId, { userId = '', sessionId = '' } = {}) {
  if (!pool || typeof pool.connect !== 'function') throw new Error('POSTGRES_POOL_INVALID');
  const org = String(organizationId || '').trim();
  if (!org || org.length > 128) throw new Error('TENANT_CONTEXT_REQUIRED');
  const user = String(userId || '').trim();
  const session = String(sessionId || '').trim();
  if (!user || !session) throw new Error('SIGNED_FIELD_SESSION_PRINCIPAL_REQUIRED');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const identity = await client.query(
      'SELECT pg_backend_pid() AS backend_pid, pg_current_xact_id()::text AS transaction_id'
    );
    const row = identity.rows && identity.rows[0] || {};
    const backendPid = Number(row.backend_pid);
    const transactionId = String(row.transaction_id || '');
    if (!Number.isSafeInteger(backendPid) || backendPid < 1 || !/^[0-9]{1,20}$/.test(transactionId)) {
      throw new Error('TENANT_CONTEXT_TRANSACTION_IDENTITY_INVALID');
    }
    const requestId = crypto.randomUUID();
    const assertion = createSignedRlsSessionContext({
      tenantId: org, userId: user, sessionId: session, accessMode: 'field',
      backendPid, transactionId, requestId
    });
    await client.query(
      "SELECT set_config('app.signed_context_payload',$1,true), set_config('app.signed_context_signature',$2,true), set_config('app.signed_context_request_id',$3,true), set_config('app.tenant_id',$4,true), set_config('app.current_tenant_id',$4,true), set_config('app.organization_id',$4,true), set_config('app.user_id',$5,true), set_config('app.access_mode','field',true)",
      [assertion.payload, assertion.signature, requestId, org, user]
    );
    return client;
  } catch (error) {
    // A failed bind may have opened a transaction or partially applied context.
    // Never recycle the connection unless rollback and cleanup can be proven.
    try { await client.query('ROLLBACK'); } catch (_) { /* connection destroyed below */ }
    try { client.release(true); } catch (_) { /* already released */ }
    throw error;
  }
}

/**
 * End the tenant transaction, clear any legacy session-level contamination,
 * prove the pooled backend has no tenant assertion, then release it.
 */
async function releaseTenantClient(client) {
  if (!client) return;
  try {
    // COMMIT is harmless when the callback already ended its transaction. If
    // the transaction is aborted PostgreSQL treats COMMIT as ROLLBACK.
    await client.query('COMMIT');
    // Remove any legacy session-scoped values left by older callers before
    // the full reset. The new signed tenant assertion itself was SET LOCAL
    // and has already expired with the transaction.
    await client.query(
      "SELECT set_config('app.signed_context_payload','',false), set_config('app.signed_context_signature','',false), set_config('app.signed_context_request_id','',false), set_config('app.tenant_id','',false), set_config('app.current_tenant_id','',false), set_config('app.organization_id','',false), set_config('app.user_id','',false), set_config('app.access_mode','',false)"
    );
    await client.query('RESET ALL');
    const check = await client.query(
      "SELECT NULLIF(current_setting('app.tenant_id', true), '') AS tenant_id, NULLIF(current_setting('app.organization_id', true), '') AS organization_id, NULLIF(current_setting('app.signed_context_payload', true), '') AS signed_payload, NULLIF(current_setting('app.signed_context_signature', true), '') AS signed_signature"
    );
    const row = check.rows[0] || {};
    if (row.tenant_id || row.organization_id || row.signed_payload || row.signed_signature) {
      throw new Error('TENANT_CONTEXT_RESIDUAL_AFTER_RESET');
    }
    client.release();
  } catch (_) {
    // Unknown transaction outcome or dirty session: destroy, never recycle.
    try { client.release(true); } catch (__) { /* already released */ }
  }
}

/**
 * Run fn(client) inside one signed transaction and guarantee fail-closed cleanup.
 */
async function withTenantClient(pool, organizationId, fn, principal = {}) {
  if (typeof fn !== 'function') throw new Error('POSTGRES_TENANT_CALLBACK_REQUIRED');
  const client = await acquireTenantClient(pool, organizationId, principal);
  try {
    const result = await fn(client);
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch (_) { /* release destroys on cleanup failure */ }
    throw error;
  } finally {
    await releaseTenantClient(client);
  }
}

module.exports = {
  createPostgresPool,
  normalizePostgresConnectionString,
  pingPostgres,
  DEFAULTS,
  acquireTenantClient,
  releaseTenantClient,
  withTenantClient
};
