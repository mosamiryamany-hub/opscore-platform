'use strict';

/**
 * Administrative replay of dead-lettered webhook deliveries.
 *
 * Design constraints (all enforced here, not in callers):
 *  - Only owner/admin roles may replay. A tenant operator cannot resurrect
 *    deliveries they can no longer see.
 *  - Replay is scoped to one organization; the SQL filters on organization_id
 *    so a cross-tenant id can never be re-queued.
 *  - Only rows already dead-lettered are eligible; live rows are untouched.
 *  - Every replay writes an audit row. A replay without audit is a defect.
 */

const ADMIN_ROLES = new Set(['owner', 'admin']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORG_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

class WebhookDlqError extends Error {
  constructor(code, detail) {
    super(detail ? code + ':' + detail : code);
    this.name = 'WebhookDlqError';
    this.code = code;
  }
}

function assertAdmin(actor) {
  if (!actor || typeof actor !== 'object') {
    throw new WebhookDlqError('WEBHOOK_DLQ_REPLAY_FORBIDDEN', 'actor_required');
  }
  if (actor.disabled === true || actor.active === false) {
    throw new WebhookDlqError('WEBHOOK_DLQ_REPLAY_FORBIDDEN', 'actor_disabled');
  }
  const roles = Array.isArray(actor.roles) ? actor.roles : [actor.role];
  const allowed = roles
    .filter((r) => typeof r === 'string')
    .map((r) => r.trim().toLowerCase())
    .some((r) => ADMIN_ROLES.has(r));
  if (!allowed) throw new WebhookDlqError('WEBHOOK_DLQ_REPLAY_FORBIDDEN', 'role_not_admin');
  if (typeof actor.id !== 'string' || !actor.id.trim()) {
    throw new WebhookDlqError('WEBHOOK_DLQ_REPLAY_FORBIDDEN', 'actor_id_required');
  }
  return { id: actor.id.trim(), role: roles[0] };
}

function assertInputs({ organizationId, deliveryId }) {
  if (typeof organizationId !== 'string' || !ORG_RE.test(organizationId)) {
    throw new WebhookDlqError('WEBHOOK_DLQ_ORGANIZATION_INVALID');
  }
  if (typeof deliveryId !== 'string' || !UUID_RE.test(deliveryId)) {
    throw new WebhookDlqError('WEBHOOK_DLQ_DELIVERY_ID_INVALID');
  }
}

async function replayDeadLetter(options) {
  const opts = options || {};
  const { pool, actor, organizationId, deliveryId } = opts;
  if (!pool || typeof pool.query !== 'function') {
    throw new WebhookDlqError('WEBHOOK_DLQ_POOL_REQUIRED');
  }
  const who = assertAdmin(actor);
  assertInputs({ organizationId, deliveryId });
  const reason = typeof opts.reason === 'string' && opts.reason.trim()
    ? opts.reason.trim().slice(0, 500)
    : 'operator_replay';

  const found = await pool.query(
    "SELECT id, organization_id, status, attempts, dead_lettered_at, max_attempts "
    + "FROM public.webhook_deliveries WHERE id = $1 AND organization_id = $2",
    [deliveryId, organizationId]
  );
  const rows = (found && found.rows) || [];
  if (rows.length === 0) throw new WebhookDlqError('WEBHOOK_DLQ_DELIVERY_NOT_FOUND');
  const row = rows[0];
  if (String(row.organization_id) !== organizationId) {
    throw new WebhookDlqError('WEBHOOK_DLQ_TENANT_MISMATCH');
  }
  if (row.dead_lettered_at === null || row.dead_lettered_at === undefined) {
    throw new WebhookDlqError('WEBHOOK_DLQ_DELIVERY_NOT_DEAD_LETTERED');
  }

  const updated = await pool.query(
    "UPDATE public.webhook_deliveries SET status = 'queued', attempts = 0, "
    + "next_attempt_at = now(), lease_until = NULL, dead_lettered_at = NULL, "
    + "last_error = $3, updated_at = now() "
    + "WHERE id = $1 AND organization_id = $2 AND dead_lettered_at IS NOT NULL "
    + "RETURNING id, organization_id, status",
    [deliveryId, organizationId, 'REPLAYED_BY_OPERATOR']
  );
  if (!updated || updated.rowCount !== 1) {
    throw new WebhookDlqError('WEBHOOK_DLQ_REPLAY_NOT_APPLIED');
  }

  await pool.query(
    "INSERT INTO opscore_security.audit_log "
    + "(organization_id, actor_id, actor_role, action, subject_type, subject_id, detail) "
    + "VALUES ($1, $2, $3, 'webhook_delivery.replayed', 'webhook_delivery', $4, $5::jsonb)",
    [organizationId, who.id, who.role, deliveryId, JSON.stringify({
      reason,
      previousStatus: row.status,
      previousAttempts: Number(row.attempts) || 0,
      maxAttempts: Number(row.max_attempts) || null
    })]
  );

  return { status: 'REQUEUED', deliveryId, organizationId, actorId: who.id, reason };
}

module.exports = { replayDeadLetter, assertAdmin, WebhookDlqError, ADMIN_ROLES };
