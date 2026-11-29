'use strict';

const crypto = require('node:crypto');

const ADMIN_ROLES = new Set(['owner', 'admin']);
const DELIVERY_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const ORG_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

class WebhookDlqError extends Error {
  constructor(code) {
    super(code);
    this.name = 'WebhookDlqError';
    this.code = code;
  }
}

function assertAdmin(actor) {
  if (!actor || typeof actor !== 'object' || actor.disabled === true || actor.active === false) {
    throw new WebhookDlqError('WEBHOOK_DLQ_REPLAY_FORBIDDEN');
  }
  const role = typeof actor.role === 'string' ? actor.role.trim().toLowerCase() : '';
  if (!ADMIN_ROLES.has(role) || typeof actor.id !== 'string' || !actor.id.trim()) {
    throw new WebhookDlqError('WEBHOOK_DLQ_REPLAY_FORBIDDEN');
  }
  return { id: actor.id.trim(), role };
}

function assertInputs(organizationId, deliveryId) {
  if (typeof organizationId !== 'string' || !ORG_RE.test(organizationId)) {
    throw new WebhookDlqError('WEBHOOK_DLQ_ORGANIZATION_INVALID');
  }
  if (typeof deliveryId !== 'string' || !DELIVERY_ID_RE.test(deliveryId)) {
    throw new WebhookDlqError('WEBHOOK_DLQ_DELIVERY_ID_INVALID');
  }
}

function auditCanonical(event) {
  return JSON.stringify({
    organization_id: event.organizationId || null,
    actor_user_id: event.actorUserId || null,
    action: event.action,
    resource_type: event.resourceType,
    resource_id: event.resourceId || null,
    metadata: event.metadata || {},
    created_at: event.createdAt
  });
}

/**
 * Replay and its immutable audit-chain append share one PostgreSQL transaction.
 * The supplied pool must be the application's tenant-authenticated pool; callers
 * must not pass an unscoped superuser pool.
 */
async function replayDeadLetter(options) {
  const opts = options || {};
  const { client, actor, organizationId, deliveryId } = opts;
  if (!client || typeof client.query !== 'function') {
    throw new WebhookDlqError('WEBHOOK_DLQ_SIGNED_CLIENT_REQUIRED');
  }
  const who = assertAdmin(actor);
  assertInputs(organizationId, deliveryId);
  const reason = typeof opts.reason === 'string' && opts.reason.trim()
    ? opts.reason.trim().slice(0, 500)
    : 'operator_replay';

  // Transaction lifecycle belongs to withSignedTenantClient; never open a second transaction here.
  try {
    const found = await client.query(
      'SELECT id, organization_id, status, attempts, dead_lettered_at, max_attempts ' +
      'FROM public.webhook_deliveries WHERE id = $1 AND organization_id = $2 FOR UPDATE',
      [deliveryId, organizationId]
    );
    if (!found.rows || found.rows.length !== 1) {
      throw new WebhookDlqError('WEBHOOK_DLQ_DELIVERY_NOT_FOUND');
    }
    const row = found.rows[0];
    if (String(row.organization_id) !== organizationId) {
      throw new WebhookDlqError('WEBHOOK_DLQ_TENANT_MISMATCH');
    }
    if (row.status !== 'dead_letter' || !row.dead_lettered_at) {
      throw new WebhookDlqError('WEBHOOK_DLQ_DELIVERY_NOT_DEAD_LETTERED');
    }

    const updated = await client.query(
      "UPDATE public.webhook_deliveries SET status = 'queued', attempts = 0, " +
      "next_attempt_at = now(), lease_until = NULL, dead_lettered_at = NULL, " +
      "last_error = 'REPLAYED_BY_OPERATOR', updated_at = now() " +
      "WHERE id = $1 AND organization_id = $2 AND status = 'dead_letter' " +
      'AND dead_lettered_at IS NOT NULL RETURNING id',
      [deliveryId, organizationId]
    );
    if (!updated.rowCount || updated.rowCount !== 1) {
      throw new WebhookDlqError('WEBHOOK_DLQ_REPLAY_NOT_APPLIED');
    }

    // Serialize audit-chain appends per tenant, including the empty-ledger case.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [organizationId]);
    const prior = await client.query(
      'SELECT event_hash, created_at FROM public.audit_log ' +
      'WHERE organization_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1 FOR UPDATE',
      [organizationId]
    );
    const previousHash = prior.rows?.[0]?.event_hash || '';
    const previousAt = prior.rows?.[0]?.created_at || null;
    const now = Date.now();
    const previousMs = previousAt ? Date.parse(previousAt) : 0;
    if (previousAt && !Number.isFinite(previousMs)) {
      throw new WebhookDlqError('WEBHOOK_DLQ_AUDIT_TIMESTAMP_INVALID');
    }
    const createdAt = new Date(Math.max(now, previousMs + (previousAt ? 1 : 0))).toISOString();
    const metadata = {
      reason,
      previousStatus: row.status,
      previousAttempts: Number(row.attempts) || 0,
      maxAttempts: Number(row.max_attempts) || null
    };
    const event = {
      organizationId,
      actorUserId: who.id,
      action: 'webhook_delivery.replayed',
      resourceType: 'webhook_delivery',
      resourceId: deliveryId,
      metadata,
      createdAt
    };
    // Audit-chain integrity digest only. Not a password hash and not used for authentication.
    // codeql[js/insufficient-password-hash] False positive: SHA-256 integrity digest over a canonical audit payload; never used for password storage or authentication.

    const eventHash = crypto.createHash('sha256') // lgtm[js/insufficient-password-hash]
      .update(previousHash + auditCanonical(event))
      .digest('hex');
    await client.query(
      'INSERT INTO public.audit_log ' +
      '(id, organization_id, actor_user_id, action, resource_type, resource_id, metadata_json, created_at, previous_hash, event_hash) ' +
      'VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [crypto.randomUUID(), organizationId, who.id, event.action, event.resourceType,
        deliveryId, JSON.stringify(metadata), createdAt, previousHash, eventHash]
    );

    return { status: 'REQUEUED', deliveryId, organizationId, actorId: who.id, reason, auditEventHash: eventHash };
  } catch (error) {
    // Throwing propagates to withSignedTenantClient, which rolls back the whole unit.
    throw error;
  }
}

module.exports = { replayDeadLetter, assertAdmin, WebhookDlqError, ADMIN_ROLES };
