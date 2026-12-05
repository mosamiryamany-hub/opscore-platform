#!/usr/bin/env node
'use strict';

const crypto = require('node:crypto');
const { createPostgresPool } = require('../src/adapters/postgres');
const { createSignedRlsSessionContext } = require('../src/signed-tenant-context');
const { webhookIdempotencyKey } = require('../src/webhook-idempotency');
const { decryptSecret, hmacSha256, validateWebhookUrl, resolvePublicWebhookHost, httpsPostPinned } = require('../src/security');
const { recordHeartbeat } = require('./ops-state');

const ORG = String(process.env.OPSC_WEBHOOK_WORKER_ORGANIZATION_ID || '').trim();
const USER = String(process.env.OPSC_WEBHOOK_WORKER_USER_ID || 'system-webhook-worker').trim();
const MAX_ATTEMPTS = boundedInt(process.env.OPSC_WEBHOOK_MAX_ATTEMPTS, 8, 1, 20);
const LEASE_SECONDS = boundedInt(process.env.OPSC_WEBHOOK_LEASE_SECONDS, 45, 10, 300);
const BASE_DELAY_MS = boundedInt(process.env.OPSC_WEBHOOK_RETRY_BASE_MS, 2000, 100, 60000);
const MAX_DELAY_MS = boundedInt(process.env.OPSC_WEBHOOK_RETRY_MAX_MS, 3600000, BASE_DELAY_MS, 86400000);
const POLL_MS = boundedInt(process.env.OPSC_WEBHOOK_POLL_MS, 1000, 250, 60000);
const ONCE = String(process.env.OPSC_WEBHOOK_WORKER_ONCE || '').toLowerCase() === 'true';
let pool;
let stopping = false;

