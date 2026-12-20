'use strict';
const { requireRole } = require('./rbac');
const { audit } = require('./audit');
const { purgeExpiredForTenant } = require('./data-purger');

function attach(Store) {
  Store.prototype.runPrivacyPurge = function(ctx, options = {}) {
    requireRole(ctx.role, 'admin');
    if (!ctx.organizationId || !ctx.userId) throw new Error('TENANT_CONTEXT_REQUIRED');
    if (!options || typeof options !== 'object' || Array.isArray(options)) throw new Error('PRIVACY_PURGE_OPTIONS_INVALID');
    const locationRetentionDays = Number(process.env.OPSC_LOCATION_RETENTION_DAYS || 30);
    const trackingSessionRetentionDays = Number(process.env.OPSC_TRACKING_SESSION_RETENTION_DAYS || 90);
    const fleetTelemetryRetentionDays = Number(process.env.OPSC_FLEET_TELEMETRY_RETENTION_DAYS || 30);
    const result = purgeExpiredForTenant(this.db, ctx.organizationId, {
      locationRetentionDays,
      trackingSessionRetentionDays,
      fleetTelemetryRetentionDays,
      sessionRetentionOnly: true
    });
    audit(this.db, {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: 'privacy_location_retention_purge',
      resourceType: 'organization',
      resourceId: ctx.organizationId,
      metadata: {
        locationRetentionDays,
        trackingSessionRetentionDays,
        locationTrailPoints: result.locationTrailPoints,
        trackingSessionsExpired: result.trackingSessionsExpired,
        trackingSessionsPurged: result.trackingSessionsPurged,
        fleetTelemetryEvents: result.fleetTelemetryEvents,
        geofenceTransitionEvents: result.geofenceTransitionEvents,
        authSessionsPurged: result.sessions
      }
    });
    return {
      ...result,
      retentionPolicy: { locationTrailDays: locationRetentionDays, stoppedTrackingSessionDays: trackingSessionRetentionDays, fleetTelemetryDays: fleetTelemetryRetentionDays, geofenceTransitionEventDays: locationRetentionDays },
      note: 'Tenant-scoped retention purge; raw location points and stopped session metadata are deleted after their configured windows. This does not certify an external scheduler is configured.'
    };
  };
}

module.exports = { attach };
