'use strict';
/**
 * Item 3 - durable webhook replay guard.
 *
 * createMemoryReplayStore() in webhook-verify.js keeps delivery ids in a
 * process-local Map: a delivery is only rejected when it reaches the same
 * process, before a restart, and while its key is still inside the 5,000 entry
 * window. This module is the shared implementation that file's own docstring
 * asks for. The uniqueness guarantee comes from the database primary key, not
 * from an application-level check.
 *
 * Contract used by verifyWebhookDeliveryAsync():
 *   reserve(deliveryId, expiresAtMs) -> { firstDelivery: boolean }
 *   purge()                          -> { purged: number }
 *
 * Postgres (Neon) dialect: to_timestamp($2 / 1000.0) and now().
 */

const DEFAULT_RETENTION_SECONDS = 86400;

const INSERT_CLAIM =
  'INSERT INTO webhook_replay_keys (delivery_id, expires_at) ' +
  'VALUES ($1, to_timestamp($2 / 1000.0)) ' +
  'ON CONFLICT (delivery_id) DO NOTHING RETURNING delivery_id';

const RECLAIM_EXPIRED =
  'UPDATE webhook_replay_keys SET expires_at = to_timestamp($2 / 1000.0) ' +
  'WHERE delivery_id = $1 AND expires_at <= now() RETURNING delivery_id';

const PURGE_EXPIRED =
  'DELETE FROM webhook_replay_keys WHERE expires_at <= now() RETURNING delivery_id';

function rowsOf(result) {
  if (Array.isArray(result)) return result;
  if (result && Array.isArray(result.rows)) return result.rows;
  return [];
}

function createDurableReplayStore({ query, retentionSeconds = DEFAULT_RETENTION_SECONDS, now = Date.now } = {}) {
  if (typeof query !== 'function') throw new TypeError('DURABLE_REPLAY_STORE_QUERY_REQUIRED');
  return {
    async reserve(deliveryId, expiresAt) {
      if (typeof deliveryId !== 'string' || deliveryId.trim() === '') {
        throw new TypeError('DURABLE_REPLAY_STORE_DELIVERY_ID_INVALID');
      }
      const ms = Number(expiresAt);
      const expiresAtMs = Number.isFinite(ms) ? ms : now() + Number(retentionSeconds) * 1000;

      // Atomic claim: the row is created by exactly one concurrent caller.
      if (rowsOf(await query(INSERT_CLAIM, [deliveryId, expiresAtMs])).length > 0) {
        return { firstDelivery: true };
      }
      // A conflicting key may be reclaimed once it has expired.
      if (rowsOf(await query(RECLAIM_EXPIRED, [deliveryId, expiresAtMs])).length > 0) {
        return { firstDelivery: true };
      }
      return { firstDelivery: false };
    },
    async purge() {
      return { purged: rowsOf(await query(PURGE_EXPIRED, [])).length };
    }
  };
}

module.exports = { createDurableReplayStore, DEFAULT_RETENTION_SECONDS };
