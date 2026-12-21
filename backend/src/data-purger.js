'use strict';
const { warn } = require('./observability');
const fs = require('node:fs');
const path = require('node:path');

function isPostgres(db) {
  return String(db?.engine || process.env.DATABASE_ENGINE || '').toLowerCase() === 'postgres' || Boolean(process.env.OPSC_DATABASE_URL || process.env.DATABASE_URL);
}
function tableExistsForDb(db, tableName) {
  const name=String(tableName||'');
  if(!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name))return false;
  if(!isPostgres(db)){
    try{return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name));}
    catch(_){return false;}
  }
  // A PostgreSQL metadata-probe failure is not evidence that a table is absent.
  // Propagate connection/permission/query errors so retention cannot report a
  // successful zero-row purge when it never verified the target tables.
  const row=db.prepare("SELECT pg_catalog.to_regclass(?) AS relation").get('public.'+name);
  return Boolean(row?.relation);
}

const sensitiveBuffers = new Set();

function registerSensitiveBuffer(buf) {
  if (!Buffer.isBuffer(buf)) throw new Error('PURGE_BUFFER_INVALID');
  sensitiveBuffers.add(buf);
  return buf;
}
function unregisterSensitiveBuffer(buf) {
  if (Buffer.isBuffer(buf)) sensitiveBuffers.delete(buf);
}
function withSensitiveBuffer(buf, fn) {
  registerSensitiveBuffer(buf);
  try {
    return fn(buf);
  } finally {
    try { buf.fill(0); } catch (zeroizeError) { warn('sensitive_buffer_zeroize_failed', { error: zeroizeError }); }
    unregisterSensitiveBuffer(buf);
  }
}
function purgeSensitiveMemory() {
  let buffers = 0;
  for (const b of sensitiveBuffers) {
    try { b.fill(0); buffers++; }
    catch (zeroizeError) { warn('sensitive_buffer_purge_failed', { error: zeroizeError }); }
  }
  sensitiveBuffers.clear();
  return buffers;
}

/**
 * Strict hard purge of expired sessions, ephemeral memories, and temp/cache files.
 * Records privacy_purge_runs when available (real table).
 */