function boundedInt(value, fallback, min, max) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= min && n <= max ? n : fallback;
}
function validateConfig(env = process.env) {
  const organizationId = String(env.OPSC_WEBHOOK_WORKER_ORGANIZATION_ID || '').trim();
  if (!organizationId || organizationId.length > 128 || /[\u0000-\u001f\u007f]/.test(organizationId)) throw new Error('WEBHOOK_WORKER_ORGANIZATION_REQUIRED');
  if (!env.DATABASE_URL && !env.OPSC_DATABASE_URL) throw new Error('DATABASE_URL_REQUIRED');
  if (!env.OPSC_WEBHOOK_ENCRYPTION_KEY) throw new Error('WEBHOOK_ENCRYPTION_KEY_REQUIRED');
  createSignedRlsSessionContext({ tenantId: organizationId, userId: USER, accessMode: 'system', backendPid: 1, transactionId: '1', requestId: 'worker-config-preflight', env });
}
function retryDelayMs(attempt, random = Math.random) {
  const n = Math.max(1, Number(attempt) || 1);
  const cap = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * (2 ** Math.min(30, n - 1)));
  return Math.min(MAX_DELAY_MS, Math.max(0, Math.floor(cap * (0.75 + random() * 0.5))));
}
function classifyResponse(statusCode) {
  const code = Number(statusCode);
  if (code >= 200 && code < 300) return 'delivered';
  if ([408, 425, 429].includes(code) || (code >= 500 && code <= 599)) return 'retry';
  return 'dead_letter';
}
function classifyError(error) {
  const code = String(error && (error.code || error.message) || '').toUpperCase();
  if (/WEBHOOK_TARGET_FORBIDDEN|WEBHOOK_URL_INVALID|WEBHOOK_REDIRECT_FORBIDDEN|WEBHOOK_TARGET_HOST_MISMATCH|WEBHOOK_SECRET|WEBHOOK_ENCRYPTION|SECRET_CIPHERTEXT_INVALID|INVALID_IV_LENGTH|AUTHENTICATION_FAILED/.test(code)) return 'dead_letter';
  return 'retry';
}
async function withTenantTransaction(fn) {
  const client = await pool.connect();
  let open = false;
  let destroy = false;
  let commitAttempted = false;
  try {
    await client.query('BEGIN');
    open = true;
    const identity = await client.query('SELECT pg_backend_pid() AS backend_pid, pg_current_xact_id()::text AS transaction_id');
    const row = identity.rows[0] || {};
    const requestId = crypto.randomUUID();
    const assertion = createSignedRlsSessionContext({
      tenantId: ORG, userId: USER, accessMode: 'system',
      backendPid: Number(row.backend_pid), transactionId: String(row.transaction_id), requestId
    });
    await client.query(
      "SELECT set_config('app.signed_context_payload',$1,true), set_config('app.signed_context_signature',$2,true), set_config('app.signed_context_request_id',$3,true), set_config('app.tenant_id',$4,true), set_config('app.user_id',$5,true), set_config('app.access_mode','system',true)",
      [assertion.payload, assertion.signature, requestId, ORG, USER]
    );
    const result = await fn(client);
    commitAttempted = true;
    await client.query('COMMIT');
    open = false;
    return result;
  } catch (error) {
    if (commitAttempted) destroy = true;
    if (open && !commitAttempted) {
      try { await client.query('ROLLBACK'); open = false; }
      catch (_) { destroy = true; }
    }
    throw error;
  } finally {
    if (open) {
      try { await client.query('ROLLBACK'); open = false; }
      catch (_) { destroy = true; }
    }
    if (!destroy && !open) {
      try {
        await client.query("SELECT set_config('app.signed_context_payload','',false), set_config('app.signed_context_signature','',false), set_config('app.signed_context_request_id','',false), set_config('app.tenant_id','',false), set_config('app.user_id','',false), set_config('app.access_mode','',false)");
        await client.query('RESET ALL');
      } catch (_) { destroy = true; }
    }
    client.release(destroy || open);
  }
}
async function claimOne() {
  return withTenantTransaction(async client => {
    // A crashed worker's lease is reclaimable; a live lease is never stolen.
    await client.query(
      `UPDATE public.webhook_deliveries
       SET status='dead_letter', dead_lettered_at=COALESCE(dead_lettered_at,now()),
           lease_until=NULL, last_error=COALESCE(last_error,'MAX_ATTEMPTS_EXHAUSTED'), updated_at=now()
       WHERE organization_id=$1 AND attempts >= LEAST(max_attempts,$2)
         AND ((status='processing' AND lease_until < now()) OR status IN ('queued','failed','accepted'))`, [ORG, MAX_ATTEMPTS]
    );
    const result = await client.query(
      `WITH candidate AS (
         SELECT d.id
         FROM public.webhook_deliveries d
         WHERE d.organization_id=$1
           AND ((d.status IN ('queued','failed','accepted') AND d.next_attempt_at <= now())
             OR (d.status='processing' AND d.lease_until < now()))
         ORDER BY d.next_attempt_at ASC, d.created_at ASC, d.id ASC
         LIMIT 1
         FOR UPDATE SKIP LOCKED
       )
       UPDATE public.webhook_deliveries d
       SET status='processing', attempts=d.attempts+1,
           max_attempts=LEAST(d.max_attempts,$2),
           last_attempt_at=now(), lease_until=now()+($3::text || ' seconds')::interval,
           updated_at=now()
       FROM candidate c
       WHERE d.id=c.id
       RETURNING d.id,d.organization_id,d.endpoint_id,d.event_type,d.payload_json,d.attempts,d.max_attempts`,
      [ORG, MAX_ATTEMPTS, LEASE_SECONDS]
    );
    if (!result.rows.length) return null;
    const delivery = result.rows[0];
    const endpoint = await client.query(
      'SELECT id,url,active,secret_ciphertext FROM public.webhook_endpoints WHERE id=$1 AND organization_id=$2',
      [delivery.endpoint_id, ORG]
    );
    delivery.endpoint = endpoint.rows[0] || null;
    return delivery;
  });
}
async function finish(delivery, status, { responseCode = null, error = null } = {}) {
  const dead = status === 'dead_letter';
  const retryAt = status === 'queued' ? new Date(Date.now() + retryDelayMs(delivery.attempts)).toISOString() : null;
  await withTenantTransaction(async client => {
    const updated = await client.query(
      `UPDATE public.webhook_deliveries
       SET status=$3, response_code=$4, last_error=$5,
           next_attempt_at=COALESCE($6::timestamptz,next_attempt_at),
           lease_until=NULL,
           dead_lettered_at=CASE WHEN $3='dead_letter' THEN now() ELSE NULL END,
           updated_at=now()
       WHERE id=$1 AND organization_id=$2 AND status='processing'`,
      [delivery.id, ORG, status, responseCode, error ? String(error).slice(0, 500) : null, retryAt]
    );
    if (updated.rowCount !== 1) throw new Error('WEBHOOK_DELIVERY_LEASE_LOST');
  });
  return { id: delivery.id, status, attempts: delivery.attempts, nextAttemptAt: retryAt, deadLettered: dead };
}
async function deliver(delivery) {
  if (!delivery.endpoint || Number(delivery.endpoint.active) !== 1 || !delivery.endpoint.secret_ciphertext) {
    return finish(delivery, 'dead_letter', { error: 'ENDPOINT_INACTIVE_OR_SECRET_UNAVAILABLE' });
  }
  try {
    let payload;
    try { payload = JSON.parse(delivery.payload_json); }
    catch { return finish(delivery, 'dead_letter', { error: 'PAYLOAD_JSON_INVALID' }); }
    const masterKey = process.env.OPSC_WEBHOOK_ENCRYPTION_KEY;
    let secret;
    try { secret = decryptSecret(delivery.endpoint.secret_ciphertext, masterKey); }
    catch (_) { throw Object.assign(new Error('WEBHOOK_SECRET_DECRYPTION_FAILED'), { code: 'WEBHOOK_SECRET_DECRYPTION_FAILED' }); }
    const body = JSON.stringify(payload);
    const timestamp = Date.now();
    const canonical = timestamp + '.' + delivery.event_type + '.' + body;
    const signature = 'sha256=' + hmacSha256(secret, canonical);
    const endpointUrl = validateWebhookUrl(delivery.endpoint.url);
    const address = await resolvePublicWebhookHost(new URL(endpointUrl).hostname);
    const response = await httpsPostPinned(endpointUrl, body, {
      'content-type': 'application/json',
      'x-opscore-signature': signature,
      'x-opscore-timestamp': String(timestamp),
      'x-opscore-event': delivery.event_type,
      'x-opscore-delivery': delivery.id,
      'idempotency-key': webhookIdempotencyKey(ORG, delivery.id)
    }, address, 10000);
    const result = classifyResponse(response.statusCode);
    if (result === 'delivered') return finish(delivery, 'delivered', { responseCode: response.statusCode });
    if (result === 'retry' && delivery.attempts < delivery.max_attempts) return finish(delivery, 'queued', { responseCode: response.statusCode, error: 'HTTP_' + response.statusCode });
    return finish(delivery, 'dead_letter', { responseCode: response.statusCode, error: 'HTTP_' + response.statusCode });
  } catch (error) {
    const code = String(error && (error.code || error.message) || 'NETWORK_ERROR').slice(0, 200);
    if (classifyError(error) === 'retry' && delivery.attempts < delivery.max_attempts) return finish(delivery, 'queued', { error: code });
    return finish(delivery, 'dead_letter', { error: code });
  }
}
async function tick() {
  const delivery = await claimOne();
  if (!delivery) return false;
  try { await deliver(delivery); }
  catch (error) {
    // Fail closed: leave a leased row for bounded lease recovery rather than losing it.
    process.stderr.write(JSON.stringify({ event: 'webhook_worker_delivery_error', deliveryId: delivery.id, code: String(error.code || error.message).slice(0, 200) }) + '\n');
  }
  return true;
}
// Observability contract (Section 11 item 182): OpscoreWorkerHeartbeatMissing reads
// opscore_worker_last_heartbeat_timestamp_seconds, written here on every loop iteration.
// A heartbeat write failure must never stop webhook delivery, so it is reported only.
function writeHeartbeat(delivered) {
  try {
    recordHeartbeat(process.env.OPSC_WORKER_HEARTBEAT_FILE, { worker: 'postgres-webhook-worker', delivered: delivered === true });
  } catch (error) {
    process.stderr.write('WEBHOOK_WORKER_HEARTBEAT_FAILED ' + String(error.code || error.message) + '\n');
  }
}
async function main() {
  validateConfig();
  pool = createPostgresPool({ connectionString: process.env.OPSC_DATABASE_URL || process.env.DATABASE_URL, max: 3 });
  pool.on('error', error => process.stderr.write('WEBHOOK_WORKER_POOL_ERROR ' + String(error.code || error.message) + '\n'));
  try {
    do {
      const did = await tick();
      writeHeartbeat(did);
      if (ONCE) break;
      if (!did) await new Promise(resolve => setTimeout(resolve, POLL_MS));
    } while (!stopping);
  } finally { await pool.end(); }
}
if (require.main === module) {
  process.on('SIGINT', () => { stopping = true; });
  process.on('SIGTERM', () => { stopping = true; });
  main().catch(error => { process.stderr.write('WEBHOOK_WORKER_FATAL ' + String(error.code || error.message) + '\n'); process.exitCode = 1; });
}
module.exports = { boundedInt, retryDelayMs, classifyResponse, classifyError, validateConfig };