function purgeExpired(db, {
  now = new Date().toISOString(),
  repositoryPath = null,
  sessionRetentionOnly = true,
  tempMaxAgeMs = 24 * 60 * 60 * 1000,
  purgeIdempotencyKeys = false,
  idempotencyMaxAgeMs = 7 * 24 * 60 * 60 * 1000,
  organizationId = null,
  locationRetentionDays = 30,
  trackingSessionRetentionDays = 90,
  fleetTelemetryRetentionDays = 30
} = {}) {
  const result = {
    schemaVersion: 'opscore.privacy-purge.v3',
    at: now,
    sessions: 0,
    ephemeralMemories: 0,
    tempFiles: 0,
    idempotencyKeys: 0,
    locationTrailPoints: 0,
    trackingSessionsExpired: 0,
    trackingSessionsPurged: 0,
    fleetTelemetryEvents: 0,
    geofenceTransitionEvents: 0,
    zeroizedBuffers: purgeSensitiveMemory()
  };
  const postgres=isPostgres(db);
  const has = t => tableExistsForDb(db,t);
  const tenant = organizationId ? String(organizationId) : null;
  if (postgres && !tenant && ['sessions','agent_memories','technician_location_trail','technician_tracking_sessions','sc_fleet_telemetry_events','geofence_transition_events','idempotency_keys'].some(has)) throw new Error('PRIVACY_PURGE_TENANT_REQUIRED');
  const days = (value, fallback) => { const n=Number(value ?? fallback); if(!Number.isInteger(n)||n<1||n>365) throw new Error('PRIVACY_RETENTION_DAYS_INVALID'); return n; };
  const locationDays=days(locationRetentionDays,30), sessionDays=days(trackingSessionRetentionDays,90), telemetryDays=days(fleetTelemetryRetentionDays,30);
  const cutoff = daysBack => new Date(Date.parse(now)-daysBack*24*60*60*1000).toISOString();
  if (has('sessions')) {
    result.sessions = tenant
      ? db.prepare('DELETE FROM sessions WHERE organization_id=? AND expires_at<=?').run(tenant,now).changes
      : db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(now).changes;
  }
  if (!sessionRetentionOnly && has('agent_memories')) {
    const memoryCutoff=new Date(Date.parse(now)-tempMaxAgeMs).toISOString();
    result.ephemeralMemories = tenant
      ? db.prepare("DELETE FROM agent_memories WHERE organization_id=? AND memory_type='ephemeral' AND updated_at<=?").run(tenant,memoryCutoff).changes
      : db.prepare("DELETE FROM agent_memories WHERE memory_type='ephemeral' AND updated_at<=?").run(memoryCutoff).changes;
  }
  if (has('technician_location_trail')) {
    const locationCutoff=cutoff(locationDays);
    if (!tenant && postgres) throw new Error('PRIVACY_PURGE_TENANT_REQUIRED');
    result.locationTrailPoints = tenant
      ? db.prepare('DELETE FROM technician_location_trail WHERE organization_id=? AND recorded_at<=?').run(tenant,locationCutoff).changes
      : db.prepare('DELETE FROM technician_location_trail WHERE recorded_at<=?').run(locationCutoff).changes;
  }
  if (has('geofence_transition_events')) {
    if (!tenant && postgres) throw new Error('PRIVACY_PURGE_TENANT_REQUIRED');
    const geofenceCutoff=cutoff(locationDays);
    result.geofenceTransitionEvents=tenant
      ? db.prepare('DELETE FROM geofence_transition_events WHERE organization_id=? AND observed_at<=?').run(tenant,geofenceCutoff).changes
      : db.prepare('DELETE FROM geofence_transition_events WHERE observed_at<=?').run(geofenceCutoff).changes;
  }
  if (has('sc_fleet_telemetry_events')) {
    if (!tenant && postgres) throw new Error('PRIVACY_PURGE_TENANT_REQUIRED');
    const telemetryCutoff=cutoff(telemetryDays);
    result.fleetTelemetryEvents=tenant
      ? db.prepare('DELETE FROM sc_fleet_telemetry_events WHERE organization_id=? AND observed_at<=?').run(tenant,telemetryCutoff).changes
      : db.prepare('DELETE FROM sc_fleet_telemetry_events WHERE observed_at<=?').run(telemetryCutoff).changes;
  }
  if (has('technician_tracking_sessions')) {
    if (!tenant && postgres) throw new Error('PRIVACY_PURGE_TENANT_REQUIRED');
    const scope=tenant?'organization_id=? AND ':'', args=tenant?[tenant,now]:[now];
    result.trackingSessionsExpired=db.prepare("UPDATE technician_tracking_sessions SET status='expired',stopped_at=?,stop_reason='expired',updated_at=? WHERE "+scope+"status='active' AND expires_at<=?").run(...(tenant?[now,now,tenant,now]:[now,now,now])).changes;
    const sessionCutoff=cutoff(sessionDays);
    result.trackingSessionsPurged=tenant
      ? db.prepare("DELETE FROM technician_tracking_sessions WHERE organization_id=? AND status IN ('stopped','expired') AND stopped_at<=?").run(tenant,sessionCutoff).changes
      : db.prepare("DELETE FROM technician_tracking_sessions WHERE status IN ('stopped','expired') AND stopped_at<=?").run(sessionCutoff).changes;
  }
  if (purgeIdempotencyKeys && has('idempotency_keys')) {
    if (!tenant && postgres) throw new Error('PRIVACY_PURGE_TENANT_REQUIRED');
    const keyCutoff = new Date(Date.parse(now) - idempotencyMaxAgeMs).toISOString();
    result.idempotencyKeys = tenant
      ? db.prepare('DELETE FROM idempotency_keys WHERE organization_id=? AND created_at<=?').run(tenant,keyCutoff).changes
      : db.prepare('DELETE FROM idempotency_keys WHERE created_at<=?').run(keyCutoff).changes;
  }
  // Tenant-scoped file cleanup is allowed only when the caller supplies a tenant-owned path.
  if (!tenant || repositoryPath) {
  const root = path.resolve(repositoryPath || process.env.OPSC_REPOSITORY_PATH || './data/files');
  for (const sub of ['.tmp', 'tmp', 'cache', 'purgeable']) {
    const dir = path.join(root, sub);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      const fp = path.join(dir, name);
      let st;
      try { st = fs.statSync(fp); }
      catch (statError) { warn('purge_stat_failed', { path: fp, error: statError }); continue; }
      if (st.isFile() && st.mtimeMs < Date.now() - tempMaxAgeMs) {
        try { fs.unlinkSync(fp); result.tempFiles++; }
        catch (cleanupError) { warn('purge_file_failed', { path: fp, error: cleanupError }); }
      }
    }
  }
  }
  return result;
}

function purgeExpiredForTenant(db, organizationId, opts = {}) {
  const result = purgeExpired(db, { ...opts, organizationId });
  if (tableExistsForDb(db,'privacy_purge_runs')) {
    try {
      const { id } = require('./security');
      db.prepare(
        'INSERT INTO privacy_purge_runs(id,organization_id,summary_json,created_at) VALUES (?,?,?,?)'
      ).run(id('purge'), organizationId, JSON.stringify(result), result.at);
    } catch (persistError) {
      warn('privacy_purge_audit_persist_failed', { organizationId, error: persistError });
      throw new Error('PRIVACY_PURGE_AUDIT_PERSIST_FAILED', { cause: persistError });
    }
  }
  return { ...result, organizationId };
}

module.exports = {
  purgeExpired,
  purgeExpiredForTenant,
  registerSensitiveBuffer,
  unregisterSensitiveBuffer,
  withSensitiveBuffer,
  purgeSensitiveMemory
};
