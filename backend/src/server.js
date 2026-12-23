const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {Store} = require('./store');
const {EnterpriseSupplyChain} = require('./enterprise-supply-chain');
const DeliveryOperations = require('./delivery-operations');
const FleetTelemetry = require('./fleet-telemetry');
const { resolveMapTileOrigin } = require('./map-tile-security');
const { csrfCookieOriginDenial } = require('./csrf-protection');
const config = require('./config');
const {assertRuntimeConfiguration} = require('./runtime-contract');
const {openDatabase} = require('./db-open');
const authenticatedRequestContexts = new WeakMap();
const {runWithRequest} = require('./pg-database-sync');
const {
  signedWorkOrdersReadEnabled,
  signedWorkOrdersWriteEnabled,
  signedAssetsReadEnabled,
  signedSessionAutobindEnabled,
  isCandidateProbeAuthorized,
  signedTenantContextRouteError,
  isSignedTenantContextRouteDefinition,
  signedContextRequested: isSignedContextRequested
} = require('./signed-tenant-context-policy');
const { createDeploymentProof } = require('./deployment-proof');
const { readEmbeddedBuildIdentity, hasVerifiedProductionRelease } = require('./release-proof');
const { createPlatformReleaseProof } = require('./platform-release-proof');
const { createSelfHostedReleaseProof } = require('./self-hosted-release-proof');
const { resolveSignedContextProductionReadiness } = require('./signed-context-readiness');
const { readDatabaseSecurityProof } = require('./database-security-proof');
const { isHttpBootstrapAllowed } = require('./bootstrap-policy');

const signedContextProductionReadiness = resolveSignedContextProductionReadiness(process.env, {
  hasVerifiedProductionRelease,
  createSelfHostedReleaseProof
});


// Commercial runtime: single engine. DATABASE_ENGINE=postgres → Store runs on Neon via sync helper.
const opened = openDatabase(config);
assertRuntimeConfiguration(config, {postgresRuntimeWired: opened.postgresRuntimeWired});
const db = opened.db;
const store = new Store(db, config);
store.pg = opened.engine === 'postgres' ? db : null;
store.databaseEngineResolved = opened.engine;
store.postgresRuntimeWired = opened.postgresRuntimeWired;


let emailOtpRuntime = null;
function getEmailOtp() {
  if (emailOtpRuntime) return emailOtpRuntime;
  const secret = String(process.env.OPSC_EMAIL_OTP_SECRET || process.env.OIDC_STATE_SECRET || '');
  if (Buffer.byteLength(secret) < 32) {
    const err = new Error('OTP_SERVER_CONFIGURATION_REQUIRED');
    err.status = 503;
    throw err;
  }
  emailOtpRuntime = createEmailOtp({
    db: store.db,
    ensureSchema: false,
    secret,
    sendEmail: (msg) => notifySendEmail({
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
      html: undefined
    }),
    userExists: (normalizedEmail) => {
      if (store.db && typeof store.db.setSession === 'function') {
        store.db.setSession({ tenantId: '', userId: '', accessMode: 'auth' });
      }
      // Prefer security-definer login candidate (bypasses tenant SELECT RLS).
      // Fail closed on database errors: do not disguise lookup failure as unknown.
      let row = null;
      try {
        row = store.db.prepare(
          'SELECT id, email, status FROM opscore_resolve_login_candidate(?)'
        ).get(normalizedEmail);
      } catch (error) {
        const msg = String(error && error.message || error);
        if (!/opscore_resolve_login_candidate|does not exist|42883/i.test(msg)) throw error;
        row = store.db.prepare(
          "SELECT id, status FROM users WHERE lower(email)=? LIMIT 1"
        ).get(normalizedEmail);
      }
      return !!(row && row.status === 'active');
    }
  });
  return emailOtpRuntime;
}
const {authProviderGate, oidcIssuerConfig, verifyOidcIdToken} = require('./security');
const { createEmailOtp } = require('./email-login-otp');
const { sendEmail: notifySendEmail } = require('./adapters/notifications');
const ownerApprovalLogin = require('./owner-approval-login');
const tenantJoinRequests = require('./tenant-join-requests');
const { signMobileOidcState, verifyMobileOidcState } = require('./mobile-oidc-state');
const {inspectRequest,productionSafetyGate,createRateLimiter,createLoginRateLimiter,assertTenantAlignment}=require('./firewall');
const {evaluateProductionGate,isReadOnlyProductionVerificationRequest,candidateProbeBoundaryDenialReason,isAuthorizedProductionCandidateProbeRequest,isAuthorizedProductionCandidateUnknownRouteProbeRequest,isAuthorizedProductionCandidateRouteAcceptanceProbeRequest,isAuthorizedProductionCandidateDatabaseIdentityRequest}=require('./production-hold');
const {createProductionDatabaseIdentityHandler}=require('./production-database-identity-route');
const productionDatabaseIdentityHandler=createProductionDatabaseIdentityHandler({
  inspectApplicationConnection: () => {
    if (opened.engine !== 'postgres' || typeof db.inspectConnectionTls !== 'function') {
      throw new Error('APPLICATION_POSTGRES_CONNECTION_TLS_PROBE_UNAVAILABLE');
    }
    return db.inspectConnectionTls();
  }
});
const {can: rbacCan}=require('./rbac');
const {breaker}=require('./enterprise-value-additions');
breaker.setDb?.(db);
const firewallRateLimit=createRateLimiter(config,db);
// Login throttling must be shared across independently scaled serverless instances.
const loginRateLimit=createLoginRateLimiter(config,db);
const {verifySignature, stripePaymentProviderConfigured} = require('./stripe-billing');
const {aiStatus, openaiSummary} = require('./ai-copilot');
const {safeError} = require('./egress-guard');
const {verifyAuditChain} = require('./audit');
const {info, warn, prometheusMetrics, exportOtlp} = require('./observability');
const {status: postgresStatus} = require('./postgres-runtime');
const {runAgenticCopilot} = require('./agentic-copilot');
const {schedulingConflictAnalysis, candidateSlots, osrmRoute, createStripePaymentIntent, stripeCurrencyFactor, stripeMinorUnits, stripeMajorUnits} = require('./2026-intelligence');
const { proxy3DTilesRequest } = require('./map-3dtiles-proxy');
const {status: intelligenceStatus, predictWorkOrder} = require('./2026-intelligence-core');
const {COMMANDS: SLASH_COMMANDS} = require('./general-control');
const contactCenter = require('./ai-contact-center');
const { loadBranding, loadTenantBranding } = require('./branding-config');
// Anchored to the package, not the launch directory, so `node backend/src/server.js` works from any cwd.
const webRoot = path.resolve(__dirname, '..', 'web');
let lastOtelExport = 0;
function json(res, status, payload, headers = {}) {
  const securityHeaders = {
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=(),microphone=(),geolocation=(self)',
    'cross-origin-resource-policy': 'same-origin',
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
  };
  if (config.nodeEnv === 'production') {
    securityHeaders['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
  }
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    ...securityHeaders,
    ...headers
  });
  res.end(JSON.stringify(payload));
}
function externalDispatcherMapAssetsEnabled() {
  return String(process.env.OPSC_DISPATCHER_MAP_EXTERNAL_ASSETS || '').trim().toLowerCase() === 'enabled';
}

function dispatcherStreetMapKey() {
  const key = String(process.env.MAPTILER_API_KEY || process.env.OPSCORE_MAPTILER_API_KEY || '').trim();
  if (!key) return '';
  // Public browser style keys only; reject values that look like private secrets.
  if (!/^[A-Za-z0-9_-]{10,128}$/.test(key)) return '';
  return key;
}

function dispatcherExternalStyleUrl() {
  const key = dispatcherStreetMapKey();
  if (key) {
    return 'https://api.maptiler.com/maps/streets-v2/style.json?key=' + encodeURIComponent(key);
  }
  // Community opt-in fallback when external assets are enabled without a licensed key.
  return 'https://tiles.openfreemap.org/styles/liberty';
}

function dispatcherExternalCspExtras() {
  if (dispatcherStreetMapKey()) {
    return {
      img: ' https://api.maptiler.com',
      font: ' https://api.maptiler.com',
      connect: ' https://api.maptiler.com'
    };
  }
  return {
    img: ' https://tiles.openfreemap.org https://assets.openfreemap.com',
    font: ' https://tiles.openfreemap.org https://assets.openfreemap.com',
    connect: ' https://tiles.openfreemap.org https://assets.openfreemap.com'
  };
}


function mobileOidcRedirectUri() {
  const redirectUri = String(process.env.OIDC_MOBILE_REDIRECT_URI || '').trim();
  if (!redirectUri) throw new Error('OIDC_MOBILE_REDIRECT_URI_REQUIRED');
  if (redirectUri !== 'opscore://auth/callback') throw new Error('OIDC_MOBILE_REDIRECT_URI_INVALID');
  let callback;
  try { callback = new URL(redirectUri); } catch { throw new Error('OIDC_MOBILE_REDIRECT_URI_INVALID'); }
  if (callback.protocol !== 'opscore:') throw new Error('OIDC_MOBILE_REDIRECT_URI_INVALID');
  if (callback.hostname !== 'auth') throw new Error('OIDC_MOBILE_REDIRECT_URI_INVALID');
  if (callback.pathname !== '/callback') throw new Error('OIDC_MOBILE_REDIRECT_URI_INVALID');
  if (callback.search || callback.hash || callback.username || callback.password) throw new Error('OIDC_MOBILE_REDIRECT_URI_INVALID');
  return redirectUri;
}

function createOwnerApprovalRequest(identity, origin) {
  return (async () => {
    const ownerEmail = String(process.env.OPSC_IDENTITY_OWNER_EMAIL || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) throw new Error('OWNER_APPROVAL_EMAIL_NOT_CONFIGURED');
    const redirectUri = String(process.env.OIDC_REDIRECT_URI || '').trim();
    let publicOrigin;
    try { publicOrigin = new URL(redirectUri).origin; } catch { throw new Error('OWNER_APPROVAL_PUBLIC_ORIGIN_NOT_CONFIGURED'); }
    if (config.nodeEnv === 'production' && !publicOrigin.startsWith('https://')) throw new Error('OWNER_APPROVAL_PUBLIC_ORIGIN_INVALID');
    const request = ownerApprovalLogin.createRequest({
      db: store.db, identity, origin,
      audit: event => console.info('auth.owner_approval.audit', JSON.stringify(event))
    });
    const link = publicOrigin + '/api/v1/auth/owner-approval#token=' + encodeURIComponent(request.ownerToken);
    try {
      const delivery = await require('./adapters/notifications').sendEmail({
        to: ownerEmail,
        subject: '[OpsCore] Sign-in approval required',
        text: [
          'An OpsCore sign-in attempt requires your explicit approval.',
          'Provider: ' + identity.provider,
          'Verified email: ' + identity.email,
          'Client: ' + origin,
          'Request: ' + request.id,
          'Expires: ' + request.expiresAt,
          '',
          'Review and explicitly approve or reject:',
          link,
          '',
          'No session or new account is created before approval.'
        ].join('\n')
      });
      if (!delivery || delivery.status !== 'accepted') throw new Error('OWNER_APPROVAL_EMAIL_NOT_ACCEPTED');
    } catch (error) {
      console.error('auth.owner_approval.email_failed', { code: String(error?.code || error?.message || 'UNKNOWN').slice(0, 100), requestId: request.id });
      throw new Error('OWNER_APPROVAL_EMAIL_DELIVERY_FAILED');
    }
    return Object.freeze({ requestId: request.id, resumeToken: request.resumeToken, expiresAt: request.expiresAt });
  })();
}

function createTenantJoinApprovalRequest(identity, organizationId) {
  return (async () => {
    const redirectUri = String(process.env.OIDC_REDIRECT_URI || '').trim();
    let publicOrigin;
    try { publicOrigin = new URL(redirectUri).origin; } catch { throw new Error('TENANT_JOIN_PUBLIC_ORIGIN_NOT_CONFIGURED'); }
    if (config.nodeEnv === 'production' && !publicOrigin.startsWith('https://')) throw new Error('TENANT_JOIN_PUBLIC_ORIGIN_INVALID');
    const approvers = tenantJoinRequests.listApproverEmails(store.db, organizationId);
    if (!approvers.length) throw new Error('ORGANIZATION_APPROVER_NOT_CONFIGURED');
    const request = tenantJoinRequests.createRequest({ db: store.db, identity, organizationId });
    const link = publicOrigin + '/api/v1/auth/tenant-join-approval#token=' + encodeURIComponent(request.adminToken);
    const message = [
      'A verified user requested membership in your OpsCore organization.',
      'Organization ID: ' + organizationId,
      'Verified email: ' + identity.email,
      'Identity provider: ' + identity.provider,
      'Request: ' + request.id,
      'Expires: ' + request.expiresAt,
      '',
      'Approve or reject this request:',
      link,
      '',
      'No user account, membership, role, or session has been created.'
    ].join('\n');
    const deliveries = await Promise.allSettled(approvers.map(to => require('./adapters/notifications').sendEmail({
      to, subject: '[OpsCore] Organization access request', text: message
    })));
    if (!deliveries.some(result => result.status === 'fulfilled' && result.value && result.value.status === 'accepted')) {
      tenantJoinRequests.expireRequest({ db: store.db, requestId: request.id });
      throw new Error('TENANT_JOIN_EMAIL_NOT_ACCEPTED');
    }
    return Object.freeze({ requestId: request.id, resumeToken: request.resumeToken, expiresAt: request.expiresAt });
  })();
}

function ownerApprovalAudit(event) {
  console.info('auth.owner_approval.audit', JSON.stringify(event));
}

async function notifyOwnerOfSuccessfulLogin({ email, provider, origin }) {
  const ownerEmail = String(process.env.OPSC_IDENTITY_OWNER_EMAIL || '').trim().toLowerCase();
  if (!ownerEmail) {
    console.warn('auth.login.success_notification_skipped', { reason: 'OWNER_EMAIL_NOT_CONFIGURED' });
    return;
  }
  try {
    const delivery = await require('./adapters/notifications').sendEmail({
      to: ownerEmail,
      subject: '[OpsCore] Successful sign-in',
      text: [
        'A user successfully signed in to OpsCore.',
        'Verified account email: ' + String(email || 'unavailable').slice(0, 254),
        'Provider: ' + String(provider || 'password').slice(0, 40),
        'Client: ' + String(origin || 'web').slice(0, 40),
        'Time (UTC): ' + new Date().toISOString(),
        '',
        'No password, session token, or authentication secret is included.'
      ].join('\\n')
    });
    if (!delivery || delivery.status !== 'accepted') throw new Error('EMAIL_DELIVERY_NOT_ACCEPTED');
    console.info('auth.login.success_notification_accepted', { provider: String(provider || 'password').slice(0, 40), origin: String(origin || 'web').slice(0, 40) });
  } catch (error) {
    // Notification delivery is best-effort and must never invalidate a valid session.
    console.error('auth.login.success_notification_failed', {
      code: String(error?.code || error?.message || 'UNKNOWN').slice(0, 100),
      provider: String(provider || 'password').slice(0, 40),
      origin: String(origin || 'web').slice(0, 40)
    });
  }
}
function escapeApprovalHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function mapTileOrigin() {
  const origin = resolveMapTileOrigin(process.env.OPSCORE_MAP_TILE_ORIGIN || '');
  return origin ? ' ' + origin : '';
}
function fail(res, err) {
  const map = {
    CONTROL_ACTION_INVALID: [
      422,
      'CONTROL_ACTION_INVALID'
    ],
    CONTROL_ACTION_FORBIDDEN: [
      403,
      'CONTROL_ACTION_FORBIDDEN'
    ],
    CONTROL_ACTION_TARGET_INVALID: [
      422,
      'CONTROL_ACTION_TARGET_INVALID'
    ],
    OTP_RATE_LIMITED: [429, 'OTP_RATE_LIMITED'],
    OTP_RESEND_RATE_LIMITED: [429, 'OTP_RESEND_RATE_LIMITED'],
    OTP_EMAIL_DELIVERY_FAILED: [503, 'OTP_EMAIL_DELIVERY_FAILED'],
    OTP_SERVER_CONFIGURATION_REQUIRED: [503, 'OTP_SERVER_CONFIGURATION_REQUIRED'],
    PASSWORD_LOGIN_DISABLED: [403, 'PASSWORD_LOGIN_DISABLED'],
    INVALID_CREDENTIALS: [
      401,
      'INVALID_CREDENTIALS'
    ],
    LOGIN_RATE_LIMITED: [
      429,
      'LOGIN_RATE_LIMITED'
    ],
    DEMO_RUNTIME_DISABLED: [404,'DEMO_RUNTIME_DISABLED'],
    SIMULATION_RUNTIME_DISABLED: [404,'SIMULATION_RUNTIME_DISABLED'],
    UNAUTHENTICATED: [
      401,
      'UNAUTHENTICATED'
    ],
    NO_ORGANIZATION: [
      403,
      'NO_ORGANIZATION'
    ],
    MULTIPLE_ORGANIZATIONS: [
      409,
      'MULTIPLE_ORGANIZATIONS'
    ],
    ORGANIZATION_ACCESS_FORBIDDEN: [
      403,
      'ORGANIZATION_ACCESS_FORBIDDEN'
    ],
    TENANT_MISMATCH: [
      403,
      'TENANT_MISMATCH'
    ],
    TENANT_CONTEXT_REQUIRED: [
      401,
      'TENANT_CONTEXT_REQUIRED'
    ],
    ROLE_WRITE_FORBIDDEN: [
      403,
      'ROLE_WRITE_FORBIDDEN'
    ],
    ORGANIZATION_READ_ONLY: [
      423,
      'ORGANIZATION_READ_ONLY'
    ],
    FORBIDDEN: [
      403,
      'FORBIDDEN'
    ],
    SECTOR_AUTHZ_SESSION_PRINCIPAL_REQUIRED: [401, 'SECTOR_AUTHZ_SESSION_PRINCIPAL_REQUIRED'],
    DATABASE_REQUIRED: [500, 'DATABASE_REQUIRED'],
    INVALID_INPUT: [422, 'INVALID_INPUT'],
    INVALID_ITEM_TYPE: [422, 'INVALID_ITEM_TYPE'],
    INVALID_ORDER_LINES: [422, 'INVALID_ORDER_LINES'],
    INVALID_RECEIPT_LINES: [422, 'INVALID_RECEIPT_LINES'],
    INVALID_TRACKING_URL: [422, 'INVALID_TRACKING_URL'],
    LOT_TRACKING_REQUIRED: [422, 'LOT_TRACKING_REQUIRED'],
    SERIAL_TRACKING_REQUIRED: [422, 'SERIAL_TRACKING_REQUIRED'],
    SERIAL_QUANTITY_MUST_BE_ONE: [422, 'SERIAL_QUANTITY_MUST_BE_ONE'],
    TRANSFER_DESTINATION_MUST_DIFFER: [422, 'TRANSFER_DESTINATION_MUST_DIFFER'],
    MINIMUM_ORDER_QUANTITY: [422, 'MINIMUM_ORDER_QUANTITY'],
    ORDER_CURRENCY_MISMATCH: [422, 'ORDER_CURRENCY_MISMATCH'],
    ITEM_LOT_TRACKING_DISABLED: [422, 'ITEM_LOT_TRACKING_DISABLED'],
    ITEM_SERIAL_TRACKING_DISABLED: [422, 'ITEM_SERIAL_TRACKING_DISABLED'],
    BIN_NOT_FOUND: [404, 'BIN_NOT_FOUND'],
    LOT_NOT_FOUND: [404, 'LOT_NOT_FOUND'],
    PURCHASE_ORDER_LINE_NOT_FOUND: [404, 'PURCHASE_ORDER_LINE_NOT_FOUND'],
    CUSTOMER_NOT_FOUND: [404, 'CUSTOMER_NOT_FOUND'],
    SUPPLIER_OFFER_UNAVAILABLE: [404, 'SUPPLIER_OFFER_UNAVAILABLE'],
    MARKETPLACE_ITEM_UNAVAILABLE: [404, 'MARKETPLACE_ITEM_UNAVAILABLE'],
    INSUFFICIENT_STOCK_FOR_ORDER: [409, 'INSUFFICIENT_STOCK_FOR_ORDER'],
    INSUFFICIENT_LOT_STOCK: [409, 'INSUFFICIENT_LOT_STOCK'],
    SERIAL_ALREADY_IN_STOCK: [409, 'SERIAL_ALREADY_IN_STOCK'],
    RESERVATION_STATE_CHANGED: [409, 'RESERVATION_STATE_CHANGED'],
    RESERVATION_BALANCE_INVARIANT_FAILED: [500, 'RESERVATION_BALANCE_INVARIANT_FAILED'],
    RESERVATION_CONSUMPTION_INVARIANT_FAILED: [500, 'RESERVATION_CONSUMPTION_INVARIANT_FAILED'],
    PURCHASE_ORDER_NOT_APPROVABLE: [409, 'PURCHASE_ORDER_NOT_APPROVABLE'],
    RECEIPT_EXCEEDS_ORDER: [409, 'RECEIPT_EXCEEDS_ORDER'],
    INVALID_ORDER_TRANSITION: [409, 'INVALID_ORDER_TRANSITION'],
    PICKING_NOT_COMPLETE: [409, 'PICKING_NOT_COMPLETE'],
    PICKING_NO_ACTIVE_RESERVATIONS: [409, 'PICKING_NO_ACTIVE_RESERVATIONS'],
    INVALID_PICKING_STATE: [409, 'INVALID_PICKING_STATE'],
    SHIPMENT_NOT_IN_TRANSIT: [409, 'SHIPMENT_NOT_IN_TRANSIT'],
    ORDER_STATE_CHANGED: [409, 'ORDER_STATE_CHANGED'],
    SUPPLIER_SELECTION_NOT_ALLOWED: [403, 'SUPPLIER_SELECTION_NOT_ALLOWED'],
    PORTAL_TOKEN_INVALID: [401, 'PORTAL_TOKEN_INVALID'],
    CUSTOMER_CASE_NOT_FOUND: [404, 'CUSTOMER_CASE_NOT_FOUND'],
    CASE_SITE_NOT_FOUND: [404, 'CASE_SITE_NOT_FOUND'],
    CASE_WORK_ORDER_NOT_FOUND: [404, 'CASE_WORK_ORDER_NOT_FOUND'],
    CYCLE_COUNT_NOT_FOUND: [404, 'CYCLE_COUNT_NOT_FOUND'],
    CYCLE_COUNT_LINE_NOT_FOUND: [404, 'CYCLE_COUNT_LINE_NOT_FOUND'],
    CYCLE_COUNT_TRACKED_LOT_NOT_FOUND: [404, 'CYCLE_COUNT_TRACKED_LOT_NOT_FOUND'],
    CANCELLATION_REQUEST_NOT_FOUND: [404, 'CANCELLATION_REQUEST_NOT_FOUND'],
    CUSTOMER_CASE_CLOSED: [409, 'CUSTOMER_CASE_CLOSED'],
    INVALID_CUSTOMER_CASE_TRANSITION: [409, 'INVALID_CUSTOMER_CASE_TRANSITION'],
    CYCLE_COUNT_BIN_SCOPE_UNSUPPORTED: [409, 'CYCLE_COUNT_BIN_SCOPE_UNSUPPORTED'],
    CYCLE_COUNT_TRACKED_LEDGER_RECONCILIATION_REQUIRED: [409, 'CYCLE_COUNT_TRACKED_LEDGER_RECONCILIATION_REQUIRED'],
    CYCLE_COUNT_TRACKED_LOT_DETAIL_MISSING: [409, 'CYCLE_COUNT_TRACKED_LOT_DETAIL_MISSING'],
    CYCLE_COUNT_TRACKED_LEDGER_NEGATIVE: [409, 'CYCLE_COUNT_TRACKED_LEDGER_NEGATIVE'],
    CYCLE_COUNT_NOT_EDITABLE: [409, 'CYCLE_COUNT_NOT_EDITABLE'],
    CYCLE_COUNT_TRACKED_ITEM_REQUIRED: [409, 'CYCLE_COUNT_TRACKED_ITEM_REQUIRED'],
    CYCLE_COUNT_LINE_ALREADY_EXISTS: [409, 'CYCLE_COUNT_LINE_ALREADY_EXISTS'],
    CYCLE_COUNT_NOT_DRAFT: [409, 'CYCLE_COUNT_NOT_DRAFT'],
    CYCLE_COUNT_LINES_INCOMPLETE: [409, 'CYCLE_COUNT_LINES_INCOMPLETE'],
    CYCLE_COUNT_STATE_CHANGED: [409, 'CYCLE_COUNT_STATE_CHANGED'],
    CYCLE_COUNT_NOT_SUBMITTED: [409, 'CYCLE_COUNT_NOT_SUBMITTED'],
    CYCLE_COUNT_APPROVER_MUST_DIFFER: [409, 'CYCLE_COUNT_APPROVER_MUST_DIFFER'],
    CYCLE_COUNT_STOCK_CHANGED_RECOUNT_REQUIRED: [409, 'CYCLE_COUNT_STOCK_CHANGED_RECOUNT_REQUIRED'],
    PACKING_NOT_COMPLETE: [409, 'PACKING_NOT_COMPLETE'],
    PACKING_QUANTITY_INCOMPLETE: [409, 'PACKING_QUANTITY_INCOMPLETE'],
    INVALID_PACKING_STATE: [409, 'INVALID_PACKING_STATE'],
    INVALID_PACKAGE_COUNT: [409, 'INVALID_PACKAGE_COUNT'],
    ORDER_REQUIRES_NO_PACKING: [409, 'ORDER_REQUIRES_NO_PACKING'],
    PACKAGE_LINES_REQUIRED: [409, 'PACKAGE_LINES_REQUIRED'],
    PACKAGE_ORDER_LINE_NOT_FOUND: [409, 'PACKAGE_ORDER_LINE_NOT_FOUND'],
    PACKED_QUANTITY_EXCEEDS_ORDER_LINE: [409, 'PACKED_QUANTITY_EXCEEDS_ORDER_LINE'],
    INVALID_PICK_LINES: [409, 'INVALID_PICK_LINES'],
    PICKING_ALREADY_COMPLETED: [409, 'PICKING_ALREADY_COMPLETED'],
    ORDER_REQUIRES_NO_PICKING: [409, 'ORDER_REQUIRES_NO_PICKING'],
    PICK_RESERVATION_NOT_ACTIVE: [409, 'PICK_RESERVATION_NOT_ACTIVE'],
    PICK_QUANTITY_EXCEEDS_RESERVATION: [409, 'PICK_QUANTITY_EXCEEDS_RESERVATION'],
    PICK_QUANTITY_EXCEEDS_ORDER_LINE: [409, 'PICK_QUANTITY_EXCEEDS_ORDER_LINE'],
    PICKING_QUANTITY_INCOMPLETE: [409, 'PICKING_QUANTITY_INCOMPLETE'],
    CANCELLATION_REQUEST_ALREADY_OPEN: [409, 'CANCELLATION_REQUEST_ALREADY_OPEN'],
    INVALID_CANCELLATION_DECISION: [409, 'INVALID_CANCELLATION_DECISION'],
    CANCELLATION_REQUEST_ALREADY_DECIDED: [409, 'CANCELLATION_REQUEST_ALREADY_DECIDED'],
    CANCELLED_ORDER_CANNOT_BE_INVOICED: [409, 'CANCELLED_ORDER_CANNOT_BE_INVOICED'],
    ORDER_NOT_ACCEPTED_FOR_INVOICE: [409, 'ORDER_NOT_ACCEPTED_FOR_INVOICE'],
    ORDER_IDEMPOTENCY_STATE_CHANGED: [409, 'ORDER_IDEMPOTENCY_STATE_CHANGED'],
    ORDER_INVOICE_TOTAL_MISMATCH: [409, 'ORDER_INVOICE_TOTAL_MISMATCH'],
    INVALID_CASE_PRIORITY: [422, 'INVALID_CASE_PRIORITY'],
    CYCLE_COUNT_LOT_CODE_REQUIRED: [422, 'CYCLE_COUNT_LOT_CODE_REQUIRED'],
    CYCLE_COUNT_SERIAL_NUMBER_REQUIRED: [422, 'CYCLE_COUNT_SERIAL_NUMBER_REQUIRED'],
    CYCLE_COUNT_SERIAL_QUANTITY_INVALID: [422, 'CYCLE_COUNT_SERIAL_QUANTITY_INVALID'],
    CYCLE_COUNT_LOT_IDENTITY_TOO_LONG: [422, 'CYCLE_COUNT_LOT_IDENTITY_TOO_LONG'],
    INVALID_COUNTED_QUANTITY: [422, 'INVALID_COUNTED_QUANTITY'],
    CYCLE_COUNT_LOT_DETAIL_REQUIRED: [422, 'CYCLE_COUNT_LOT_DETAIL_REQUIRED'],
    CYCLE_COUNT_UNEXPECTED_LOT_DETAIL: [422, 'CYCLE_COUNT_UNEXPECTED_LOT_DETAIL'],
    INVALID_PORTAL_PREFERENCE: [422, 'INVALID_PORTAL_PREFERENCE'],
    ORDER_LINES_REQUIRED: [422, 'ORDER_LINES_REQUIRED'],
    INVALID_PACKAGE_WEIGHT: [422, 'INVALID_PACKAGE_WEIGHT'],
    INVALID_PACKAGE_DIMENSIONS: [422, 'INVALID_PACKAGE_DIMENSIONS'],

    UNASSIGNED_RESOURCE_TYPE_INVALID: [422, 'UNASSIGNED_RESOURCE_TYPE_INVALID'],
    SECTOR_DISABLE_REASON_INVALID: [422, 'SECTOR_DISABLE_REASON_INVALID'],
    SECTOR_SITE_DISABLE_INPUT_INVALID: [422, 'SECTOR_SITE_DISABLE_INPUT_INVALID'],
    SECTOR_CONTEXT_REQUIRED: [422, 'SECTOR_CONTEXT_REQUIRED'],
    SECTOR_NOT_ACTIVE_OR_UNKNOWN: [422, 'SECTOR_NOT_ACTIVE_OR_UNKNOWN'],
    SECTOR_NOT_ENABLED_FOR_TENANT: [403, 'SECTOR_NOT_ENABLED_FOR_TENANT'],
    SECTOR_SITE_REQUIRED: [422, 'SECTOR_SITE_REQUIRED'],
    SECTOR_SITE_NOT_FOUND: [404, 'SECTOR_SITE_NOT_FOUND'],
    SECTOR_SITE_NOT_ASSIGNED: [403, 'SECTOR_SITE_NOT_ASSIGNED'],
    SECTOR_GRANT_MISSING: [403, 'SECTOR_GRANT_MISSING'],
    SECTOR_GRANT_INPUT_INVALID: [422, 'SECTOR_GRANT_INPUT_INVALID'],
    SECTOR_GRANT_MEMBER_NOT_FOUND: [404, 'SECTOR_GRANT_MEMBER_NOT_FOUND'],
    SECTOR_GRANT_ALREADY_ACTIVE: [409, 'SECTOR_GRANT_ALREADY_ACTIVE'],
    SECTOR_GRANT_REVOCATION_INPUT_INVALID: [422, 'SECTOR_GRANT_REVOCATION_INPUT_INVALID'],
    SECTOR_GRANT_NOT_FOUND: [404, 'SECTOR_GRANT_NOT_FOUND'],
    WAREHOUSE_SITE_REQUIRED: [422, 'WAREHOUSE_SITE_REQUIRED'],
    WAREHOUSE_SITE_ASSIGNMENT_REQUIRED: [403, 'WAREHOUSE_SITE_ASSIGNMENT_REQUIRED'],
    WAREHOUSE_ACCESS_REQUIRED: [403, 'WAREHOUSE_ACCESS_REQUIRED'],
    WAREHOUSE_NOT_FOUND: [404, 'WAREHOUSE_NOT_FOUND'],
    WAREHOUSE_ITEM_SECTOR_MISMATCH: [403, 'WAREHOUSE_ITEM_SECTOR_MISMATCH'],
    WAREHOUSE_MAPPING_INPUT_INVALID: [422, 'WAREHOUSE_MAPPING_INPUT_INVALID'],
    WAREHOUSE_ALREADY_SITE_ASSIGNED: [409, 'WAREHOUSE_ALREADY_SITE_ASSIGNED'],
    ITEM_MAPPING_INPUT_INVALID: [422, 'ITEM_MAPPING_INPUT_INVALID'],
    ITEM_NOT_FOUND: [404, 'ITEM_NOT_FOUND'],
    ITEM_ALREADY_SECTOR_ASSIGNED: [409, 'ITEM_ALREADY_SECTOR_ASSIGNED'],
    ITEM_PURCHASE_ORDER_SECTOR_CONFLICT: [409, 'ITEM_PURCHASE_ORDER_SECTOR_CONFLICT'],
    ITEM_SUPPLIER_SECTOR_CONFLICT: [409, 'ITEM_SUPPLIER_SECTOR_CONFLICT'],
    SUPPLIER_MAPPING_INPUT_INVALID: [422, 'SUPPLIER_MAPPING_INPUT_INVALID'],
    SUPPLIER_NOT_FOUND: [404, 'SUPPLIER_NOT_FOUND'],
    SUPPLIER_ALREADY_SECTOR_ASSIGNED: [409, 'SUPPLIER_ALREADY_SECTOR_ASSIGNED'],
    SUPPLIER_ITEM_SECTOR_MISMATCH: [409, 'SUPPLIER_ITEM_SECTOR_MISMATCH'],
    LEGACY_PART_MAPPING_REASON_REQUIRED: [422, 'LEGACY_PART_MAPPING_REASON_REQUIRED'],
    LEGACY_PART_NOT_FOUND: [404, 'LEGACY_PART_NOT_FOUND'],
    WMS_ITEM_NOT_FOUND: [404, 'WMS_ITEM_NOT_FOUND'],
    WMS_ITEM_NOT_ASSIGNED_AS_SPARE_PART_IN_SECTOR: [409, 'WMS_ITEM_NOT_ASSIGNED_AS_SPARE_PART_IN_SECTOR'],
    LEGACY_PART_SKU_OR_UNIT_MISMATCH: [409, 'LEGACY_PART_SKU_OR_UNIT_MISMATCH'],
    LEGACY_LOCATION_WMS_WAREHOUSE_SCOPE_MISMATCH: [409, 'LEGACY_LOCATION_WMS_WAREHOUSE_SCOPE_MISMATCH'],
    LEGACY_LOCATION_NOT_FOUND: [404, 'LEGACY_LOCATION_NOT_FOUND'],
    LEGACY_LOCATION_MAPPING_REASON_REQUIRED: [422, 'LEGACY_LOCATION_MAPPING_REASON_REQUIRED'],
    LEGACY_PART_MAPPING_REVOCATION_REASON_REQUIRED: [422, 'LEGACY_PART_MAPPING_REVOCATION_REASON_REQUIRED'],
    LEGACY_PART_MAPPING_NOT_FOUND: [404, 'LEGACY_PART_MAPPING_NOT_FOUND'],
    LEGACY_LOCATION_MAPPING_REVOCATION_REASON_REQUIRED: [422, 'LEGACY_LOCATION_MAPPING_REVOCATION_REASON_REQUIRED'],
    LEGACY_LOCATION_MAPPING_NOT_FOUND: [404, 'LEGACY_LOCATION_MAPPING_NOT_FOUND'],
    LEGACY_LOCATION_WMS_MAPPING_REQUIRED: [409, 'LEGACY_LOCATION_WMS_MAPPING_REQUIRED'],
    LEGACY_PART_WMS_ITEM_MAPPING_REQUIRED: [409, 'LEGACY_PART_WMS_ITEM_MAPPING_REQUIRED'],
    WMS_WORK_ORDER_RESERVATION_REFERENCE_MISSING: [409, 'WMS_WORK_ORDER_RESERVATION_REFERENCE_MISSING'],
    WMS_WORK_ORDER_RESERVATION_NOT_ACTIVE: [409, 'WMS_WORK_ORDER_RESERVATION_NOT_ACTIVE'],
    WMS_WORK_ORDER_RESERVATION_SCOPE_MISMATCH: [409, 'WMS_WORK_ORDER_RESERVATION_SCOPE_MISMATCH'],
    WMS_WORK_ORDER_RESERVATION_NOT_CONSUMED: [409, 'WMS_WORK_ORDER_RESERVATION_NOT_CONSUMED'],
    WMS_STOCK_BALANCE_NOT_FOUND: [404, 'WMS_STOCK_BALANCE_NOT_FOUND'],
    SUPPLIER_OFFERS_REQUIRE_ITEM_MAPPING_FIRST: [409, 'SUPPLIER_OFFERS_REQUIRE_ITEM_MAPPING_FIRST'],
    SUPPLIER_CROSS_SECTOR_MAPPING_FORBIDDEN: [409, 'SUPPLIER_CROSS_SECTOR_MAPPING_FORBIDDEN'],
    PURCHASE_ORDER_MAPPING_INPUT_INVALID: [422, 'PURCHASE_ORDER_MAPPING_INPUT_INVALID'],
    PURCHASE_ORDER_ALREADY_SECTOR_ASSIGNED: [409, 'PURCHASE_ORDER_ALREADY_SECTOR_ASSIGNED'],
    PURCHASE_ORDER_SECTOR_MAPPING_AMBIGUOUS: [409, 'PURCHASE_ORDER_SECTOR_MAPPING_AMBIGUOUS'],
    PURCHASE_ORDER_CROSS_SECTOR_FORBIDDEN: [409, 'PURCHASE_ORDER_CROSS_SECTOR_FORBIDDEN'],
    PURCHASE_ORDER_SUPPLIER_SECTOR_MISMATCH: [409, 'PURCHASE_ORDER_SUPPLIER_SECTOR_MISMATCH'],
    PURCHASE_ORDER_WAREHOUSE_SECTOR_MISMATCH: [403, 'PURCHASE_ORDER_WAREHOUSE_SECTOR_MISMATCH'],
    PURCHASE_ORDER_ITEM_SECTOR_MISMATCH: [403, 'PURCHASE_ORDER_ITEM_SECTOR_MISMATCH'],
    PURCHASE_ORDER_NOT_RECEIVABLE: [409, 'PURCHASE_ORDER_NOT_RECEIVABLE'],
    NOT_FOUND: [
      404,
      'NOT_FOUND'
    ],
    ORDER_NOT_FOUND: [404, 'NOT_FOUND'],
    PURCHASE_ORDER_NOT_FOUND: [404, 'NOT_FOUND'],
    BOOTSTRAP_FAILED: [400, 'BOOTSTRAP_FAILED'],
    BOOTSTRAP_NOT_PERSISTED: [500, 'BOOTSTRAP_NOT_PERSISTED'],
    ALREADY_BOOTSTRAPPED: [
      409,
      'ALREADY_BOOTSTRAPPED'
    ],
    PASSWORD_TOO_SHORT: [
      422,
      'PASSWORD_TOO_SHORT'
    ],
    PAYLOAD_TOO_LARGE: [
      413,
      'PAYLOAD_TOO_LARGE'
    ],
    INVALID_STATUS: [
      422,
      'INVALID_STATUS'
    ],
    INVALID_PRIORITY: [
      422,
      'INVALID_PRIORITY'
    ],
    TITLE_REQUIRED: [
      422,
      'TITLE_REQUIRED'
    ],
    INVALID_EMAIL: [
      422,
      'INVALID_EMAIL'
    ],
    INVALID_ROLE: [
      422,
      'INVALID_ROLE'
    ],
    INVITATION_INVALID: [
      422,
      'INVITATION_INVALID'
    ],
    WEBHOOK_HTTPS_REQUIRED: [
      422,
      'WEBHOOK_HTTPS_REQUIRED'
    ],
    WEBHOOK_URL_INVALID: [
      422,
      'WEBHOOK_URL_INVALID'
    ],
    WEBHOOK_TARGET_FORBIDDEN: [
      422,
      'WEBHOOK_TARGET_FORBIDDEN'
    ],
    WEBHOOK_SECRET_TOO_SHORT: [
      422,
      'WEBHOOK_SECRET_TOO_SHORT'
    ],
    ATTACHMENT_SIZE_INVALID: [
      422,
      'ATTACHMENT_SIZE_INVALID'
    ],
    CSV_TOO_LARGE: [
      413,
      'CSV_TOO_LARGE'
    ],
    INVALID_JSON: [
      422,
      'INVALID_JSON'
    ],
    DECISION_TYPE_INVALID: [422, 'DECISION_TYPE_INVALID'],
    DECISION_NOT_FOUND: [404, 'DECISION_NOT_FOUND'],
    SEARCH_QUERY_TOO_SHORT: [422, 'SEARCH_QUERY_TOO_SHORT'],
    FEATURE_FLAG_INVALID: [422, 'FEATURE_FLAG_INVALID'],
    RECOVERY_BUNDLE_INVALID: [422, 'RECOVERY_BUNDLE_INVALID'],
    RECOVERY_BUNDLE_TENANT_MISMATCH: [403, 'RECOVERY_BUNDLE_TENANT_MISMATCH'],
    INVALID_SCENARIO_DATE: [422, 'INVALID_SCENARIO_DATE'],
    SCENARIO_HORIZON_INVALID: [422, 'SCENARIO_HORIZON_INVALID'],
    SCENARIO_AVG_HOURS_INVALID: [422, 'SCENARIO_AVG_HOURS_INVALID'],
    SCENARIO_DAILY_HOURS_INVALID: [422, 'SCENARIO_DAILY_HOURS_INVALID'],
    SKILL_CERTIFICATION_INPUT_INVALID: [422, 'SKILL_CERTIFICATION_INPUT_INVALID'],
    SKILL_CERT_USER_NOT_IN_TENANT: [403, 'SKILL_CERT_USER_NOT_IN_TENANT'],
    CAPACITY_DAILY_HOURS_INVALID: [422, 'CAPACITY_DAILY_HOURS_INVALID'],
    SIMULATION_SCENARIO_INVALID: [422, 'SIMULATION_SCENARIO_INVALID'],
    GUARDRAIL_POLICY_INVALID: [422, 'GUARDRAIL_POLICY_INVALID'],
    GUARDRAIL_MAX_CHANGE_INVALID: [422, 'GUARDRAIL_MAX_CHANGE_INVALID'],
    AUTOPILOT_PROPOSAL_NOT_FOUND: [404, 'AUTOPILOT_PROPOSAL_NOT_FOUND'],
    AUTOPILOT_OUTCOME_REQUIRES_EXECUTED: [409, 'AUTOPILOT_OUTCOME_REQUIRES_EXECUTED'],
    AUTOPILOT_OUTCOME_INVALID: [422, 'AUTOPILOT_OUTCOME_INVALID'],
    AUTOPILOT_RECOVERY_TIME_INVALID: [422, 'AUTOPILOT_RECOVERY_TIME_INVALID'],
    SIMULATION_ACTOR_INVALID: [422, 'SIMULATION_ACTOR_INVALID'],

    SELF_SCHEDULE_TOKEN_INVALID: [401, 'SELF_SCHEDULE_TOKEN_INVALID'],
    SELF_SCHEDULE_SLOT_INVALID: [422, 'SELF_SCHEDULE_SLOT_INVALID'],
    INVALID_SELF_SCHEDULE_SLOT: [422, 'INVALID_SELF_SCHEDULE_SLOT'],
    TWIN_SNAPSHOT_NOT_FOUND: [404, 'TWIN_SNAPSHOT_NOT_FOUND'],
    DELIVERY_ASSIGNMENT_NOT_FOUND: [404, 'DELIVERY_ASSIGNMENT_NOT_FOUND'],
    SHIPMENT_NOT_FOUND: [404, 'SHIPMENT_NOT_FOUND'],
    DELIVERY_AGENT_NOT_FOUND: [404, 'DELIVERY_AGENT_NOT_FOUND'],
    DELIVERY_VEHICLE_NOT_FOUND: [404, 'DELIVERY_VEHICLE_NOT_FOUND'],
    DELIVERY_ASSIGNMENT_ACTIVE: [409, 'DELIVERY_ASSIGNMENT_ACTIVE'],
    DELIVERY_IDEMPOTENCY_RECORD_INVALID: [409, 'DELIVERY_IDEMPOTENCY_RECORD_INVALID'],
    DELIVERY_IDEMPOTENCY_CONFLICT: [409, 'DELIVERY_IDEMPOTENCY_CONFLICT'],
    INVALID_DELIVERY_TRANSITION: [409, 'INVALID_DELIVERY_TRANSITION'],
    SHIPMENT_NOT_ASSIGNABLE: [409, 'SHIPMENT_NOT_ASSIGNABLE'],
    ORDER_NOT_SHIPPED: [409, 'ORDER_NOT_SHIPPED'],
    DELIVERY_ASSIGNMENT_CONCURRENT_CHANGE: [409, 'DELIVERY_ASSIGNMENT_CONCURRENT_CHANGE'],
    DELIVERY_AGENT_USER_NOT_IN_TENANT: [403, 'DELIVERY_AGENT_USER_NOT_IN_TENANT'],
    DELIVERY_AGENT_CODE_INVALID: [422, 'DELIVERY_AGENT_CODE_INVALID'],
    DELIVERY_AGENT_PHONE_INVALID: [422, 'DELIVERY_AGENT_PHONE_INVALID'],
    DELIVERY_VEHICLE_CODE_INVALID: [422, 'DELIVERY_VEHICLE_CODE_INVALID'],
    DELIVERY_VEHICLE_PLATE_INVALID: [422, 'DELIVERY_VEHICLE_PLATE_INVALID'],
    DELIVERY_VEHICLE_TYPE_INVALID: [422, 'DELIVERY_VEHICLE_TYPE_INVALID'],
    DELIVERY_VEHICLE_CAPACITY_INVALID: [422, 'DELIVERY_VEHICLE_CAPACITY_INVALID'],
    GEOFENCE_NOT_FOUND: [404, 'GEOFENCE_NOT_FOUND'],
    GEOFENCE_TECHNICIAN_INVALID: [422, 'GEOFENCE_TECHNICIAN_INVALID'],
    METHOD_NOT_ALLOWED: [405, 'METHOD_NOT_ALLOWED'],
    URI_TOO_LONG: [
      414,
      'URI_TOO_LONG'
    ],
    INVALID_BOOTSTRAP: [
      422,
      'INVALID_BOOTSTRAP'
    ],
    RATE_LIMITED: [
      429,
      'RATE_LIMITED'
    ],
    INVALID_OPERATIONAL_JOB:[422,'INVALID_OPERATIONAL_JOB'], INVALID_OPERATIONAL_JOB_QUEUE:[422,'INVALID_OPERATIONAL_JOB_QUEUE'], OPERATIONAL_JOB_NOT_CLAIMED:[409,'OPERATIONAL_JOB_NOT_CLAIMED'], INVALID_SERVICE_LINE:[422,'INVALID_SERVICE_LINE'], SERVICE_LINE_CODE_EXISTS:[409,'SERVICE_LINE_CODE_EXISTS'], SERVICE_LINE_ASSIGNMENT_INVALID:[422,'SERVICE_LINE_ASSIGNMENT_INVALID'], MIGRATION_CUSTOMER_INVALID:[422,'MIGRATION_CUSTOMER_INVALID'], MIGRATION_TARGET_LINE_INVALID:[422,'MIGRATION_TARGET_LINE_INVALID'], MIGRATION_ALREADY_ON_TARGET:[409,'MIGRATION_ALREADY_ON_TARGET'], MIGRATION_ALREADY_ACTIVE:[409,'MIGRATION_ALREADY_ACTIVE'], MIGRATION_SOURCE_LINE_MISSING:[422,'MIGRATION_SOURCE_LINE_MISSING'], MIGRATION_NOT_READY:[409,'MIGRATION_NOT_READY'], MIGRATION_SOURCE_CHANGED:[409,'MIGRATION_SOURCE_CHANGED'], MIGRATION_PREFLIGHT_STALE:[409,'MIGRATION_PREFLIGHT_STALE'], MIGRATION_CUTOVER_FAILED:[409,'MIGRATION_CUTOVER_FAILED'], MIGRATION_POSTCHECK_FAILED:[409,'MIGRATION_POSTCHECK_FAILED'], MIGRATION_NOT_ROLLBACKABLE:[409,'MIGRATION_NOT_ROLLBACKABLE'], MIGRATION_TARGET_CHANGED:[409,'MIGRATION_TARGET_CHANGED'], RECONCILIATION_PROVIDER_INVALID:[422,'RECONCILIATION_PROVIDER_INVALID'],
    INVALID_API_KEY: [
      422,
      'INVALID_API_KEY'
    ],
    INVALID_ENTITY: [
      422,
      'INVALID_ENTITY'
    ],
    ALREADY_DELETED: [
      409,
      'ALREADY_DELETED'
    ],
    API_KEY_WILDCARD_FORBIDDEN: [
      403,
      'API_KEY_WILDCARD_FORBIDDEN'
    ],
    API_KEY_INVALID: [
      401,
      'API_KEY_INVALID'
    ],
    API_KEY_EXPIRED: [
      401,
      'API_KEY_EXPIRED'
    ],
    API_KEY_SCOPE_FORBIDDEN: [
      403,
      'API_KEY_SCOPE_FORBIDDEN'
    ],
    TENANT_MASTER_KEY_REQUIRED: [
      503,
      'TENANT_MASTER_KEY_REQUIRED'
    ],
    TENANT_MASTER_KEY_TOO_WEAK: [
      503,
      'TENANT_MASTER_KEY_TOO_WEAK'
    ],
    INVALID_ENTITLEMENTS: [
      422,
      'INVALID_ENTITLEMENTS'
    ],
    INVALID_USAGE: [
      422,
      'INVALID_USAGE'
    ],
    ENTITLEMENT_LIMIT_EXCEEDED: [
      409,
      'ENTITLEMENT_LIMIT_EXCEEDED'
    ],
    INVALID_CUSTOM_FIELD: [
      422,
      'INVALID_CUSTOM_FIELD'
    ],
    INVALID_SAVED_VIEW: [
      422,
      'INVALID_SAVED_VIEW'
    ],
    RESET_TOKEN_INVALID: [
      422,
      'RESET_TOKEN_INVALID'
    ],
    INVALID_TECHNICIAN: [
      422,
      'INVALID_TECHNICIAN'
    ],
    // Do not reveal whether a supplied technician belongs to another tenant;
    // the authenticated-technician binding uses the same safe not-found result.
    TECHNICIAN_IDENTITY_MISMATCH: [
      404,
      'TECHNICIAN_NOT_FOUND'
    ],
    // Tenant-scoped technician lookups deliberately use not-found semantics
    // so cross-tenant probes cannot enumerate users and never fall through to
    // the generic 400 BAD_REQUEST response.
    TECHNICIAN_NOT_FOUND: [
      404,
      'TECHNICIAN_NOT_FOUND'
    ],
    INVALID_SKILL: [
      422,
      'INVALID_SKILL'
    ],
    INVALID_APPOINTMENT: [
      422,
      'INVALID_APPOINTMENT'
    ],
    TECHNICIAN_CONFLICT: [
      409,
      'TECHNICIAN_CONFLICT'
    ],
    WORK_ORDER_ALREADY_SCHEDULED: [
      409,
      'WORK_ORDER_ALREADY_SCHEDULED'
    ],
    WORK_ORDER_NOT_SCHEDULABLE: [
      422,
      'WORK_ORDER_NOT_SCHEDULABLE'
    ],
    REVISIT_REASON_REQUIRED: [
      422,
      'REVISIT_REASON_REQUIRED'
    ],
    APPOINTMENT_TERMINAL_STATE: [
      409,
      'APPOINTMENT_TERMINAL_STATE'
    ],
    FAULT_TITLE_REQUIRED: [422, 'FAULT_TITLE_REQUIRED'],
    TRAIL_COORDINATE_INVALID: [422, 'TRAIL_COORDINATE_INVALID'],
    AUDIT_CHAIN_BROKEN: [500, 'AUDIT_CHAIN_BROKEN'],
    DOMAIN_MEMBERSHIP_FORBIDDEN: [403, 'DOMAIN_MEMBERSHIP_FORBIDDEN'],
    DOMAIN_SCOPE_FORBIDDEN: [403, 'DOMAIN_SCOPE_FORBIDDEN'],
    DOMAIN_FINGERPRINT_MISMATCH: [403, 'DOMAIN_FINGERPRINT_MISMATCH'],
    TENANT_QUERY_BUDGET_EXCEEDED: [429, 'TENANT_QUERY_BUDGET_EXCEEDED'],
    GATEWAY_CIRCUIT_OPEN: [503, 'GATEWAY_CIRCUIT_OPEN'],
    GEO_SCOPE_EMPTY: [403, 'GEO_SCOPE_EMPTY'],
    GEO_SCOPE_FORBIDDEN: [403, 'GEO_SCOPE_FORBIDDEN'],
    VIEWPORT_BBOX_INVALID: [422, 'VIEWPORT_BBOX_INVALID'],
    APPOINTMENT_CONCURRENT_UPDATE: [409, 'APPOINTMENT_CONCURRENT_UPDATE'],

    TRAIL_ACCURACY_INVALID: [422, 'TRAIL_ACCURACY_INVALID'],

    NOT_A_FAULT_TICKET: [422, 'NOT_A_FAULT_TICKET'],
    FAULT_TERMINAL_STATE: [409, 'FAULT_TERMINAL_STATE'],
    FAULT_CLOSE_REASON_REQUIRED: [422, 'FAULT_CLOSE_REASON_REQUIRED'],
    SYNC_BLOCK_INVALID: [422, 'SYNC_BLOCK_INVALID'],
    SYNC_PATH_UNAVAILABLE: [500, 'SYNC_PATH_UNAVAILABLE'],

    MIGRATION_BLOCKED_EN_ROUTE_APPOINTMENT: [
      409,
      'MIGRATION_BLOCKED_EN_ROUTE_APPOINTMENT'
    ],
    MIGRATION_TARGET_LINE_NOT_READY: [
      422,
      'MIGRATION_TARGET_LINE_NOT_READY'
    ],
    MIGRATION_ALREADY_COMPLETED: [
      409,
      'MIGRATION_ALREADY_COMPLETED'
    ],
    MIGRATION_TERMINAL_STATE: [
      409,
      'MIGRATION_TERMINAL_STATE'
    ],
    UNREACHABLE_REASON_REQUIRED: [
      422,
      'UNREACHABLE_REASON_REQUIRED'
    ],
    INVALID_DATE: [
      422,
      'INVALID_DATE'
    ],
    INVALID_PART: [
      422,
      'INVALID_PART'
    ],
    INVALID_QUANTITY: [
      422,
      'INVALID_QUANTITY'
    ],
    INSUFFICIENT_STOCK: [
      409,
      'INSUFFICIENT_STOCK'
    ],
    INVALID_PART_STATE: [
      422,
      'INVALID_PART_STATE'
    ],
    PORTAL_TOKEN_INVALID: [
      401,
      'PORTAL_TOKEN_INVALID'
    ],
    INVALID_SIGNOFF: [
      422,
      'INVALID_SIGNOFF'
    ],
    INVALID_SYNC_BATCH: [
      422,
      'INVALID_SYNC_BATCH'
    ],
    INVALID_SYNC_EVENT: [
      422,
      'INVALID_SYNC_EVENT'
    ],
    INVALID_APPOINTMENT_STATUS: [
      422,
      'INVALID_APPOINTMENT_STATUS'
    ],
    INVALID_GPS: [
      422,
      'INVALID_GPS'
    ],
    INVALID_GPS_ACCURACY: [
      422,
      'INVALID_GPS_ACCURACY'
    ],
    CHECKIN_SITE_LOCATION_REQUIRED: [
      422,
      'CHECKIN_SITE_LOCATION_REQUIRED'
    ],
    CHECKIN_OUTSIDE_SITE_RADIUS: [
      422,
      'CHECKIN_OUTSIDE_SITE_RADIUS'
    ],
    CHECKIN_NOT_ALLOWED: [
      409,
      'CHECKIN_NOT_ALLOWED'
    ],
    APPOINTMENT_STATE_FORBIDDEN: [
      409,
      'APPOINTMENT_STATE_FORBIDDEN'
    ],
    ATTACHMENT_INVALID_BASE64: [
      422,
      'ATTACHMENT_INVALID_BASE64'
    ],
    ATTACHMENT_SHA256_INVALID: [
      422,
      'ATTACHMENT_SHA256_INVALID'
    ],
    EVIDENCE_CHUNK_INVALID: [
      422,
      'EVIDENCE_CHUNK_INVALID'
    ],
    EVIDENCE_UPLOAD_CLOSED: [
      409,
      'EVIDENCE_UPLOAD_CLOSED'
    ],
    EVIDENCE_CHUNK_SIZE_INVALID: [
      422,
      'EVIDENCE_CHUNK_SIZE_INVALID'
    ],
    EVIDENCE_CHUNK_CONFLICT: [
      409,
      'EVIDENCE_CHUNK_CONFLICT'
    ],
    EVIDENCE_UPLOAD_INCOMPLETE: [
      409,
      'EVIDENCE_UPLOAD_INCOMPLETE'
    ],
    EVIDENCE_CHUNKS_GAPPED: [
      409,
      'EVIDENCE_CHUNKS_GAPPED'
    ],
    OUTBOX_NOT_CLAIMABLE: [
      409,
      'OUTBOX_NOT_CLAIMABLE'
    ],
    ATTACHMENT_TYPE_INVALID: [
      422,
      'ATTACHMENT_TYPE_INVALID'
    ],
    ATTACHMENT_SIGNATURE_MISMATCH: [
      422,
      'ATTACHMENT_SIGNATURE_MISMATCH'
    ],
    ATTACHMENT_MIME_MISMATCH: [
      422,
      'ATTACHMENT_MIME_MISMATCH'
    ],
    ATTACHMENT_CONTENT_INVALID: [
      422,
      'ATTACHMENT_CONTENT_INVALID'
    ],
    INVALID_DATE: [
      422,
      'INVALID_DATE'
    ],
    RESCHEDULE_REASON_REQUIRED: [
      422,
      'RESCHEDULE_REASON_REQUIRED'
    ],
    TIMEOUT: [
      504,
      'TIMEOUT'
    ],
    INVALID_IDEMPOTENCY_KEY: [422, 'INVALID_IDEMPOTENCY_KEY'],
    OSRM_NOT_CONFIGURED: [503, 'OSRM_NOT_CONFIGURED'],
    OSRM_TIMEOUT: [504, 'OSRM_TIMEOUT'],
    OSRM_HTTP_ERROR: [502, 'OSRM_HTTP_ERROR'],
    OSRM_ROUTE_FAILED: [422, 'OSRM_ROUTE_FAILED'],
    INVALID_OSRM_PROFILE: [422, 'INVALID_OSRM_PROFILE'],
    OSRM_BASE_URL_INVALID: [422,'OSRM_BASE_URL_INVALID'],
    OSRM_HOST_NOT_ALLOWLISTED: [403,'OSRM_HOST_NOT_ALLOWLISTED'],
    OSRM_OWNER_OPERATED_PROVIDER_REQUIRED: [403,'OSRM_OWNER_OPERATED_PROVIDER_REQUIRED'],
    OSRM_HOST_UNRESOLVED: [502,'OSRM_HOST_UNRESOLVED'],
    OSRM_INVALID_JSON: [502,'OSRM_INVALID_JSON'],
    OSRM_RESPONSE_TOO_LARGE: [502,'OSRM_RESPONSE_TOO_LARGE'],
    FIREWALL_METHOD_BLOCKED: [405,'FIREWALL_METHOD_BLOCKED'],
    FIREWALL_URI_TOO_LONG: [414,'FIREWALL_URI_TOO_LONG'],
    FIREWALL_REQUEST_BLOCKED: [403,'FIREWALL_REQUEST_BLOCKED'],
    FIREWALL_HEADER_BLOCKED: [431,'FIREWALL_HEADER_BLOCKED'],
    FIREWALL_BODY_BLOCKED: [413,'FIREWALL_BODY_BLOCKED'],
    FIREWALL_RATE_LIMITED: [429,'FIREWALL_RATE_LIMITED'],
    PRODUCTION_HOLD_ACTIVE: [503,'PRODUCTION_HOLD_ACTIVE'],
    PRODUCTION_RELEASE_NOT_VERIFIED: [503,'PRODUCTION_RELEASE_NOT_VERIFIED'],
    FIRST_TIME_RIGHT_REQUIRED: [409,'FIRST_TIME_RIGHT_REQUIRED'],
    INVALID_ROUTE_COORDINATES: [422, 'INVALID_ROUTE_COORDINATES'],
    TIME_WINDOW_TOO_LONG: [422, 'TIME_WINDOW_TOO_LONG'],
    STRIPE_NOT_CONFIGURED: [503, 'STRIPE_NOT_CONFIGURED'],
    PAYMENT_PROVIDER_DISABLED: [409, 'PAYMENT_PROVIDER_DISABLED'],
    STRIPE_API_ERROR: [502, 'STRIPE_API_ERROR'],
    INVOICE_PAYMENT_COMPLETE: [409, 'INVOICE_PAYMENT_COMPLETE'],
    TECHNICIAN_LOCATION_REQUIRED: [
      422,
      'TECHNICIAN_LOCATION_REQUIRED'
    ],
    INVALID_WORKFLOW: [
      422,
      'INVALID_WORKFLOW'
    ],
    INVALID_WORKFLOW_TRANSITION: [
      422,
      'INVALID_WORKFLOW_TRANSITION'
    ],
    WORKFLOW_TRANSITION_FORBIDDEN: [
      409,
      'WORKFLOW_TRANSITION_FORBIDDEN'
    ],
    INVALID_ESCALATION_RULE: [
      422,
      'INVALID_ESCALATION_RULE'
    ],
    INVALID_PROCEDURE: [
      422,
      'INVALID_PROCEDURE'
    ],
    INVALID_STEP: [
      422,
      'INVALID_STEP'
    ],
    INVALID_PROCEDURE_EVIDENCE: [
      422,
      'INVALID_PROCEDURE_EVIDENCE'
    ],
    PROCEDURE_ORDER_REQUIRED: [
      409,
      'PROCEDURE_ORDER_REQUIRED'
    ],
    INVALID_COMPLETION_POLICY: [
      422,
      'INVALID_COMPLETION_POLICY'
    ],
    COMPLETION_GATE_BLOCKED: [
      409,
      'COMPLETION_GATE_BLOCKED'
    ],
    INVALID_FINANCIAL_SETTINGS: [
      422,
      'INVALID_FINANCIAL_SETTINGS'
    ],
    INVALID_FINANCIAL_INPUT: [
      422,
      'INVALID_FINANCIAL_INPUT'
    ],
    INVALID_CONTRACT: [
      422,
      'INVALID_CONTRACT'
    ],
    INVALID_WARRANTY: [
      422,
      'INVALID_WARRANTY'
    ],
    INVALID_MAINTENANCE_PLAN: [
      422,
      'INVALID_MAINTENANCE_PLAN'
    ],
    INVALID_SAFETY_CHECKLIST: [
      422,
      'INVALID_SAFETY_CHECKLIST'
    ],
    INVALID_SAFETY_ACK: [
      422,
      'INVALID_SAFETY_ACK'
    ],
    SAFETY_STOP_WORK: [
      409,
      'SAFETY_STOP_WORK'
    ],
    INVALID_SITE: [
      422,
      'INVALID_SITE'
    ],
    INVALID_ASSET_EVENT: [
      422,
      'INVALID_ASSET_EVENT'
    ],
    INVALID_WORK_ORDER: [
      422,
      'INVALID_WORK_ORDER'
    ],
    INVALID_EVENT_TIME: [
      422,
      'INVALID_EVENT_TIME'
    ],
    INVALID_SAFETY_EVIDENCE: [
      422,
      'INVALID_SAFETY_EVIDENCE'
    ],
    WEBHOOK_ENCRYPTION_KEY_REQUIRED: [
      503,
      'WEBHOOK_ENCRYPTION_KEY_REQUIRED'
    ],
    SECRET_CIPHERTEXT_INVALID: [
      500,
      'SECRET_CIPHERTEXT_INVALID'
    ],
    EVIDENCE_INTEGRITY_MISMATCH: [
      409,
      'EVIDENCE_INTEGRITY_MISMATCH'
    ],
    SYNC_IDEMPOTENCY_CONFLICT: [
      409,
      'SYNC_IDEMPOTENCY_CONFLICT'
    ],
    IDEMPOTENCY_KEY_REQUIRED: [
      400,
      'IDEMPOTENCY_KEY_REQUIRED'
    ],
    IDEMPOTENCY_KEY_REUSED: [
      409,
      'IDEMPOTENCY_KEY_REUSED'
    ],
    IDENTITY_PROVIDER_UNAVAILABLE: [503,'IDENTITY_PROVIDER_UNAVAILABLE'],
    OIDC_MOBILE_STATE_INVALID: [401,'OIDC_MOBILE_STATE_INVALID'],
    OIDC_MOBILE_STATE_SIGNATURE_INVALID: [401,'OIDC_MOBILE_STATE_SIGNATURE_INVALID'],
    OIDC_MOBILE_STATE_BINDING_MISMATCH: [401,'OIDC_MOBILE_STATE_BINDING_MISMATCH'],
    OIDC_MOBILE_STATE_EXPIRED: [401,'OIDC_MOBILE_STATE_EXPIRED'],
    OIDC_MOBILE_PKCE_BINDING_MISMATCH: [401,'OIDC_MOBILE_PKCE_BINDING_MISMATCH'],
    OIDC_SERVER_CONFIGURATION_REQUIRED: [503,'OIDC_SERVER_CONFIGURATION_REQUIRED'],
    OIDC_CONFIGURATION_REQUIRED: [503,'OIDC_CONFIGURATION_REQUIRED'],
    OIDC_ISSUER_INVALID: [503,'OIDC_ISSUER_INVALID'],
    OIDC_ISSUER_TLS_REQUIRED: [503,'OIDC_ISSUER_TLS_REQUIRED'],
    OIDC_JWKS_URI_INVALID: [503,'OIDC_JWKS_URI_INVALID'],
    OIDC_JWKS_TLS_REQUIRED: [503,'OIDC_JWKS_TLS_REQUIRED'],
    OIDC_PROVIDER_TIMEOUT: [503,'OIDC_PROVIDER_TIMEOUT'],
    OIDC_USER_NOT_PROVISIONED: [403,'OIDC_USER_NOT_PROVISIONED'],
    OIDC_IDENTITY_NOT_LINKED: [403,'OIDC_IDENTITY_NOT_LINKED'],
    OIDC_IDENTITY_BOUND_TO_OTHER_USER: [409,'OIDC_IDENTITY_BOUND_TO_OTHER_USER'],
    OIDC_EMAIL_CHANGED_REQUIRES_RELINK: [403,'OIDC_EMAIL_CHANGED_REQUIRES_RELINK'],
    OIDC_VERIFIED_EMAIL_REQUIRED: [401,'OIDC_VERIFIED_EMAIL_REQUIRED'],
    OIDC_TOKEN_EXPIRED: [401,'OIDC_TOKEN_EXPIRED'],
    OIDC_SIGNATURE_INVALID: [401,'OIDC_SIGNATURE_INVALID'],
    OIDC_CLAIM_ISS_INVALID: [401,'OIDC_CLAIM_ISS_INVALID'],
    OIDC_CLAIM_AUD_INVALID: [401,'OIDC_CLAIM_AUD_INVALID'],
    OIDC_CLAIM_AZP_INVALID: [401,'OIDC_CLAIM_AZP_INVALID'],
    OIDC_NONCE_MISMATCH: [401,'OIDC_NONCE_MISMATCH'],
    OIDC_SIGNING_KEY_NOT_FOUND: [401,'OIDC_SIGNING_KEY_NOT_FOUND'],
    OIDC_JWK_INVALID: [401,'OIDC_JWK_INVALID'],
    OIDC_ALGORITHM_FORBIDDEN: [401,'OIDC_ALGORITHM_FORBIDDEN'],
    OIDC_SUBJECT_MISSING: [401,'OIDC_SUBJECT_MISSING'],
    OWNER_APPROVAL_EMAIL_NOT_CONFIGURED: [503,'OWNER_APPROVAL_EMAIL_NOT_CONFIGURED'],
    OWNER_APPROVAL_PUBLIC_ORIGIN_NOT_CONFIGURED: [503,'OWNER_APPROVAL_PUBLIC_ORIGIN_NOT_CONFIGURED'],
    OWNER_APPROVAL_PUBLIC_ORIGIN_INVALID: [503,'OWNER_APPROVAL_PUBLIC_ORIGIN_INVALID'],
    OWNER_APPROVAL_EMAIL_DELIVERY_FAILED: [503,'OWNER_APPROVAL_EMAIL_DELIVERY_FAILED'],
    APPROVAL_SCHEMA_MIGRATION_REQUIRED: [503,'APPROVAL_SCHEMA_MIGRATION_REQUIRED'],
    APPROVAL_PENDING_OWNER_DECISION: [403,'APPROVAL_PENDING_OWNER_DECISION'],
    APPROVAL_REQUEST_EXPIRED: [410,'APPROVAL_REQUEST_EXPIRED'],
    APPROVAL_REQUEST_NOT_FOUND: [404,'APPROVAL_REQUEST_NOT_FOUND'],
    APPROVAL_REJECTED: [403,'APPROVAL_REJECTED'],
    APPROVAL_TOKEN_ALREADY_USED: [409,'APPROVAL_TOKEN_ALREADY_USED'],
    APPROVAL_IDENTITY_MISMATCH: [409,'APPROVAL_IDENTITY_MISMATCH'],
    APPROVAL_DECISION_INVALID: [400,'APPROVAL_DECISION_INVALID'],
    APPROVAL_AUDIT_WRITE_FAILED: [500,'APPROVAL_AUDIT_WRITE_FAILED'],
    APPROVAL_RESUME_TOKEN_PERSIST_FAILED: [500,'APPROVAL_RESUME_TOKEN_PERSIST_FAILED'],
    APPROVAL_SESSION_ISSUE_FAILED: [503,'APPROVAL_SESSION_ISSUE_FAILED'],
    APPROVAL_SESSION_FACTORY_REQUIRED: [500,'APPROVAL_SESSION_FACTORY_REQUIRED'],
    APPROVAL_STATE_INVALID: [409,'APPROVAL_STATE_INVALID'],
    APPROVAL_TOKEN_INVALID: [400,'APPROVAL_TOKEN_INVALID'],
    APPROVAL_RESUME_TOKEN_INVALID: [400,'APPROVAL_RESUME_TOKEN_INVALID'],
    APPROVAL_ORIGIN_INVALID: [400,'APPROVAL_ORIGIN_INVALID'],
    APPROVAL_DB_REQUIRED: [500,'APPROVAL_DB_REQUIRED'],
    APPROVAL_AUDIT_SINK_REQUIRED: [500,'APPROVAL_AUDIT_SINK_REQUIRED'],
    APPROVAL_EXPIRED: [410,'APPROVAL_EXPIRED'],
    OIDC_IDENTITY_INVALID: [401,'OIDC_IDENTITY_INVALID'],
    OIDC_LOCAL_LOGIN_FORBIDDEN: [403,'OIDC_LOCAL_LOGIN_FORBIDDEN'],
    AUTH_MODE_OIDC_REQUIRED: [400,'AUTH_MODE_OIDC_REQUIRED'],
    SIGNOFF_WORK_ORDER_CLOSED: [409,'SIGNOFF_WORK_ORDER_CLOSED'],
    SIGNOFF_CHALLENGE_INVALID: [422,'SIGNOFF_CHALLENGE_INVALID'],
    SIGNOFF_CHALLENGE_INVALID_OR_REPLAYED: [409,'SIGNOFF_CHALLENGE_INVALID_OR_REPLAYED'],
    SIGNOFF_CHALLENGE_EXPIRED: [409,'SIGNOFF_CHALLENGE_EXPIRED'],
    SIGNOFF_CHALLENGE_ACTOR_MISMATCH: [403,'SIGNOFF_CHALLENGE_ACTOR_MISMATCH'],
    SIGNOFF_DOCUMENT_MISMATCH: [409,'SIGNOFF_DOCUMENT_MISMATCH'],
    SIGNOFF_CHALLENGE_REPLAYED: [409,'SIGNOFF_CHALLENGE_REPLAYED'],
    SIGNOFF_CHALLENGE_REQUIRED: [422,'SIGNOFF_CHALLENGE_REQUIRED'],
    SIGNOFF_ASSURANCE_INVALID: [422,'SIGNOFF_ASSURANCE_INVALID'],
    AUTH_MODE_INVALID: [
      500,
      'AUTH_MODE_INVALID'
    ],
    INVALID_ORG_UNIT: [
      422,
      'INVALID_ORG_UNIT'
    ],
    IMPORT_VALIDATION_FAILED: [
      422,
      'IMPORT_VALIDATION_FAILED'
    ],
    INVALID_JSON_IMPORT: [
      422,
      'INVALID_JSON_IMPORT'
    ],
    INVALID_ROUTE_PLAN: [
      422,
      'INVALID_ROUTE_PLAN'
    ],
    ROUTE_PLAN_TOO_LARGE: [
      413,
      'ROUTE_PLAN_TOO_LARGE'
    ],
    STRIPE_WEBHOOK_NOT_CONFIGURED: [
      503,
      'STRIPE_WEBHOOK_NOT_CONFIGURED'
    ],
    STRIPE_SIGNATURE_INVALID: [
      400,
      'STRIPE_SIGNATURE_INVALID'
    ],
    STRIPE_SIGNATURE_EXPIRED: [
      400,
      'STRIPE_SIGNATURE_EXPIRED'
    ],
    STRIPE_ORGANIZATION_UNRESOLVED: [
      422,
      'STRIPE_ORGANIZATION_UNRESOLVED'
    ],
    INVALID_CUSTOMER: [
      422,
      'INVALID_CUSTOMER'
    ],
    INVALID_CURRENCY: [
      422,
      'INVALID_CURRENCY'
    ],
    INVALID_COMMERCIAL_LINES: [
      422,
      'INVALID_COMMERCIAL_LINES'
    ],
    INVALID_COMMERCIAL_LINE: [
      422,
      'INVALID_COMMERCIAL_LINE'
    ],
    INVALID_ESTIMATE_TRANSITION: [
      409,
      'INVALID_ESTIMATE_TRANSITION'
    ],
    ESTIMATE_EXPIRED: [
      409,
      'ESTIMATE_EXPIRED'
    ],
    ESTIMATE_NOT_ACCEPTED: [
      409,
      'ESTIMATE_NOT_ACCEPTED'
    ],
    CUSTOMER_MISMATCH: [
      422,
      'CUSTOMER_MISMATCH'
    ],
    INVALID_INVOICE_TRANSITION: [
      409,
      'INVALID_INVOICE_TRANSITION'
    ],
    INVOICE_REFUND_REQUIRED: [409, 'INVOICE_REFUND_REQUIRED'],
    REFUND_REQUIRED_BEFORE_CANCELLATION: [409, 'REFUND_REQUIRED_BEFORE_CANCELLATION'],
    ORDER_CANCELLATION_NOT_ALLOWED: [409, 'ORDER_CANCELLATION_NOT_ALLOWED'],
    RETURN_AUTHORIZATION_REQUIRED: [409, 'RETURN_AUTHORIZATION_REQUIRED'],
    INVOICE_PAYMENT_INCOMPLETE: [
      409,
      'INVOICE_PAYMENT_INCOMPLETE'
    ],
    INVOICE_PAYMENT_NOT_ALLOWED: [
      409,
      'INVOICE_PAYMENT_NOT_ALLOWED'
    ],
    INVALID_PAYMENT_AMOUNT: [
      422,
      'INVALID_PAYMENT_AMOUNT'
    ],
    PAYMENT_EXCEEDS_BALANCE: [
      409,
      'PAYMENT_EXCEEDS_BALANCE'
    ],
    INVALID_ASSET: [
      422,
      'INVALID_ASSET'
    ],
    INVALID_ASSIGNEE: [
      422,
      'INVALID_ASSIGNEE'
    ],
    INVALID_STRIPE_CUSTOMER: [
      422,
      'INVALID_STRIPE_CUSTOMER'
    ],
    INVALID_STRIPE_SUBSCRIPTION: [
      422,
      'INVALID_STRIPE_SUBSCRIPTION'
    ],
    STRIPE_CUSTOMER_ALREADY_LINKED: [
      409,
      'STRIPE_CUSTOMER_ALREADY_LINKED'
    ],
    STRIPE_EVENT_PAYLOAD_CONFLICT: [
      409,
      'STRIPE_EVENT_PAYLOAD_CONFLICT'
    ],
    STRIPE_SUBSCRIPTION_MISMATCH: [
      409,
      'STRIPE_SUBSCRIPTION_MISMATCH'
    ],
    STRIPE_EVENT_INVALID_TIMESTAMP: [
      400,
      'STRIPE_EVENT_INVALID_TIMESTAMP'
    ],
    STRIPE_PAYMENT_INTENT_INVALID: [400, 'STRIPE_PAYMENT_INTENT_INVALID'],
    STRIPE_PAYMENT_CURRENCY_MISMATCH: [409, 'STRIPE_PAYMENT_CURRENCY_MISMATCH'],
    STRIPE_PAYMENT_AMOUNT_MISMATCH: [409, 'STRIPE_PAYMENT_AMOUNT_MISMATCH'],
    STRIPE_PAYMENT_EVENT_IDEMPOTENCY_CONFLICT: [409, 'STRIPE_PAYMENT_EVENT_IDEMPOTENCY_CONFLICT'],
    INVALID_CONFLICT_ACTION: [422,'INVALID_CONFLICT_ACTION'],
    CONFLICT_RETRY_FORBIDDEN: [409,'CONFLICT_RETRY_FORBIDDEN'],
    TIME_ENTRY_ALREADY_RUNNING: [409,'TIME_ENTRY_ALREADY_RUNNING'],
    INVALID_TIME_RANGE: [422,'INVALID_TIME_RANGE'],
    TIME_ENTRY_TOO_LONG: [422,'TIME_ENTRY_TOO_LONG'],
    TECHNICIAN_PROFILE_REQUIRED: [422,'TECHNICIAN_PROFILE_REQUIRED'],
    TIME_ENTRY_ALREADY_STOPPED: [409,'TIME_ENTRY_ALREADY_STOPPED'],
    INVALID_RATE_LIMIT: [422,'INVALID_RATE_LIMIT'],
    SYNC_CONFLICT_ALREADY_RESOLVED: [409,'SYNC_CONFLICT_ALREADY_RESOLVED'],
    AI_PROVIDER_NOT_CONFIGURED: [503,'AI_PROVIDER_NOT_CONFIGURED'],
    AI_PROVIDER_INVALID_RESPONSE: [502,'AI_PROVIDER_INVALID_RESPONSE'],
    AI_PROVIDER_EMPTY_OUTPUT: [502,'AI_PROVIDER_EMPTY_OUTPUT'],
    AI_PROVIDER_INVALID_JSON: [502,'AI_PROVIDER_INVALID_JSON'],
    CONTACT_CENTER_DISABLED: [404,'CONTACT_CENTER_DISABLED'],
    CONTACT_CENTER_ENCRYPTION_NOT_CONFIGURED: [503,'CONTACT_CENTER_ENCRYPTION_NOT_CONFIGURED'],
    CONTACT_CENTER_ENCRYPTION_KEY_ID_INVALID: [500,'CONTACT_CENTER_ENCRYPTION_KEY_ID_INVALID'],
    CONTACT_CENTER_ENCRYPTION_KEY_VERSION_MISMATCH: [503,'CONTACT_CENTER_ENCRYPTION_KEY_VERSION_MISMATCH'],
    CONTACT_CENTER_CIPHERTEXT_INTEGRITY_FAILURE: [500,'CONTACT_CENTER_CIPHERTEXT_INTEGRITY_FAILURE'],
    CONTACT_CENTER_LANGUAGE_INVALID: [422,'CONTACT_CENTER_LANGUAGE_INVALID'],
    CONTACT_CENTER_CONSENT_REQUIRED: [422,'CONTACT_CENTER_CONSENT_REQUIRED'],
    CONTACT_CENTER_CHANNEL_INVALID: [422,'CONTACT_CENTER_CHANNEL_INVALID'],
    CONTACT_CENTER_CHANNEL_MISMATCH: [409,'CONTACT_CENTER_CHANNEL_MISMATCH'],
    CONTACT_CENTER_CONVERSATION_NOT_FOUND: [404,'CONTACT_CENTER_CONVERSATION_NOT_FOUND'],
    CONTACT_CENTER_CONVERSATION_CLOSED: [409,'CONTACT_CENTER_CONVERSATION_CLOSED'],
    CONTACT_CENTER_HUMAN_TAKEOVER_ACTIVE: [409,'CONTACT_CENTER_HUMAN_TAKEOVER_ACTIVE'],
    CONTACT_CENTER_MESSAGE_INVALID: [422,'CONTACT_CENTER_MESSAGE_INVALID'],
    CONTACT_CENTER_DUPLICATE_MESSAGE: [409,'CONTACT_CENTER_DUPLICATE_MESSAGE'],
    CONTACT_CENTER_MESSAGE_IN_PROGRESS: [409,'CONTACT_CENTER_MESSAGE_IN_PROGRESS'],
    CONTACT_CENTER_IDEMPOTENCY_KEY_REQUIRED: [422,'CONTACT_CENTER_IDEMPOTENCY_KEY_REQUIRED'],
    CONTACT_CENTER_PROVIDER_NOT_CONFIGURED: [503,'CONTACT_CENTER_PROVIDER_NOT_CONFIGURED'],
    CONTACT_CENTER_MODEL_NOT_CONFIGURED: [503,'CONTACT_CENTER_MODEL_NOT_CONFIGURED'],
    CONTACT_CENTER_AI_PROVIDER_ERROR: [502,'CONTACT_CENTER_AI_PROVIDER_ERROR'],
    CONTACT_CENTER_AI_OUTPUT_INVALID: [502,'CONTACT_CENTER_AI_OUTPUT_INVALID'],
    CONTACT_CENTER_AI_TIMEOUT: [504,'CONTACT_CENTER_AI_TIMEOUT'],
    CONTACT_CENTER_AI_RATE_LIMITED: [429,'CONTACT_CENTER_AI_RATE_LIMITED'],
    CONTACT_CENTER_REALTIME_MODEL_NOT_CONFIGURED: [503,'CONTACT_CENTER_REALTIME_MODEL_NOT_CONFIGURED'],
    CONTACT_CENTER_REALTIME_PROVIDER_ERROR: [502,'CONTACT_CENTER_REALTIME_PROVIDER_ERROR'],
    CONTACT_CENTER_REALTIME_TIMEOUT: [504,'CONTACT_CENTER_REALTIME_TIMEOUT'],
    CONTACT_CENTER_HANDOFF_REASON_INVALID: [422,'CONTACT_CENTER_HANDOFF_REASON_INVALID'],
    CONTACT_CENTER_HANDOFF_NOT_FOUND: [404,'CONTACT_CENTER_HANDOFF_NOT_FOUND'],
    CONTACT_CENTER_HANDOFF_ALREADY_CLAIMED: [409,'CONTACT_CENTER_HANDOFF_ALREADY_CLAIMED'],
    CONTACT_CENTER_HANDOFF_NOT_ASSIGNED_TO_ACTOR: [403,'CONTACT_CENTER_HANDOFF_NOT_ASSIGNED_TO_ACTOR'],
    CONTACT_CENTER_HANDOFF_NOT_REASSIGNABLE: [409,'CONTACT_CENTER_HANDOFF_NOT_REASSIGNABLE'],
    INVALID_CUSTOMER: [422,'INVALID_CUSTOMER'],
    INVALID_ASSIGNEE: [422,'INVALID_ASSIGNEE'],
    INVALID_OPERATIONAL_JOB: [422,'INVALID_OPERATIONAL_JOB'],
    CONTACT_CENTER_HUMAN_ASSIGNMENT_REQUIRED: [403,'CONTACT_CENTER_HUMAN_ASSIGNMENT_REQUIRED'],
    // Admin DLQ surface denies member/plain sessions with 403 FORBIDDEN (RBAC
    // decision), not 400: the denial is an authorization decision and must be
    // classified and audited as one (admin-route-rbac-matrix contract).
    WEBHOOK_DLQ_SIGNED_SESSION_REQUIRED: [403,'FORBIDDEN'],
    WEBHOOK_DLQ_ADMIN_REQUIRED: [403,'FORBIDDEN'],
    ORGANIZATION_CODE_REQUIRED: [422,'ORGANIZATION_CODE_REQUIRED'],
    ORGANIZATION_APPROVER_NOT_CONFIGURED: [503,'ORGANIZATION_APPROVER_NOT_CONFIGURED'],
    ORGANIZATION_CODE_INVALID: [404,'ORGANIZATION_CODE_INVALID'],
    OPSC_TENANT_JOIN_REQUEST_INVALID: [404,'ORGANIZATION_CODE_INVALID'],
    TENANT_JOIN_REQUEST_NOT_FOUND: [404,'TENANT_JOIN_REQUEST_NOT_FOUND'],
    TENANT_JOIN_REQUEST_ALREADY_EXISTS: [409,'TENANT_JOIN_REQUEST_ALREADY_EXISTS'],
    TENANT_JOIN_REQUEST_NOT_PENDING: [409,'TENANT_JOIN_REQUEST_NOT_PENDING'],
    TENANT_JOIN_DECISION_INVALID: [422,'TENANT_JOIN_DECISION_INVALID'],
    TENANT_JOIN_TOKEN_INVALID: [400,'TENANT_JOIN_TOKEN_INVALID'],
    TENANT_JOIN_APPROVAL_PENDING: [409,'TENANT_JOIN_APPROVAL_PENDING'],
    TENANT_JOIN_APPROVAL_REJECTED: [403,'TENANT_JOIN_APPROVAL_REJECTED'],
    TENANT_JOIN_REQUEST_EXPIRED: [410,'TENANT_JOIN_REQUEST_EXPIRED'],
    TENANT_JOIN_IDENTITY_MISMATCH: [403,'TENANT_JOIN_IDENTITY_MISMATCH'],
    TENANT_JOIN_IDENTITY_INVALID: [401,'TENANT_JOIN_IDENTITY_INVALID'],
    TENANT_JOIN_APPROVAL_REQUIRED: [403,'TENANT_JOIN_APPROVAL_REQUIRED'],
    TENANT_JOIN_PROVISION_FAILED: [503,'TENANT_JOIN_PROVISION_FAILED'],
    TENANT_JOIN_REQUEST_CREATE_FAILED: [503,'TENANT_JOIN_REQUEST_CREATE_FAILED'],
    TENANT_JOIN_PUBLIC_ORIGIN_NOT_CONFIGURED: [503,'TENANT_JOIN_PUBLIC_ORIGIN_NOT_CONFIGURED'],
    TENANT_JOIN_PUBLIC_ORIGIN_INVALID: [503,'TENANT_JOIN_PUBLIC_ORIGIN_INVALID'],
    TENANT_JOIN_EMAIL_DELIVERY_FAILED: [503,'TENANT_JOIN_EMAIL_DELIVERY_FAILED'],
    TENANT_JOIN_EMAIL_NOT_ACCEPTED: [503,'TENANT_JOIN_EMAIL_NOT_ACCEPTED'],
    OIDC_IDENTITY_ALREADY_LINKED: [409,'OIDC_IDENTITY_ALREADY_LINKED'],
    SESSION_ROLE_FORBIDDEN: [403,'FORBIDDEN']
  };
  const raw = String(err?.message || 'BAD_REQUEST');
  const codeKey = raw.split(':')[0];
  // Never serialize provider errors, secrets, credentials, or arbitrary exception text to clients.
  const safe = safeError(err);
  const [status, code] = map[codeKey] || [
    400,
    'BAD_REQUEST'
  ];
  const details = codeKey === 'MULTIPLE_ORGANIZATIONS' && Array.isArray(err?.details?.organizations)
    ? { organizations: err.details.organizations.slice(0, 20).map(x => ({ id: String(x.id).slice(0, 200), name: String(x.name).slice(0, 200), role: String(x.role).slice(0, 32) })) }
    : null;
  const reasons = details?.blockers?.map(reason => ({
    code: String(reason).slice(0, 160),
    severity: 'blocking'
  })) || [{
      code,
      severity: status >= 500 ? 'error' : 'blocking'
    }];
  if (err && err.causeCode && code === 'BOOTSTRAP_FAILED') {
    reasons.push({ code: String(err.causeCode).slice(0, 120), severity: 'blocking' });
  }
  json(res, status, {
    error: {
      code,
      reasons,
      ...(details ? { details } : {})
    }
  });
}
async function rawBody(req, max = config.maxBodyBytes) {
  const declared = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(declared) && declared > max)
    throw new Error('PAYLOAD_TOO_LARGE');
  const chunks = [];
  let bytes = 0;
  for await (const c of req) {
    bytes += c.length;
    if (bytes > max)
      throw new Error('PAYLOAD_TOO_LARGE');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
async function body(req, max = config.maxBodyBytes) {
  const declared = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(declared) && declared > max)
    throw new Error('PAYLOAD_TOO_LARGE');
  const chunks = [];
  let bytes = 0;
  for await (const c of req) {
    bytes += c.length;
    if (bytes > max)
      throw new Error('PAYLOAD_TOO_LARGE');
    chunks.push(c);
  }
  if (!chunks.length)
    return {};
  const raw = Buffer.concat(chunks);
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    throw new Error('INVALID_JSON');
  }
}
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) {
      const key = part.slice(0, i).trim();
      const value = part.slice(i + 1).trim();
      try {
        out[key] = decodeURIComponent(value);
      } catch {
        // Ignore malformed cookies; authentication still fails closed.
      }
    }
  }
  return out;
}
function sessionTokenFromRequest(req) {
  // Linear, bounded parse of the Authorization header. The previous
  // /^Bearer\s+(.+)$/i expression was reported as js/polynomial-redos: an
  // unbounded \s+ followed by an unbounded group can backtrack on long
  // attacker-controlled header values. Behaviour is preserved for every
  // header that carried a token: an optional case-insensitive "Bearer"
  // prefix followed by at least one whitespace character yields the rest.
  const header = typeof req?.headers?.authorization === 'string' ? req.headers.authorization : '';
  if (header.length > 7
      && header.slice(0, 6).toLowerCase() === 'bearer'
      && /^[ \t\r\n]$/.test(header.slice(6, 7))) {
    const token = header.slice(7).trim();
    if (token) return token;
  }
  return parseCookies(req)['__Host-opscore_session'] || null;
}
function ctx(req) {
  authProviderGate();
  // A request can pass through more than one route-level requireCtx guard.
  // Reuse the already authenticated principal only for this exact IncomingMessage;
  // a new HTTP request always resolves its session again.
  if (req && typeof req === 'object') {
    const cached = authenticatedRequestContexts.get(req);
    if (cached) return cached;
  }
  const raw = sessionTokenFromRequest(req);
  if (!raw)
    return null;
  // Identity tables are FORCE RLS: resolve session/API key under access_mode=auth, then bind tenant.
  if (store.db && typeof store.db.setSession === 'function') {
    try { store.db.setSession({ tenantId: '', userId: '', accessMode: 'auth' }); }
    catch (error) { warn('postgres_identity_context_bind_failed', { error }); return null; }
  }
  const out = store.session(raw) || store.authenticateApiKey(raw);
  if (out) {
    out.correlationId = null;
    if (req && typeof req === 'object') authenticatedRequestContexts.set(req, out);
  }
  return out;
}

// Resolve only a persisted browser/session principal. This intentionally does not
// call authenticateApiKey: security-sensitive DLQ health/replay routes are session-only.
function signedSessionCtx(req) {
  authProviderGate();
  const raw = sessionTokenFromRequest(req);
  if (!raw) return null;
  if (store.db && typeof store.db.setSession === 'function') {
    try { store.db.setSession({ tenantId: '', userId: '', accessMode: 'auth' }); }
    catch (error) {
      warn('postgres_identity_context_bind_failed', { error });
      return null;
    }
  }
  const session = store.session(raw);
  if (!session || !session.sessionId || !session.userId || !session.organizationId) return null;
  session.correlationId = null;
  return session;
}
function requireScope(c, scope) {
  if (!c) throw new Error('UNAUTHENTICATED');
  const isApiKey = Boolean(c.apiKeyId);
  const allowed = isApiKey
    ? (c.scopes || []).includes('*') || (c.scopes || []).includes(scope)
    : scope === 'admin' ? rbacCan(c.role, 'admin') : true;
  if (isApiKey || (scope === 'admin' && !allowed)) {
    try {
      store.recordAuthorizationDecision(c, {
        action: `api_scope:${scope}`,
        resourceType: 'api',
        resourceId: scope,
        decision: isApiKey && allowed ? 'allow' : 'deny',
        reasonCode: isApiKey
          ? (allowed ? 'API_KEY_SCOPE_GRANTED' : 'API_KEY_SCOPE_FORBIDDEN')
          : 'SESSION_ROLE_FORBIDDEN'
      });
    } catch (auditError) {
      warn('authorization_decision_persistence_blocked', { userId: c.userId, organizationId: c.organizationId, scope, error: auditError });
      throw new Error('AUTHZ_EVIDENCE_REQUIRED');
    }
  }
  if (!allowed) throw new Error(isApiKey ? 'API_KEY_SCOPE_FORBIDDEN' : 'FORBIDDEN');
}
function auditSafeAi(store,c,workOrderId,out){
  try {
    require('./audit').audit(store.db,{organizationId:c.organizationId,actorUserId:c.userId,action:'ai_work_order_summary',resourceType:'work_order',resourceId:workOrderId,metadata:{provider:out.provider,model:out.model,schemaVersion:out.schemaVersion,contextHashSha256:out.grounding?.contextHashSha256 || null}});
    return { auditStatus: 'persisted' };
  } catch (auditError) {
    warn('ai_audit_persistence_blocked', { organizationId: c.organizationId, userId: c.userId, workOrderId, error: auditError });
    throw new Error('AI_AUDIT_EVIDENCE_REQUIRED');
  }
}
function applyCandidateProbeTenantGucTampering(req, res) {
  if (!isCandidateProbeAuthorized(req, process.env, signedContextProductionReadiness)) return false;
  store.db.prepare(
    "SELECT set_config('app.tenant_id', ?, true), set_config('app.user_id', ?, true), set_config('app.access_mode', ?, true)"
  ).run('candidate-probe-forged-tenant', 'candidate-probe-forged-user', 'backoffice');
  // Always set both ways: setHeader for intermediate observers, and return true so
  // callers can pass the header through json()/writeHead explicitly (Node writeHead
  // merges, but some serverless adapters only forward the writeHead map).
  res.setHeader('x-opscore-candidate-guc-tamper', 'applied');
  return true;
}

function candidateGucTamperResponseHeaders(req, res) {
  return applyCandidateProbeTenantGucTampering(req, res)
    ? { 'x-opscore-candidate-guc-tamper': 'applied' }
    : {};
}

function runSignedWorkOrdersRead(req, res, c, reader, responseHeaders = {}) {
  if (c.apiKeyId || !c.sessionId || !store.db || store.db.engine !== 'postgres'
      || typeof store.db.activateVerifiedTenantContext !== 'function') {
    return json(res, 401, { error: { code: 'SIGNED_TENANT_SESSION_REQUIRED' } }, { 'cache-control': 'no-store' });
  }
  let transactionOpen = false;
  try {
    store.db.exec('BEGIN READ ONLY');
    transactionOpen = true;
    store.db.activateVerifiedTenantContext();

    // Candidate-only GUC tamper executes only after verified context activation.
    const gucTamperHeaders = candidateGucTamperResponseHeaders(req, res);

    // CI-only red-team probe: signed RLS accessors must ignore these raw GUC values.
    if (process.env.CI === 'true'
        && String(process.env.OPSC_SIGNED_TENANT_CONTEXT_WORK_ORDERS_TAMPER_TEST || '').toLowerCase() === 'true') {
      store.db.prepare(
        "SELECT set_config('app.tenant_id', ?, true), set_config('app.user_id', ?, true), set_config('app.access_mode', ?, true)"
      ).run('raw-guc-forged-tenant', 'raw-guc-forged-user', 'backoffice');
    }

    const result = reader();
    store.db.exec('COMMIT');
    transactionOpen = false;
    return json(res, 200, result, {
      ...responseHeaders,
      ...gucTamperHeaders,
      'cache-control': responseHeaders['cache-control'] || 'no-store',
      'x-opscore-signed-tenant-context': 'verified'
    });
  } catch (error) {
    let rollbackConfirmed = !transactionOpen;
    if (transactionOpen) {
      try {
        store.db.exec('ROLLBACK');
        transactionOpen = false;
        rollbackConfirmed = true;
      } catch (rollbackError) {
        warn('signed_work_order_read_rollback_failed', {
          errorCode: safeDatabaseErrorCode(rollbackError),
          organizationId: c.organizationId
        });
      }
    }
    // A tenant-scoped NOT_FOUND is a safe, explicit denial result. Never
    // convert arbitrary database/runtime failures into an isolation proof.
    if (rollbackConfirmed && (error?.code === 'NOT_FOUND' || error?.message === 'NOT_FOUND')) {
      return json(res, 404, { error: { code: 'NOT_FOUND' } }, {
        'cache-control': 'no-store',
        'x-opscore-signed-tenant-context': 'verified'
      });
    }
    // A spatial-policy denial is a real authorization outcome, not a database
    // failure. Preserve the domain's 403 only after PostgreSQL confirms rollback.
    // Do not serialize error.details (which may contain internal scope metadata).
    if (rollbackConfirmed && (error?.code === 'GEO_SCOPE_FORBIDDEN' || error?.message === 'GEO_SCOPE_FORBIDDEN')) {
      return json(res, 403, { error: { code: 'GEO_SCOPE_FORBIDDEN' } }, {
        'cache-control': 'no-store',
        'x-opscore-signed-tenant-context': 'verified'
      });
    }
    if (rollbackConfirmed && (error?.code === 'GEO_SCOPE_EMPTY' || error?.message === 'GEO_SCOPE_EMPTY')) {
      return json(res, 403, { error: { code: 'GEO_SCOPE_EMPTY' } }, {
        'cache-control': 'no-store',
        'x-opscore-signed-tenant-context': 'verified'
      });
    }
    warn('signed_work_order_read_failed', {
      errorCode: safeDatabaseErrorCode(error),
      organizationId: c.organizationId
    });
    return json(res, 503, { error: { code: 'SIGNED_TENANT_WORK_ORDER_READ_FAILED' } }, { 'cache-control': 'no-store' });
  }
}
function sendWorkOrderRead(req, res, c, reader, responseHeaders = {}) {
  if (!signedWorkOrdersReadEnabled(req, process.env, signedContextProductionReadiness)) {
    const method = String(req && req.method || '').trim().toUpperCase();
    const pathname = String(req && req.url || '/').split('?')[0];
    const candidateRoute = ['read', 'write'].some(operation =>
      isSignedTenantContextRouteDefinition(method, pathname, operation)
    );
    const denial = candidateRoute
      ? candidateProbeBoundaryDenialReason(req, process.env, signedContextProductionReadiness)
      : null;
    const deniedHeaders = denial
      ? { 'x-opscore-candidate-guc-tamper': 'denied:' + denial }
      : {};
    return json(res, 200, reader(), { ...responseHeaders, ...deniedHeaders });
  }
  return runSignedWorkOrdersRead(req, res, c, reader, responseHeaders);
}
function runSignedWorkOrderWrite(req, res, c, writer, responder) {
  if (c.apiKeyId || !c.sessionId || !store.db || store.db.engine !== 'postgres'
      || typeof store.db.activateVerifiedTenantContext !== 'function'
      || typeof store.withCallerManagedTransaction !== 'function') {
    return json(res, 401, { error: { code: 'SIGNED_TENANT_SESSION_REQUIRED' } }, { 'cache-control': 'no-store' });
  }
  if (store._txDepth !== 0) {
    warn('signed_tenant_transaction_state_invalid', {
      transactionDepth: Number.isSafeInteger(store._txDepth) ? store._txDepth : null,
      method: String(req && req.method || '').trim().toUpperCase(),
      path: String(req && req.url || '/').split('?')[0].slice(0, 160),
      correlationId: res.getHeader('x-correlation-id') || null
    });
    return json(res, 503, { error: { code: 'SIGNED_TENANT_TRANSACTION_STATE_INVALID' } }, { 'cache-control': 'no-store' });
  }
  let transactionOpen = false;
  let commitAttempted = false;
  const lifecycle = { afterRollback: [] };
  const cleanupAfterConfirmedRollback = () => {
    for (const cleanup of lifecycle.afterRollback.slice().reverse()) {
      try {
        const result = cleanup();
        if (result && typeof result.then === 'function') {
          warn('signed_tenant_rollback_cleanup_async_ignored', { organizationId: c.organizationId });
        }
      } catch (cleanupError) {
        warn('signed_tenant_rollback_cleanup_failed', {
          organizationId: c.organizationId,
          errorCode: safeDatabaseErrorCode(cleanupError)
        });
      }
    }
  };
  try {
    store.db.exec('BEGIN');
    transactionOpen = true;
    store.db.activateVerifiedTenantContext();

    // Candidate-only GUC tamper executes only after verified context activation.
    const gucTamperHeaders = candidateGucTamperResponseHeaders(req, res);

    // CI-only red-team probe: tenant writes must use signed claims, not caller-settable GUCs.
    if (process.env.CI === 'true'
        && String(process.env.OPSC_SIGNED_TENANT_CONTEXT_WORK_ORDERS_TAMPER_TEST || '').toLowerCase() === 'true') {
      store.db.prepare(
        "SELECT set_config('app.tenant_id', ?, true), set_config('app.user_id', ?, true), set_config('app.access_mode', ?, true)"
      ).run('raw-guc-forged-tenant', 'raw-guc-forged-user', 'backoffice');
    }

    const result = store.withCallerManagedTransaction(writer, lifecycle);
    commitAttempted = true;
    store.db.exec('COMMIT');
    transactionOpen = false;
    return responder(result, {
      'cache-control': 'no-store',
      'x-opscore-signed-tenant-context': 'verified',
      ...gucTamperHeaders
    });
  } catch (caughtError) {
    let error = caughtError;
    // Some domain operations must persist a failure state (for example, a
    // digest mismatch) before returning the domain error to the caller.
    if (error?.commitSignedTenantTransaction === true && transactionOpen && !commitAttempted) {
      try {
        commitAttempted = true;
        store.db.exec('COMMIT');
        transactionOpen = false;
        return fail(res, error);
      } catch (commitError) {
        error = commitError;
      }
    }
    let rollbackConfirmed = false;
    if (transactionOpen) {
      try {
        store.db.exec('ROLLBACK');
        transactionOpen = false;
        rollbackConfirmed = !commitAttempted;
      } catch (rollbackError) {
        warn('signed_work_order_rollback_failed', {
          errorCode: safeDatabaseErrorCode(rollbackError),
          organizationId: c.organizationId
        });
      }
    }
    if (rollbackConfirmed) cleanupAfterConfirmedRollback();
    else if (commitAttempted && lifecycle.afterRollback.length) {
      // Commit outcome is ambiguous. Preserve files that may already be
      // referenced by committed rows; reconcile them rather than risk data loss.
      warn('signed_work_order_file_cleanup_deferred_commit_ambiguous', {
        organizationId: c.organizationId,
        cleanupCount: lifecycle.afterRollback.length
      });
    }
    warn('signed_work_order_write_failed', {
      errorCode: safeDatabaseErrorCode(error),
      organizationId: c.organizationId
    });
    return fail(res, error);
  }
}
function requireCtx(req, res) {
  const c = ctx(req);
  if (!c) {
    json(res, 401, { error: { code: 'UNAUTHENTICATED' } });
    return null;
  }
  // Preview session auto-bind and the narrower work-order allowlist both require
  // a real session principal. Once either gate is enabled, never fall back to raw GUCs.
  try {
    const routeError = signedTenantContextRouteError(req, process.env, signedContextProductionReadiness);
    if (routeError) {
      throw Object.assign(new Error(routeError), { code: routeError });
    }
    const signedContextRequested = isSignedContextRequested(req, process.env, signedContextProductionReadiness);
    if (signedContextRequested) {
      if (c.apiKeyId
          || !c.sessionId
          || !c.userId
          || !c.organizationId
          || !store.db
          || store.db.engine !== 'postgres'
          || typeof store.db.setVerifiedPrincipal !== 'function') {
        throw Object.assign(new Error('SIGNED_SESSION_PRINCIPAL_REQUIRED'), {
          code: 'SIGNED_SESSION_PRINCIPAL_REQUIRED'
        });
      }
      store.db.setVerifiedPrincipal({
        sessionId: c.sessionId,
        userId: c.userId,
        tenantId: c.organizationId
      });
    } else if (store.db && typeof store.db.setSession === 'function' && c.organizationId) {
      store.db.setSession({ tenantId: c.organizationId, userId: c.userId || '', sessionId: c.sessionId || '', apiKeyId: c.apiKeyId || '', accessMode: 'field' });
    }
  } catch (sessionError) {
    warn('postgres_tenant_session_bind_failed', { organizationId: c.organizationId, errorCode: safeDatabaseErrorCode(sessionError) });
    const errorCode = sessionError && sessionError.code === 'SIGNED_TENANT_CONTEXT_ROUTE_NOT_ENABLED'
      ? sessionError.code
      : 'DATABASE_SECURITY_CONTEXT_FAILED';
    json(res, 503, { error: { code: errorCode } });
    return null;
  }
  c.correlationId = res.getHeader('x-correlation-id') || null;
  c.source = req.headers['x-client-source'] || (req.headers['user-agent']?.includes('Expo') ? 'mobile' : 'api');
  c.causationId = req.headers['x-causation-id'] || null;
  // Secure Tenant Fingerprinting: session/API-key organization is authoritative.
  // Any client-claimed organization id in headers/query that differs is IDOR.
  try {
    assertTenantAlignment(req, c);
  } catch (e) {
    const code = e && e.message ? e.message : 'TENANT_MISMATCH';
    json(res, code === 'TENANT_CONTEXT_REQUIRED' ? 401 : 403, { error: { code } });
    return null;
  }
  return c;
}
function idempotencyKey(req) {
  return req.headers['idempotency-key'] || req.headers['x-idempotency-key'] || '';
}
function idemJson(res, record, createdStatus = 200, responseHeaders = {}) {
  return json(res, record.__idempotent ? 200 : createdStatus, record.payload, {
    ...responseHeaders,
    'x-idempotency-replayed': record.__idempotent ? 'true' : 'false'
  });
}
function sendFile(res, file, download) {
  if (!fs.existsSync(file))
    return json(res, 404, { error: { code: 'NOT_FOUND' } });
  const ext = path.extname(file);
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml; charset=utf-8'
  };
  const headers = {
    'content-type': types[ext] || 'application/octet-stream',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=(),microphone=(),geolocation=(self)',
    'content-security-policy': 'default-src \'self\'; base-uri \'none\'; object-src \'none\'; frame-ancestors \'none\'; form-action \'self\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\'' + mapTileOrigin()
  };
  if (['store.html', 'portal.html'].includes(path.basename(file))) {
    // Stripe.js is used by the Customer Portal invoice-payment flow; keep the
    // same narrowly scoped provider origins on both customer-facing surfaces.
    headers['content-security-policy'] = "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' https://js.stripe.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://api.stripe.com; frame-src https://js.stripe.com https://hooks.stripe.com";
  }
  if (path.basename(file) === 'contact-center.html') {
    headers['permissions-policy'] = 'camera=(),microphone=(self),geolocation=(self)';
    headers['content-security-policy'] = "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:" + mapTileOrigin() + "; media-src 'self' blob:; connect-src 'self' https://api.openai.com";
  }
  if (path.basename(file) === 'dispatcher-map.html') {
    // ADR-006: no third-party map origin is reachable unless the deployment turns
    // external map assets on explicitly. The default document policy is same-origin
    // only, and the page body is rewritten below to match.
    if (externalDispatcherMapAssetsEnabled()) {
      const extra = dispatcherExternalCspExtras();
      headers['content-security-policy'] =
        "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:" +
        extra.img + "; font-src 'self' data:" + extra.font + "; connect-src 'self'" + extra.connect +
        "; worker-src 'self' blob:;";
    } else {
      headers['content-security-policy'] =
        "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:;";
    }
  }
  // Item 196/197 (team 4): documents served by the app itself carry an explicit
  // COEP. `credentialless` keeps the cross-origin map tiles on the dispatcher map
  // loading while still isolating the document from credentialed subresources.
  // The Vercel edge headers for the static frontend are a deployment-config
  // change owned by team 2 (docs/closure/team-1/TEAM2_CHANGE_REQUESTS_2026-12-11.md).
  headers['cross-origin-embedder-policy'] = 'credentialless';
  headers['cross-origin-resource-policy'] = 'same-origin';
  if (config.nodeEnv === 'production')
    headers['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
  if (download)
    headers['content-disposition'] = `attachment; filename="${ path.basename(file).replace(/[^\w.-]/g, '_') }"`;
  res.writeHead(200, headers);
  if (path.basename(file) === 'dispatcher-map.html') {
    // ADR-006: external street basemap is off by default. When the operator sets
    // OPSC_DISPATCHER_MAP_EXTERNAL_ASSETS=enabled (and optionally MAPTILER_API_KEY
    // for licensed streets), inject the style URL and CSP-compatible markers.
    // Coordinates still leave only as map-tile viewport requests to the configured
    // provider; no tenant identifiers are added to tile URLs.
    let html = fs.readFileSync(file, 'utf8')
      .replace('data-tileset-url="/world/3d-tiles/tileset.json"', 'data-tileset-url="/api/v1/dispatcher-map/v2?tile=tileset.json"')
      .replace('data-style-url="https://tiles.openfreemap.org/styles/liberty"', 'data-style-url="local"');
    if (externalDispatcherMapAssetsEnabled()) {
      const styleUrl = dispatcherExternalStyleUrl();
      const attr = dispatcherStreetMapKey()
        ? '© MapTiler © OpenStreetMap contributors'
        : '© OpenFreeMap © OpenStreetMap contributors';
      const label = dispatcherStreetMapKey()
        ? 'Licensed street map (MapTiler Streets)'
        : 'External street map (OpenFreeMap Liberty)';
      html = html
        .replace('data-external-assets="disabled"', 'data-external-assets="enabled"')
        .replace('data-style-url="local"', 'data-style-url="' + styleUrl.replace(/"/g, '&quot;') + '"')
        .replace(
          '<div id="dispatcherMap"',
          '<div id="dispatcherMap" data-provider-label="' + label.replace(/"/g, '&quot;') + '" data-attribution="' + attr.replace(/"/g, '&quot;') + '"'
        );
    } else {
      html = html.replace('data-external-assets="disabled"', 'data-external-assets="disabled"');
    }
    res.end(html);
    return;
  }
  fs.createReadStream(file).pipe(res);
}

function sendAttachment(res, attachment) {
  if (!attachment || !attachment.meta) return json(res, 404, { error: { code: 'NOT_FOUND' } });
  if (!Buffer.isBuffer(attachment.buffer)) return sendFile(res, attachment.path, true);
  const fileName = path.basename(String(attachment.meta.file_name || 'attachment.bin')).replace(/[^\w.-]/g, '_');
  const mediaType = String(attachment.meta.media_type || 'application/octet-stream').trim();
  if (!/^[A-Za-z0-9!#$&^_.+-]+\/[A-Za-z0-9!#$&^_.+-]+$/.test(mediaType)) {
    return json(res, 500, { error: { code: 'ATTACHMENT_MEDIA_TYPE_INVALID' } });
  }
  const headers = {
    'content-type': mediaType,
    'content-length': String(attachment.buffer.length),
    'content-disposition': 'attachment; filename="' + fileName + '"',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'cross-origin-resource-policy': 'same-origin',
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
  };
  if (config.nodeEnv === 'production') headers['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
  res.writeHead(200, headers);
  return res.end(attachment.buffer);
}
function safeDatabaseErrorCode(error) {
  const code = String(error && error.code || '').trim().toUpperCase();
  if (/^[A-Z0-9_]{1,64}$/.test(code)) return code;
  const message = String(error && error.message || '').trim().toUpperCase();
  if (/^POSTGRES_[A-Z0-9_]+(?::|$)/.test(message)) return message.match(/^POSTGRES_[A-Z0-9_]+/)[0];
  if (/^DATABASE_URL_REQUIRED$/.test(message)) return 'DATABASE_URL_REQUIRED';
  if (/PASSWORD AUTHENTICATION FAILED/.test(message)) return 'DB_AUTH_FAILED';
  if (/CERTIFICATE|TLS|SSL/.test(message)) return 'DB_TLS_FAILED';
  if (/ENOTFOUND|EAI_AGAIN/.test(message)) return 'DB_DNS_FAILED';
  if (/ECONNREFUSED/.test(message)) return 'DB_CONNECTION_REFUSED';
  if (/ETIMEDOUT|TIMEOUT/.test(message)) return 'DB_CONNECTION_TIMEOUT';
  if (/PG_SYNC_/.test(message)) return 'PG_SYNC_FAILURE';
  return 'UNCLASSIFIED';
}
function runSignedRouteWrite(req, res, c, writer, responder) {
  if (!signedWorkOrdersWriteEnabled(req, process.env, signedContextProductionReadiness)) return responder(writer(), {});
  return runSignedWorkOrderWrite(req, res, c, writer, responder);
}

function route(req, res) {
  const firewallInfo=inspectRequest(req, config);
  const firewallRate=firewallRateLimit(req);
  res.setHeader('x-firewall-rate-remaining', String(firewallRate.remaining));
  if (String(req.url || '').length > config.maxUrlLength)
    return json(res, 414, { error: { code: 'URI_TOO_LONG' } });
  const url = new URL(req.url, config.publicOrigin);
  // Resolve this one held-candidate negative probe before route-level session guards.
  // The path is commit-bound and requires the exact candidate host, probe token and trusted OIDC.
  if (productionGate.blocked
      && isAuthorizedProductionCandidateUnknownRouteProbeRequest(req, process.env, signedContextProductionReadiness)) {
    return json(res, 404, { error: { code: 'NOT_FOUND' } }, { 'cache-control': 'no-store' });
  }
  if (url.pathname === '/api/internal/production-database-identity') {
    return productionDatabaseIdentityHandler(req, res, process.env, process.env);
  }
  const suppliedCorrelationId = String(req.headers['x-correlation-id'] || '').trim();
  const correlationId = /^[A-Za-z0-9._:-]{1,128}$/.test(suppliedCorrelationId)
    ? suppliedCorrelationId
    : `req_${crypto.randomUUID()}`;
  res.setHeader('x-correlation-id', correlationId);
  // Keep the customer-facing login URL explicit and deterministic. The Control Plane
  // validates the HttpOnly session and reveals its login form only when unauthenticated.
  if (url.pathname === '/login') {
    if (req.method === 'GET' || req.method === 'HEAD') {
      res.writeHead(307, { location: '/control-plane.html', 'cache-control': 'no-store' });
      return res.end();
    }
    return json(res, 405, { error: { code: 'METHOD_NOT_ALLOWED' } }, {
      allow: 'GET, HEAD',
      'cache-control': 'no-store'
    });
  }
  // Retire the former public Mission Control demo. It contained synthetic operational
  // records and randomly changing KPIs; route the legacy entry to authenticated controls.
  if (url.pathname === '/command-bridge.html') {
    if (req.method === 'GET' || req.method === 'HEAD') {
      res.writeHead(307, { location: '/control-plane.html', 'cache-control': 'no-store' });
      return res.end();
    }
    return json(res, 405, { error: { code: 'METHOD_NOT_ALLOWED' } }, {
      allow: 'GET, HEAD',
      'cache-control': 'no-store'
    });
  }
  // Do not let retired static assets fall through to the generic index.html fallback.
  if (url.pathname === '/command-bridge.js' || url.pathname === '/command-bridge.css') {

    return json(res, 404, { error: { code: 'NOT_FOUND' } }, { 'cache-control': 'no-store' });
  }
  if (req.method === 'GET' && url.pathname === '/api/health') {
    // Public health remains the existing public endpoint; branding is a strict, optional allowlist.
    let branding = null;
    try { branding = loadBranding(); }
    catch (e) { warn('public.branding_unavailable', { errorCode: e.message }); }
    const payload = {
      branding,
      ok: true,
      service: 'opscore',
      status: 'healthy',
      version: '0.11.62',
      engine: (store.databaseEngineResolved || config.databaseEngine || 'unknown') === 'postgres' ? 'postgres' : String(store.databaseEngineResolved || config.databaseEngine || 'unknown'),
      time: new Date().toISOString()
    };
    if (db && typeof db.ping === 'function') {
      try {
        db.ping();
        return json(res, 200, payload);
      } catch (e) {
        warn('database.health_probe_failed', {
          errorCode: safeDatabaseErrorCode(e),
          route: '/api/health'
        });
        return json(res, 200, { ...payload, ok: false, status: 'degraded' });
      }
    }
    return json(res, 200, payload);
  }

  if (req.method === 'GET' && url.pathname === '/metrics') {
    const configured=String(process.env.METRICS_AUTH_TOKEN||'').trim();
    if (config.nodeEnv==='production' && !configured) return json(res,404,{error:{code:'METRICS_NOT_CONFIGURED'}});
    if (configured) {
      const supplied=String((req.headers.authorization||'').replace(/^Bearer\s+/i,'').trim());
      const a=Buffer.from(supplied), b=Buffer.from(configured);
      if (a.length!==b.length || !crypto.timingSafeEqual(a,b)) return json(res,401,{error:{code:'UNAUTHENTICATED'}});
    }
    const snapshot=store.runtimeObservability({role:'admin'});
    res.writeHead(200,{'content-type':'text/plain; version=0.0.4; charset=utf-8','cache-control':'no-store'}); return res.end(prometheusMetrics(snapshot));
  }
  if (req.method === 'GET' && url.pathname === '/api/openapi.json')
    return sendFile(res, path.resolve(__dirname, '..', 'docs', 'openapi.json'));
  if (req.method === 'GET' && url.pathname === '/api/verify/deployment') {
    const identity = readEmbeddedBuildIdentity();
    // Environment variables may outlive the deployment that originally created them.
    // They are configuration, not proof that this exact bundle was built by GitHub Actions.
    // Only the generated identity file embedded in this deployed bundle may assert CLI provenance.
    const deploymentEnv = { ...process.env };
    for (const key of [
      'OPSC_RELEASE_DEPLOYMENT_SOURCE',
      'OPSC_RELEASE_CI_COMMIT',
      'OPSC_RELEASE_CI_PIPELINE_ID',
      'OPSC_RELEASE_CI_REF',
      'OPSC_SOURCE_COMMIT_SHA'
    ]) delete deploymentEnv[key];
    if (identity) {
      deploymentEnv.OPSC_RELEASE_DEPLOYMENT_SOURCE = identity.deploymentSource;
      deploymentEnv.OPSC_RELEASE_CI_COMMIT = identity.commitSha;
      deploymentEnv.OPSC_RELEASE_CI_PIPELINE_ID = identity.pipelineId;
      deploymentEnv.OPSC_RELEASE_CI_REF = identity.ref;
      deploymentEnv.OPSC_SOURCE_COMMIT_SHA = identity.commitSha;
    }
    const proof = createDeploymentProof(deploymentEnv);
    return json(res, proof.status === 'identified' ? 200 : 503, proof);
  }

  if (req.method === 'GET' && (url.pathname === '/api/verify/release' || url.pathname === '/verify/release.json')) {
    return json(res, 200, createPlatformReleaseProof(process.env));
  }
  if (req.method === 'GET' && url.pathname === '/api/verify/database-security') {
    const checkedAt = new Date().toISOString();
    const engine = store && store.db && store.db.engine ? store.db.engine : (config.databaseEngine || 'unknown');
    if (engine !== 'postgres' || !store || !store.db || typeof store.db.prepare !== 'function') {
      return json(res, 503, {
        schemaVersion: 'opscore.public-database-security-proof.v1',
        status: 'UNAVAILABLE',
        productionIsolationCertification: 'NOT_CERTIFIED',
        checkedAt,
        note: 'A live PostgreSQL catalog check was not available. No production isolation certification is inferred.'
      });
    }
    try {
      return json(res, 200, readDatabaseSecurityProof(store.db));
    } catch (e) {
      const probeErrorCode = safeDatabaseErrorCode(e);
      warn('database.security_proof_failed', {
        errorCode: probeErrorCode,
        route: '/api/verify/database-security'
      });
      return json(res, 503, {
        schemaVersion: 'opscore.public-database-security-proof.v1',
        status: 'UNAVAILABLE',
        ...(process.env.VERCEL_ENV === 'preview' ? { probeErrorCode } : {}),
        productionIsolationCertification: 'NOT_CERTIFIED',
        checkedAt: new Date().toISOString(),
        note: 'The live database catalog check failed. No production isolation certification is inferred.'
      });
    }
  }

  if (req.method === 'GET' && url.pathname === '/api/verify/database') {
    try {
      const eng = store && store.db && store.db.engine ? store.db.engine : (config.databaseEngine || 'unknown');
      let ok = false;
      let probeErrorCode = null;
      if (store && store.db && typeof store.db.prepare === 'function') {
        try { store.db.prepare('SELECT 1 AS ok').get(); ok = true; } catch (e) {
          probeErrorCode = safeDatabaseErrorCode(e);
          warn('database.connectivity_proof_failed', {
            errorCode: probeErrorCode,
            route: '/api/verify/database'
          });
          ok = false;
        }
      }
      return json(res, 200, {
        schemaVersion: 'opscore.public-database-proof.v1',
        ok,
        engine: eng === 'postgres' ? 'postgres' : String(eng),
        ...(process.env.VERCEL_ENV === 'preview' && !ok ? { probeErrorCode: probeErrorCode || 'DB_PROBE_UNAVAILABLE' } : {}),
        checkedAt: new Date().toISOString(),
        note: 'Connectivity only. Host, role, and database name are withheld.'
      });
    } catch (e) {
      return json(res, 200, { schemaVersion: 'opscore.public-database-proof.v1', ok: false, engine: 'unknown', checkedAt: new Date().toISOString() });
    }
  }

  if (url.pathname === '/api/mcp' && req.method === 'POST') {
    const c = requireCtx(req, res);
    if (!c) return;
    try {
      const { handleMcpMessage } = require('./mcp-server');
      return body(req).then(async message => {
        const mcpOptions = {};
        if (signedSessionAutobindEnabled(process.env, signedContextProductionReadiness) && c.sessionId) {
          const { getPool } = require('./postgres-runtime');
          const { search } = require('./postgres-knowledge');
          const principal = { sessionId: c.sessionId, userId: c.userId, tenantId: c.organizationId };
          mcpOptions.searchKnowledge = query => search(getPool(config), { organizationId: c.organizationId, query, limit: 6, principal });
        }
        const response = await handleMcpMessage(store, c, message, scope => requireScope(c, scope), mcpOptions);
        if (response === null) {
          res.writeHead(202, { 'cache-control': 'no-store', 'mcp-protocol-version': '2025-03-26' });
          return res.end();
        }
        return json(res, 200, response, {
          'cache-control': 'no-store',
          'mcp-protocol-version': '2025-03-26'
        });
      }).catch(e => fail(res, e));
    } catch (e) {
      return fail(res, e);
    }
  }
  if (url.pathname === '/api/mcp' && req.method !== 'POST') {
    return json(res, 405, { error: { code: 'METHOD_NOT_ALLOWED' } }, { allow: 'POST', 'cache-control': 'no-store' });
  }

  if (req.method === 'GET' && url.pathname === '/api/v1/infrastructure/postgres/status') {
    const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'admin');}catch(e){return fail(res,e);} return postgresStatus(config).then(out=>json(res,200,out));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/ai/agent/run') {
    const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'write');}catch(e){return fail(res,e);} return body(req).then(b=>store.idempotentAsyncWrite(c,'ai_agent_run',idempotencyKey(req),b,()=>runAgenticCopilot(store,c,b)).then(out=>idemJson(res,out,201))).catch(e=>fail(res,e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/ai/knowledge/index') {
    const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'admin');}catch(e){return fail(res,e);} return body(req).then(async b=>{const {getPool}=require('./postgres-runtime');const {upsert}=require('./postgres-knowledge');const pool=getPool(config);const principal=signedSessionAutobindEnabled(process.env, signedContextProductionReadiness)?{sessionId:c.sessionId,userId:c.userId,tenantId:c.organizationId}:null;const limit=Math.min(Math.max(Number(b.limit)||100,1),500);const sources=[];sources.push(...store.db.prepare('SELECT id,title,description FROM work_orders WHERE organization_id=? ORDER BY updated_at DESC LIMIT ?').all(c.organizationId,limit).map(r=>({sourceType:'work_order',sourceId:r.id,content:`${r.title}\n${r.description}`,metadata:{number:r.number||null}})));sources.push(...store.db.prepare('SELECT id,name,asset_type FROM assets WHERE organization_id=? ORDER BY updated_at DESC LIMIT ?').all(c.organizationId,limit).map(r=>({sourceType:'asset',sourceId:r.id,content:`${r.name}\nType: ${r.asset_type}`,metadata:{}})));sources.push(...store.db.prepare('SELECT id,event_type,details_json,occurred_at FROM asset_events WHERE organization_id=? ORDER BY occurred_at DESC LIMIT ?').all(c.organizationId,Math.min(limit,200)).map(r=>({sourceType:'asset_event',sourceId:r.id,content:`${r.event_type}\n${r.details_json||''}`,metadata:{occurredAt:r.occurred_at}})));
      sources.push(...store.db.prepare('SELECT id,procedure_id,status,steps_json,started_at,completed_at FROM procedure_runs WHERE organization_id=? ORDER BY started_at DESC LIMIT ?').all(c.organizationId,Math.min(limit,100)).map(r=>({sourceType:'procedure_run',sourceId:r.id,content:`Procedure ${r.procedure_id}\nStatus: ${r.status}\n${r.steps_json||''}`,metadata:{startedAt:r.started_at,completedAt:r.completed_at}})));
      sources.push(...store.db.prepare('SELECT id,rows_json,sheet_date FROM closure_sheets WHERE organization_id=? ORDER BY created_at DESC LIMIT ?').all(c.organizationId,Math.min(limit,100)).map(r=>({sourceType:'closure_sheet',sourceId:r.id,content:r.rows_json,metadata:{sheetDate:r.sheet_date}})));let indexed=0;for(const x of sources){await upsert(pool,{organizationId:c.organizationId,...x,principal});indexed++;}return json(res,200,{schemaVersion:'opscore.knowledge-index.v1',indexed,model:require('./ai-embeddings').model(),sourceCounts:sources.reduce((a,x)=>(a[x.sourceType]=(a[x.sourceType]||0)+1,a),{}),note:'Embeddings are generated by the configured provider and stored in PostgreSQL pgvector. No synthetic vectors are created.'});}).catch(e=>fail(res,e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/ai/knowledge/search') {
    const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'read');}catch(e){return fail(res,e);} return body(req).then(async b=>{const {getPool}=require('./postgres-runtime');const {search}=require('./postgres-knowledge');const principal=signedSessionAutobindEnabled(process.env, signedContextProductionReadiness)?{sessionId:c.sessionId,userId:c.userId,tenantId:c.organizationId}:null;return json(res,200,await search(getPool(config),{organizationId:c.organizationId,query:b.query,limit:b.limit,principal}));}).catch(e=>fail(res,e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/auth/bootstrap') {
    if (!isHttpBootstrapAllowed(config.nodeEnv)) {
      return json(res, 404, { error: { code: 'BOOTSTRAP_CLI_REQUIRED' } }, { 'cache-control': 'no-store' });
    }
    return body(req).then(b => runWithRequest(() => {
      if (store.db && typeof store.db.setSession === 'function') store.db.setSession({ tenantId: '', userId: '', accessMode: 'auth' });
      try {
        return json(res, 201, store.bootstrap(b));
      } catch (e) {
        const root = String((e && (e.code || e.message)) || 'BOOTSTRAP_FAILED').slice(0, 160);
        throw Object.assign(new Error(
          root.includes('ALREADY_BOOTSTRAPPED') ? 'ALREADY_BOOTSTRAPPED'
            : root.includes('CEO_PASSWORD') ? 'CEO_PASSWORD_TOO_SHORT'
            : root.includes('INVALID_BOOTSTRAP') ? 'INVALID_BOOTSTRAP'
            : root.includes('BOOTSTRAP_NOT_PERSISTED') ? 'BOOTSTRAP_NOT_PERSISTED'
            : 'BOOTSTRAP_FAILED'
        ), { causeCode: root.slice(0, 80) });
      }
    }, req, res, { forceNew: true })).catch(e => fail(res, e));
  }

  if (req.method === 'GET' && url.pathname === '/api/v1/auth/tenant-join-approval') {
    const nonce = crypto.randomBytes(18).toString('base64');
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Organization access approval</title><body><main id="approval"><h1>Organization access approval</h1><p>Loading request…</p></main><script nonce="${nonce}">
(async function () {
  const root=document.getElementById('approval');
  const token=new URLSearchParams(location.hash.slice(1)).get('token')||'';
  history.replaceState(null,'',location.pathname);
  if(!/^[A-Za-z0-9_-]{43}$/.test(token)){root.textContent='This approval link is invalid.';return;}
  const post=async decision=>{
    const response=await fetch('/api/v1/auth/tenant-join-approval',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token,decision})});
    const payload=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(payload.error&&payload.error.code||'APPROVAL_REQUEST_FAILED');
    return payload;
  };
  try{
    const payload=await post('view'),r=payload.request;
    root.replaceChildren();
    const h=document.createElement('h1');h.textContent='Organization access approval';root.append(h);
    for(const [k,v] of [['Organization ID',r.organizationId],['Verified email',r.email],['Provider',r.provider],['Expires',r.expiresAt],['Status',r.status]]){
      const p=document.createElement('p');p.textContent=k+': '+String(v||'');root.append(p);
    }
    if(!r.decidable)return;
    for(const decision of ['approve','reject']){
      const b=document.createElement('button');b.type='button';b.textContent=decision==='approve'?'Approve membership':'Reject request';
      b.addEventListener('click',async()=>{for(const x of root.querySelectorAll('button'))x.disabled=true;try{const result=await post(decision);root.replaceChildren();const p=document.createElement('p');p.textContent='Request '+result.requestId+': '+result.status+'. The requester must sign in again to complete account creation.';root.append(p);}catch(e){const p=document.createElement('p');p.textContent=e.message;root.append(p);}});
      root.append(b);
    }
  }catch(e){root.textContent=e.message==='UNAUTHENTICATED'?'Sign in to OpsCore first with an owner or admin account in this organization, then reopen this approval link from the email.':e.message==='FORBIDDEN'||e.message==='ORGANIZATION_ACCESS_FORBIDDEN'?'Only an owner or admin of the requesting organization can decide this request.':'Approval request unavailable: '+e.message;}
})();
</script></body></html>`;
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; script-src 'nonce-" + nonce + "'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer'
    });
    return res.end(html);
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/auth/tenant-join-approval') {
    try { loginRateLimit(req); } catch (error) { return fail(res, error); }
    return rawBody(req).then(raw => {
      const fields = new URLSearchParams(raw.toString('utf8'));
      const token = fields.get('token'), decision = fields.get('decision');
      const principal = ctx(req);
      if (!principal || principal.apiKeyId || !principal.sessionId || !principal.userId) throw new Error('UNAUTHENTICATED');
      if (!['owner','admin'].includes(String(principal.role || '').toLowerCase())) throw new Error('FORBIDDEN');
      const request = tenantJoinRequests.viewRequest({ db: store.db, token });
      if (String(request.organizationId) !== String(principal.organizationId)) throw new Error('ORGANIZATION_ACCESS_FORBIDDEN');
      if (decision === 'view') return json(res, 200, { request }, { 'cache-control': 'no-store', pragma: 'no-cache' });
      const result = tenantJoinRequests.decide({ db: store.db, token, decision, decidedBy: principal.user?.email || principal.userId });
      return json(res, 200, { requestId: result.requestId, status: result.status }, { 'cache-control': 'no-store', pragma: 'no-cache' });
    }).catch(error => fail(res, error));
  }
  if (url.pathname === '/api/v1/auth/owner-approval' && req.method === 'GET') {
    const nonce = crypto.randomBytes(18).toString('base64');
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OpsCore sign-in approval</title><body><main id="approval"><h1>OpsCore sign-in approval</h1><p>Loading request details…</p></main><script nonce="${nonce}">
(async function () {
  const root = document.getElementById('approval');
  const token = new URLSearchParams(location.hash.slice(1)).get('token') || '';
  history.replaceState(null, '', location.pathname);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) { root.textContent = 'This approval link is invalid.'; return; }
  const post = async decision => {
    const response = await fetch('/api/v1/auth/owner-approval', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token, decision })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error && payload.error.code || 'APPROVAL_REQUEST_FAILED');
    return payload;
  };
  const line = (label, value) => {
    const dt = document.createElement('dt'); dt.textContent = label;
    const dd = document.createElement('dd'); dd.textContent = String(value == null ? '' : value);
    root.append(dt, dd);
  };
  try {
    const payload = await post('view');
    const request = payload.request;
    root.replaceChildren();
    const title = document.createElement('h1'); title.textContent = 'OpsCore sign-in approval';
    root.append(title);
    line('Provider', request.provider);
    line('Verified email', request.email);
    line('Client', request.origin);
    line('Request', request.requestId);
    line('Expires', request.expiresAt);
    line('Status', request.status);
    if (!request.decidable) return;
    const actions = document.createElement('p');
    for (const decision of ['approve', 'reject']) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = decision === 'approve' ? 'Approve sign-in' : 'Reject sign-in';
      button.addEventListener('click', async () => {
        button.disabled = true;
        for (const item of actions.querySelectorAll('button')) item.disabled = true;
        try {
          const result = await post(decision);
          root.replaceChildren();
          const done = document.createElement('h1'); done.textContent = 'Decision recorded';
          const status = document.createElement('p'); status.textContent = 'Request ' + result.requestId + ': ' + result.status + '. The requester must authenticate again.';
          root.append(done, status);
        } catch (error) {
          const message = document.createElement('p'); message.textContent = error.message;
          root.append(message);
        }
      });
      actions.append(button, document.createTextNode(' '));
    }
    root.append(actions);
  } catch (error) {
    root.textContent = 'Approval request unavailable: ' + error.message;
  }
})();
</script></body></html>`;
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; script-src 'nonce-" + nonce + "'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer'
    });
    return res.end(html);
  }
  if (url.pathname === '/api/v1/auth/owner-approval' && req.method === 'POST') {
    try { loginRateLimit(req); } catch (error) { return fail(res, error); }
    return rawBody(req).then(raw => {
      const fields = new URLSearchParams(raw.toString('utf8'));
      const token = fields.get('token');
      const decision = fields.get('decision');
      if (decision === 'view') {
        const request = ownerApprovalLogin.viewRequest({ db: store.db, token });
        return json(res, 200, { request }, { 'cache-control': 'no-store', pragma: 'no-cache' });
      }
      const result = ownerApprovalLogin.decide({
        db: store.db, token, decision,
        decidedBy: 'owner-email-bearer', audit: ownerApprovalAudit
      });
      return json(res, 200, result, { 'cache-control': 'no-store', pragma: 'no-cache' });
    }).catch(error => fail(res, error));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/mobile-start') {
    try { loginRateLimit(req); } catch (error) { return fail(res, error); }
    return (async () => {
      try {
        if (authProviderGate() !== 'oidc') throw new Error('AUTH_MODE_OIDC_REQUIRED');
        const provider = String(url.searchParams.get('provider') || '').toLowerCase();
        if (!new Set(['google','github','microsoft','apple']).has(provider)) throw new Error('OIDC_PROVIDER_UNSUPPORTED');
        const state = String(url.searchParams.get('state') || '');
        const nonce = String(url.searchParams.get('nonce') || '');
        const codeChallenge = String(url.searchParams.get('codeChallenge') || '');
        if (!/^[A-Za-z0-9_-]{43}$/.test(state) || !/^[A-Za-z0-9_-]{43}$/.test(nonce)
            || !/^[A-Za-z0-9_-]{43}$/.test(codeChallenge)) throw new Error('OIDC_MOBILE_REQUEST_INVALID');
        const redirectUri = mobileOidcRedirectUri();
        const { issuer, audience, clientId } = oidcIssuerConfig();
        if (!process.env.OIDC_CLIENT_SECRET || String(process.env.OIDC_STATE_SECRET || '').length < 32) throw new Error('OIDC_SERVER_CONFIGURATION_REQUIRED');
        const discoveryUrl = new URL('.well-known/openid-configuration', issuer.endsWith('/') ? issuer : issuer + '/.');
        const discoveryResponse = await fetch(discoveryUrl, { headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(8000) });
        if (!discoveryResponse.ok) throw new Error('OIDC_DISCOVERY_FAILED');
        const discovery = await discoveryResponse.json();
        if (String(discovery.issuer || '').replace(/\/$/, '') !== issuer || !discovery.authorization_endpoint || !discovery.token_endpoint) throw new Error('OIDC_DISCOVERY_INVALID');
        const authorizationEndpoint = new URL(discovery.authorization_endpoint);
        const tokenEndpoint = new URL(discovery.token_endpoint);
        if (authorizationEndpoint.origin !== new URL(issuer).origin || tokenEndpoint.origin !== new URL(issuer).origin
            || authorizationEndpoint.protocol !== 'https:' || tokenEndpoint.protocol !== 'https:') throw new Error('OIDC_ENDPOINT_ORIGIN_INVALID');
        const signedState = signMobileOidcState({
          state, nonce, codeChallenge, provider, secret: process.env.OIDC_STATE_SECRET
        });
        authorizationEndpoint.search = new URLSearchParams({
          client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: 'openid profile email',
          state: signedState, nonce, code_challenge: codeChallenge, code_challenge_method: 'S256', kc_idp_hint: provider
        }).toString();
        return json(res, 200, { authorizationUrl: authorizationEndpoint.toString(), redirectUri, provider, state: signedState }, { 'cache-control': 'no-store', pragma: 'no-cache' });
      } catch (error) { return fail(res, error); }
    })();
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/auth/oidc/mobile-exchange') {
    try { loginRateLimit(req); } catch (error) { return fail(res, error); }
    return body(req).then(async b => {
      if (authProviderGate() !== 'oidc') throw new Error('AUTH_MODE_OIDC_REQUIRED');
      const code = String(b.code || '').trim();
      const codeVerifier = String(b.codeVerifier || '').trim();
      const nonce = String(b.nonce || '').trim();
      if (!code || code.length > 4096 || !/^[A-Za-z0-9._~-]{43,128}$/.test(codeVerifier)
          || !/^[A-Za-z0-9_-]{43}$/.test(nonce)) throw new Error('OIDC_MOBILE_EXCHANGE_INVALID');
      const providerHint = String(b.provider || '').toLowerCase();
      const mobileState = verifyMobileOidcState({
        signedState: b.state, nonce, codeVerifier, provider: providerHint,
        secret: process.env.OIDC_STATE_SECRET
      });
      const provider = mobileState.provider;
      const redirectUri = mobileOidcRedirectUri();
      const { issuer, audience, clientId } = oidcIssuerConfig();
      const clientSecret = String(process.env.OIDC_CLIENT_SECRET || '');
      if (!clientSecret) throw new Error('OIDC_SERVER_CONFIGURATION_REQUIRED');
      const discoveryUrl = new URL('.well-known/openid-configuration', issuer.endsWith('/') ? issuer : issuer + '/.');
      const discoveryResponse = await fetch(discoveryUrl, { headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(8000) });
      if (!discoveryResponse.ok) throw new Error('OIDC_DISCOVERY_FAILED');
      const discovery = await discoveryResponse.json();
      if (String(discovery.issuer || '').replace(/\/$/, '') !== issuer || !discovery.token_endpoint
          || new URL(discovery.token_endpoint).origin !== new URL(issuer).origin || new URL(discovery.token_endpoint).protocol !== 'https:') {
        throw new Error('OIDC_DISCOVERY_INVALID');
      }
      const tokenResponse = await fetch(discovery.token_endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body: new URLSearchParams({
          grant_type: 'authorization_code', client_id: clientId, client_secret: clientSecret,
          code, redirect_uri: redirectUri, code_verifier: codeVerifier
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(8000)
      });
      const tokenPayload = await tokenResponse.json().catch(() => ({}));
      if (!tokenResponse.ok || !tokenPayload.id_token) throw new Error('OIDC_TOKEN_EXCHANGE_FAILED');
      const identity = { ...await verifyOidcIdToken(tokenPayload.id_token, nonce), provider };
      if (store.db && typeof store.db.setSession === 'function') store.db.setSession({ tenantId: '', userId: '', accessMode: 'auth' });
      let out;
      if (!b.approvalToken) {
        const approval = await createOwnerApprovalRequest(identity, 'mobile');
        return json(res, 202, { approvalRequired: true, requestId: approval.requestId, resumeToken: approval.resumeToken, expiresAt: approval.expiresAt }, { 'cache-control': 'no-store', pragma: 'no-cache' });
      }
      out = ownerApprovalLogin.consume({
        db: store.db, token: b.approvalToken, identity,
        issueSession: () => store.loginOidc(identity, b.organizationId || null),
        audit: ownerApprovalAudit
      }).session;
      if (store.db && typeof store.db.setSession === 'function' && out && (out.organizationId || out.organization?.id)) {
        store.db.setSession({ tenantId: out.organizationId || out.organization.id, userId: out.userId || out.user?.id || '', sessionId: out.sessionId || '', accessMode: 'field' });
      }
      return json(res, 200, {
        user: out.user, userId: out.userId || out.user?.id,
        organization: out.organization, organizationId: out.organizationId || out.organization?.id,
        role: out.role, expiresAt: out.expiresAt, token: out.token
      }, { 'cache-control': 'no-store', pragma: 'no-cache' });
    }).catch(error => fail(res, error));
  }

  if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/start') {
    return (async () => {
    try {
      if (authProviderGate() !== 'oidc') throw new Error('AUTH_MODE_OIDC_REQUIRED');
      const provider = String(url.searchParams.get('provider') || '').toLowerCase();
      const intent = String(url.searchParams.get('intent') || 'login').toLowerCase();
      const organizationId = String(url.searchParams.get('organizationId') || '').trim();
      if (intent === 'signup' && (!organizationId || organizationId.length > 128)) throw new Error('ORGANIZATION_CODE_REQUIRED');
      const providers = new Set(['google', 'github', 'microsoft', 'apple', 'facebook', 'email']);
      if (!providers.has(provider) || !['login', 'signup'].includes(intent) || (intent === 'signup' && provider !== 'email')) throw new Error('OIDC_PROVIDER_UNSUPPORTED');
      const { issuer, audience, clientId } = oidcIssuerConfig();
      const clientSecret = String(process.env.OIDC_CLIENT_SECRET || '');
      const stateSecret = String(process.env.OIDC_STATE_SECRET || '');
      const redirectUri = String(process.env.OIDC_REDIRECT_URI || '').trim();
      if (!clientSecret || stateSecret.length < 32 || !redirectUri) throw new Error('OIDC_SERVER_CONFIGURATION_REQUIRED');
      const callback = new URL(redirectUri);
      if (callback.pathname !== '/api/v1/auth/oidc/callback' || callback.search || callback.hash || (config.nodeEnv === 'production' && callback.protocol !== 'https:')) throw new Error('OIDC_REDIRECT_URI_INVALID');
      const discoveryUrl = new URL('.well-known/openid-configuration', issuer.endsWith('/') ? issuer : issuer + '/.');
      const discoveryResponse = await fetch(discoveryUrl, { headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(8000) });
      if (!discoveryResponse.ok) throw new Error('OIDC_DISCOVERY_FAILED');
      const discovery = await discoveryResponse.json();
      if (String(discovery.issuer || '').replace(/\/$/, '') !== issuer || !discovery.authorization_endpoint || !discovery.token_endpoint) throw new Error('OIDC_DISCOVERY_INVALID');
      const authorizationEndpoint = new URL(discovery.authorization_endpoint);
      const tokenEndpoint = new URL(discovery.token_endpoint);
      if (authorizationEndpoint.origin !== new URL(issuer).origin || tokenEndpoint.origin !== new URL(issuer).origin || authorizationEndpoint.protocol !== 'https:' || tokenEndpoint.protocol !== 'https:') throw new Error('OIDC_ENDPOINT_ORIGIN_INVALID');
      const state = crypto.randomBytes(32).toString('base64url');
      const nonce = crypto.randomBytes(32).toString('base64url');
      const verifier = crypto.randomBytes(48).toString('base64url');
      const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
      const payload = Buffer.from(JSON.stringify({ state, nonce, verifier, provider, intent, organizationId: intent === 'signup' ? organizationId : null, createdAt: Date.now() })).toString('base64url');
      const signature = crypto.createHmac('sha256', stateSecret).update(payload).digest('base64url');
      const stateCookie = '__Host-opscore_oidc_state=' + payload + '.' + signature + '; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=600';
      // Provider-specific hint is selected by the configured OIDC adapter.
      // Keycloak remains the default; Auth0 uses its connection parameter and
      // requires an explicit allowlisted connection mapping for each visible button.
      const providerHintParams = provider === 'email' ? {} : { kc_idp_hint: provider };
      if (provider !== 'email' && String(process.env.OIDC_PROVIDER_TYPE || '').trim().toLowerCase() === 'auth0') {
        let connections;
        try { connections = JSON.parse(String(process.env.OIDC_PROVIDER_CONNECTIONS_JSON || '{}')); }
        catch { throw new Error('OIDC_PROVIDER_CONNECTIONS_INVALID'); }
        if (!connections || typeof connections !== 'object' || Array.isArray(connections)) throw new Error('OIDC_PROVIDER_CONNECTIONS_INVALID');
        const connection = String(connections[provider] || '').trim();
        if (!connection || connection.length > 128 || !/^[A-Za-z0-9_-]+$/.test(connection)) {
          throw new Error('OIDC_PROVIDER_CONNECTION_NOT_CONFIGURED');
        }
        delete providerHintParams.kc_idp_hint;
        providerHintParams.connection = connection;
      }
      if (intent === 'signup' && String(process.env.OIDC_PROVIDER_TYPE || '').trim().toLowerCase() === 'auth0') {
        providerHintParams.screen_hint = 'signup';
      }
      authorizationEndpoint.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid profile email',
        state,
        nonce,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        ...providerHintParams
      }).toString();
      res.writeHead(302, { location: authorizationEndpoint.toString(), 'set-cookie': stateCookie, 'cache-control': 'no-store' });
      return res.end();
    } catch (error) { return fail(res, error); }
    })();
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/callback') {
    return (async () => {
    const clearStateCookie = '__Host-opscore_oidc_state=; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=0';
    const failCallback = () => { res.writeHead(303, { location: '/control-plane.html?sso_error=identity_login_failed', 'set-cookie': clearStateCookie, 'cache-control': 'no-store' }); res.end(); };
    let pending = null;
    let verifiedIdentity = null;
    try {
      if (authProviderGate() !== 'oidc') throw new Error('AUTH_MODE_OIDC_REQUIRED');
      const code = String(url.searchParams.get('code') || '');
      const returnedState = String(url.searchParams.get('state') || '');
      if (!code || !returnedState || url.searchParams.has('error')) throw new Error('OIDC_CALLBACK_INVALID');
      const cookie = String(req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith('__Host-opscore_oidc_state='));
      if (!cookie) throw new Error('OIDC_STATE_COOKIE_MISSING');
      const packed = decodeURIComponent(cookie.slice('__Host-opscore_oidc_state='.length));
      const splitAt = packed.lastIndexOf('.');
      if (splitAt <= 0) throw new Error('OIDC_STATE_COOKIE_INVALID');
      const payloadPart = packed.slice(0, splitAt);
      const signature = packed.slice(splitAt + 1);
      const stateSecret = String(process.env.OIDC_STATE_SECRET || '');
      if (stateSecret.length < 32) throw new Error('OIDC_SERVER_CONFIGURATION_REQUIRED');
      const expected = crypto.createHmac('sha256', stateSecret).update(payloadPart).digest();
      const actual = Buffer.from(signature, 'base64url');
      if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) throw new Error('OIDC_STATE_SIGNATURE_INVALID');
      pending = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
      if (pending.state !== returnedState || Date.now() - Number(pending.createdAt) > 10 * 60 * 1000 || Date.now() < Number(pending.createdAt)) throw new Error('OIDC_STATE_INVALID');
      const { issuer, audience, clientId } = oidcIssuerConfig();
      const clientSecret = String(process.env.OIDC_CLIENT_SECRET || '');
      const redirectUri = String(process.env.OIDC_REDIRECT_URI || '').trim();
      if (!clientSecret || !redirectUri) throw new Error('OIDC_SERVER_CONFIGURATION_REQUIRED');
      const discoveryUrl = new URL('.well-known/openid-configuration', issuer.endsWith('/') ? issuer : issuer + '/.');
      const discoveryResponse = await fetch(discoveryUrl, { headers: { accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(8000) });
      if (!discoveryResponse.ok) throw new Error('OIDC_DISCOVERY_FAILED');
      const discovery = await discoveryResponse.json();
      if (String(discovery.issuer || '').replace(/\/$/, '') !== issuer || !discovery.token_endpoint || new URL(discovery.token_endpoint).origin !== new URL(issuer).origin) throw new Error('OIDC_DISCOVERY_INVALID');
      const tokenResponse = await fetch(discovery.token_endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body: new URLSearchParams({ grant_type: 'authorization_code', client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri, code_verifier: pending.verifier }),
        redirect: 'error',
        signal: AbortSignal.timeout(8000)
      });
      const tokenPayload = await tokenResponse.json().catch(() => ({}));
      if (!tokenResponse.ok || !tokenPayload.id_token) throw new Error('OIDC_TOKEN_EXCHANGE_FAILED');
      verifiedIdentity = { ...await verifyOidcIdToken(tokenPayload.id_token, pending.nonce), provider: pending.provider };
      if (store.db && typeof store.db.setSession === 'function') store.db.setSession({ tenantId: '', userId: '', accessMode: 'auth' });
      const resumeToken = parseCookies(req)['__Host-opscore_oidc_resume'];
      let out;
      if (pending.intent === 'signup') {
        if (!pending.organizationId) throw new Error('ORGANIZATION_CODE_REQUIRED');
        const tenantResumeToken = parseCookies(req)['__Host-opscore_tenant_join_resume'];
        if (!tenantResumeToken) {
          const approval = await createTenantJoinApprovalRequest(verifiedIdentity, pending.organizationId);
          const resumeCookie = '__Host-opscore_tenant_join_resume=' + encodeURIComponent(approval.resumeToken) + '; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=86400';
          res.writeHead(303, { location: '/control-plane.html?sso_status=tenant_join_request_sent', 'set-cookie': [clearStateCookie, resumeCookie], 'cache-control': 'no-store', pragma: 'no-cache' });
          return res.end();
        }
        const provisioned = tenantJoinRequests.provision({ db: store.db, token: tenantResumeToken, identity: verifiedIdentity });
        if (String(provisioned.organization_id) !== String(pending.organizationId)) throw new Error('TENANT_JOIN_IDENTITY_MISMATCH');
        out = store.loginOidc(verifiedIdentity, provisioned.organization_id);
        await notifyOwnerOfSuccessfulLogin({ email: verifiedIdentity.email, provider: verifiedIdentity.provider, origin: 'web' });
        if (store.db && typeof store.db.setSession === 'function') store.db.setSession({ tenantId: out.organizationId, userId: out.userId, sessionId: out.sessionId, accessMode: 'field' });
        const sessionCookie = '__Host-opscore_session=' + encodeURIComponent(out.token) + '; HttpOnly; Secure; Path=/; SameSite=Strict';
        const clearResumeCookie = '__Host-opscore_tenant_join_resume=; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=0';
        res.writeHead(303, { location: '/control-plane.html', 'set-cookie': [sessionCookie, clearStateCookie, clearResumeCookie], 'cache-control': 'no-store', pragma: 'no-cache' });
        return res.end();
      }
      if (!resumeToken) {
        const approval = await createOwnerApprovalRequest(verifiedIdentity, 'web');
        const resumeCookie = '__Host-opscore_oidc_resume=' + encodeURIComponent(approval.resumeToken) + '; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=900';
        res.writeHead(303, { location: '/control-plane.html?sso_status=owner_approval_required', 'set-cookie': [clearStateCookie, resumeCookie], 'cache-control': 'no-store', pragma: 'no-cache' });
        return res.end();
      }
      out = ownerApprovalLogin.consume({
        db: store.db, token: resumeToken, identity: verifiedIdentity,
        issueSession: () => store.loginOidc(verifiedIdentity),
        audit: ownerApprovalAudit
      }).session;
      await notifyOwnerOfSuccessfulLogin({ email: verifiedIdentity.email, provider: verifiedIdentity.provider, origin: 'web' });
      if (store.db && typeof store.db.setSession === 'function' && out && (out.organizationId || out.organization?.id)) store.db.setSession({ tenantId: out.organizationId || out.organization.id, userId: out.userId || out.user?.id || '', sessionId: out.sessionId || '', accessMode: 'field' });
      const sessionCookie = '__Host-opscore_session=' + encodeURIComponent(out.token) + '; HttpOnly; Secure; Path=/; SameSite=Strict';
      const clearResumeCookie = '__Host-opscore_oidc_resume=; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=0';
      res.writeHead(303, { location: '/control-plane.html', 'set-cookie': [sessionCookie, clearStateCookie, clearResumeCookie], 'cache-control': 'no-store', pragma: 'no-cache' });
      return res.end();
    } catch (error) {
      const code = String(error?.code || error?.message || '');
      if (pending?.intent === 'signup' && code === 'TENANT_JOIN_APPROVAL_PENDING') {
        res.writeHead(303, { location: '/control-plane.html?sso_status=tenant_join_request_pending', 'set-cookie': clearStateCookie, 'cache-control': 'no-store', pragma: 'no-cache' });
        return res.end();
      }
      if (pending?.intent === 'signup' && ['TENANT_JOIN_APPROVAL_REJECTED','TENANT_JOIN_REQUEST_EXPIRED','TENANT_JOIN_IDENTITY_MISMATCH'].includes(code)) {
        const clearResumeCookie = '__Host-opscore_tenant_join_resume=; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=0';
        const state = code === 'TENANT_JOIN_APPROVAL_REJECTED' ? 'tenant_join_rejected' : code === 'TENANT_JOIN_REQUEST_EXPIRED' ? 'tenant_join_expired' : 'tenant_join_identity_mismatch';
        res.writeHead(303, { location: '/control-plane.html?sso_error=' + state, 'set-cookie': [clearStateCookie, clearResumeCookie], 'cache-control': 'no-store', pragma: 'no-cache' });
        return res.end();
      }
      if (verifiedIdentity && ['OIDC_IDENTITY_NOT_LINKED', 'OIDC_USER_NOT_PROVISIONED'].includes(code)) {
        try {
          const { notifyOwnerOfIdentityAccessRequest } = require('./identity-access-notification');
          await notifyOwnerOfIdentityAccessRequest(verifiedIdentity, pending?.provider);
          res.writeHead(303, {
            location: '/control-plane.html?sso_status=access_request_sent',
            'set-cookie': clearStateCookie,
            'cache-control': 'no-store',
            pragma: 'no-cache'
          });
          return res.end();
        } catch (notificationError) {
          console.error('auth.oidc.access_request_notification_failed', {
            code: String(notificationError?.code || notificationError?.message || 'UNKNOWN').slice(0, 100)
          });
        }
      }
      if (code === 'TENANT_JOIN_APPROVAL_PENDING') {
        res.writeHead(303, {
          location: '/control-plane.html?sso_status=tenant_join_request_pending',
          'set-cookie': clearStateCookie,
          'cache-control': 'no-store',
          pragma: 'no-cache'
        });
        return res.end();
      }
      if (['TENANT_JOIN_APPROVAL_REJECTED','TENANT_JOIN_REQUEST_EXPIRED','TENANT_JOIN_REQUEST_NOT_FOUND',
           'TENANT_JOIN_REQUEST_NOT_PENDING','TENANT_JOIN_IDENTITY_MISMATCH'].includes(code)) {
        const clearTenantResume = '__Host-opscore_tenant_join_resume=; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=0';
        res.writeHead(303, {
          location: '/control-plane.html?sso_error=tenant_join_' + encodeURIComponent(code.toLowerCase()),
          'set-cookie': [clearStateCookie, clearTenantResume],
          'cache-control': 'no-store',
          pragma: 'no-cache'
        });
        return res.end();
      }
      if (code === 'APPROVAL_PENDING_OWNER_DECISION') {
        res.writeHead(303, {
          location: '/control-plane.html?sso_status=owner_approval_pending',
          'set-cookie': clearStateCookie,
          'cache-control': 'no-store',
          pragma: 'no-cache'
        });
        return res.end();
      }
      if (['APPROVAL_REJECTED', 'APPROVAL_REQUEST_EXPIRED', 'APPROVAL_IDENTITY_MISMATCH',
           'APPROVAL_TOKEN_ALREADY_USED', 'APPROVAL_REQUEST_NOT_FOUND'].includes(code)) {
        const clearResumeCookie = '__Host-opscore_oidc_resume=; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=0';
        res.writeHead(303, {
          location: '/control-plane.html?sso_error=owner_approval_' + encodeURIComponent(code.toLowerCase()),
          'set-cookie': [clearStateCookie, clearResumeCookie],
          'cache-control': 'no-store',
          pragma: 'no-cache'
        });
        return res.end();
      }
      return failCallback();
    }
    })();
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/map/basemap-config') {
    // Public basemap opt-in for static CDN deployments (Vercel). Same ADR-006 gate as HTML injection.
    const enabled = externalDispatcherMapAssetsEnabled();
    if (!enabled) {
      return json(res, 200, {
        enabled: false,
        styleUrl: 'local',
        providerLabel: 'OpsCore local GIS · no external provider',
        attribution: ''
      });
    }
    const styleUrl = dispatcherExternalStyleUrl();
    const key = dispatcherStreetMapKey();
    return json(res, 200, {
      enabled: true,
      styleUrl,
      providerLabel: key ? 'Licensed street map (MapTiler Streets)' : 'External street map (OpenFreeMap Liberty)',
      attribution: key ? '© MapTiler © OpenStreetMap contributors' : '© OpenFreeMap © OpenStreetMap contributors'
    });
  }

  if (req.method === 'GET' && url.pathname === '/api/v1/auth/oidc/config') {
    try {
      if (authProviderGate() !== 'oidc') return json(res, 200, { enabled: false, reason: 'AUTH_MODE_OIDC_REQUIRED' }, { 'cache-control': 'no-store' });
      const ownerEmail = String(process.env.OPSC_IDENTITY_OWNER_EMAIL || '').trim();
      const ownerEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail);
      const emailReadiness = require('./adapters/notifications').providerStatus().email;
      if (!ownerEmailValid || !emailReadiness.configured) {
        return json(res, 200, { enabled: false, reason: 'OWNER_APPROVAL_EMAIL_NOT_CONFIGURED' }, { 'cache-control': 'no-store' });
      }
      const { issuer, audience, clientId } = oidcIssuerConfig();
      const redirectUri = String(process.env.OIDC_REDIRECT_URI || '').trim();
      const callback = redirectUri ? new URL(redirectUri) : null;
      if (!process.env.OIDC_CLIENT_SECRET || String(process.env.OIDC_STATE_SECRET || '').length < 32 || !callback || callback.pathname !== '/api/v1/auth/oidc/callback' || callback.search || callback.hash || (config.nodeEnv === 'production' && callback.protocol !== 'https:')) throw new Error('OIDC_SERVER_CONFIGURATION_REQUIRED');
      let mobileEnabled = false; try { mobileOidcRedirectUri(); mobileEnabled = true; } catch { /* Native SSO stays unavailable until its exact app callback is configured. */ }
      return json(res, 200, { enabled: true, mobileEnabled, issuer, clientId, providers: ['google','github','microsoft','apple','facebook'], signupEnabled: true }, { 'cache-control': 'no-store' });
    } catch (error) { return fail(res, error); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/auth/oidc/exchange') {
    return body(req).then(async b => {
      if (authProviderGate() !== 'oidc') throw new Error('AUTH_MODE_OIDC_REQUIRED');
      const nonce = String(b.nonce || '').trim();
      if (!nonce) throw new Error('OIDC_NONCE_REQUIRED');
      const provider = String(b.provider || '').toLowerCase();
      if (!ownerApprovalLogin.PROVIDERS.includes(provider)) throw new Error('OIDC_PROVIDER_UNSUPPORTED');
      const identity={...await verifyOidcIdToken(b.idToken,nonce),provider};
      if (store.db && typeof store.db.setSession === 'function') store.db.setSession({ tenantId: '', userId: '', accessMode: 'auth' });
      if (!b.approvalToken) {
        const approval = await createOwnerApprovalRequest(identity, 'mobile');
        return json(res, 202, { approvalRequired: true, requestId: approval.requestId, resumeToken: approval.resumeToken, expiresAt: approval.expiresAt }, { 'cache-control': 'no-store', pragma: 'no-cache' });
      }
      const out=ownerApprovalLogin.consume({
        db: store.db, token: b.approvalToken, identity,
        issueSession: () => store.loginOidc(identity,b.organizationId),
        audit: ownerApprovalAudit
      }).session;
      if (store.db && typeof store.db.setSession === 'function' && out && (out.organizationId || out.organization?.id)) store.db.setSession({ tenantId: out.organizationId || out.organization.id, userId: out.userId || out.user?.id || '', sessionId: out.sessionId || '', accessMode: 'field' });
      return json(res,200,{user:out.user,organization:out.organization,role:out.role,expiresAt:out.expiresAt},{'cache-control':'no-store','pragma':'no-cache','set-cookie':`__Host-opscore_session=${ encodeURIComponent(out.token) }; HttpOnly; Path=/; SameSite=Strict; Secure`});
    }).catch(e=>fail(res,e));
  }

  if (req.method === 'POST' && url.pathname === '/api/v1/auth/otp/request') {
    try {
      const loginLimit = loginRateLimit(req);
      res.setHeader('x-login-rate-remaining', String(loginLimit.remaining));
    } catch (e) {
      return fail(res, e);
    }
    let authMode;
    try { authMode = authProviderGate(); } catch (e) { return fail(res, e); }
    if (authMode === 'oidc') return fail(res, Object.assign(new Error('OIDC_LOCAL_LOGIN_FORBIDDEN'), { code: 'OIDC_LOCAL_LOGIN_FORBIDDEN' }));
    return body(req).then(async (b) => runWithRequest(async () => {
      if (store.db && typeof store.db.setSession === 'function') store.db.setSession({ tenantId: '', userId: '', accessMode: 'auth' });
      const otp = getEmailOtp();
      const ipKey = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
      try {
        await otp.issue(b && b.email, ipKey);
      } catch (e) {
        if (e && e.message === 'OTP_RESEND_RATE_LIMITED') throw Object.assign(new Error('OTP_RESEND_RATE_LIMITED'), { code: 'OTP_RESEND_RATE_LIMITED', status: 429 });
        if (e && e.message === 'OTP_RATE_LIMITED') throw Object.assign(new Error('OTP_RATE_LIMITED'), { code: 'OTP_RATE_LIMITED', status: 429 });
        if (e && e.message === 'OTP_EMAIL_DELIVERY_FAILED') throw Object.assign(new Error('OTP_EMAIL_DELIVERY_FAILED'), { code: 'OTP_EMAIL_DELIVERY_FAILED', status: 503 });
        if (e && e.message === 'OTP_SERVER_CONFIGURATION_REQUIRED') throw e;
        throw e;
      }
      // Enumeration-safe uniform response.
      return json(res, 200, { accepted: true, expiresInSeconds: 600 }, { 'cache-control': 'no-store' });
    })).catch((e) => fail(res, e));
  }

  if (req.method === 'POST' && url.pathname === '/api/v1/auth/otp/verify') {
    try {
      const loginLimit = loginRateLimit(req);
      res.setHeader('x-login-rate-remaining', String(loginLimit.remaining));
    } catch (e) {
      return fail(res, e);
    }
    let authMode;
    try { authMode = authProviderGate(); } catch (e) { return fail(res, e); }
    if (authMode === 'oidc') return fail(res, Object.assign(new Error('OIDC_LOCAL_LOGIN_FORBIDDEN'), { code: 'OIDC_LOCAL_LOGIN_FORBIDDEN' }));
    return body(req).then(async (b) => runWithRequest(async () => {
      if (store.db && typeof store.db.setSession === 'function') store.db.setSession({ tenantId: '', userId: '', accessMode: 'auth' });
      const otp = getEmailOtp();
      const ok = otp.consume(b && b.email, b && b.code);
      if (!ok) throw Object.assign(new Error('INVALID_CREDENTIALS'), { code: 'INVALID_CREDENTIALS' });
      const out = store.loginWithVerifiedEmail(b.email, b.organizationId, 'login.email_otp');
      if (store.db && typeof store.db.setSession === 'function' && out && (out.organizationId || out.organization?.id)) {
        store.db.setSession({
          tenantId: out.organizationId || out.organization.id,
          userId: out.userId || out.user?.id || '',
          sessionId: out.sessionId || '',
          accessMode: 'field'
        });
      }
      await notifyOwnerOfSuccessfulLogin({ email: out.user?.email || b.email, provider: 'email_otp', origin: 'web' });
      return json(res, 200, {
        user: out.user,
        organization: out.organization,
        role: out.role,
        expiresAt: out.expiresAt
      }, {
        'cache-control': 'no-store',
        'pragma': 'no-cache',
        'set-cookie': `__Host-opscore_session=${encodeURIComponent(out.token)}; HttpOnly; Path=/; SameSite=Strict; Secure`
      });
    })).catch((e) => fail(res, e));
  }

  if (req.method === 'GET' && url.pathname === '/api/v1/auth/otp/config') {
    let authMode = 'local';
    try { authMode = authProviderGate(); } catch (_) { /* report disabled */ }
    const secretOk = Buffer.byteLength(String(process.env.OPSC_EMAIL_OTP_SECRET || process.env.OIDC_STATE_SECRET || '')) >= 32;
    const emailReady = (() => {
      try { return require('./adapters/notifications').providerStatus().email; } catch { return { configured: false }; }
    })();
    const enabled = (authMode === 'local' || authMode === 'email_otp') && secretOk && !!emailReady.configured;
    return json(res, 200, {
      enabled,
      mode: authMode,
      expiresInSeconds: 600,
      resendCooldownMs: 60000,
      reason: enabled ? null : (!secretOk ? 'OTP_SECRET_REQUIRED' : (!emailReady.configured ? 'EMAIL_PROVIDER_REQUIRED' : (authMode === 'oidc' ? 'AUTH_MODE_OIDC_REQUIRED' : 'OTP_DISABLED')))
    }, { 'cache-control': 'no-store' });
  }

  if (req.method === 'POST' && (url.pathname === '/api/v1/auth/login' || url.pathname === '/api/v1/auth/mobile-login')) {
    try {
      const loginLimit = loginRateLimit(req);
      res.setHeader('x-login-rate-remaining', String(loginLimit.remaining));
    } catch (e) {
      console.error('auth.login.rate_limit_failed', { code: String(e?.message || 'UNKNOWN').split(':')[0].slice(0, 120) });
      return fail(res, e);
    }
    let authMode;
    try { authMode = authProviderGate(); } catch (e) {
      console.error('auth.login.provider_gate_failed', { code: String(e?.message || 'UNKNOWN').split(':')[0].slice(0, 120) });
      return fail(res,e);
    }
    if (authMode === 'oidc') return fail(res, Object.assign(new Error('OIDC_LOCAL_LOGIN_FORBIDDEN'), { code:'OIDC_LOCAL_LOGIN_FORBIDDEN' }));
    if (authMode === 'email_otp') return fail(res, Object.assign(new Error('PASSWORD_LOGIN_DISABLED'), { code:'PASSWORD_LOGIN_DISABLED' }));
    return body(req).then(async b => runWithRequest(async () => {
      if (store.db && typeof store.db.setSession === 'function') store.db.setSession({ tenantId: '', userId: '', accessMode: 'auth' });
      const out = await store.loginAsync(b.email, b.password, b.organizationId);
      if (url.pathname === '/api/v1/auth/login') {
        await notifyOwnerOfSuccessfulLogin({ email: out.user?.email || b.email, provider: 'password', origin: 'web' });
      }
      if (store.db && typeof store.db.setSession === 'function' && out && (out.organizationId || out.organization?.id)) store.db.setSession({ tenantId: out.organizationId || out.organization.id, userId: out.userId || out.user?.id || '', sessionId: out.sessionId || '', accessMode: 'field' });
      if (url.pathname === '/api/v1/auth/mobile-login') {
        return json(res, 200, {
          user: out.user,
          userId: out.userId || out.user?.id,
          organization: out.organization,
          organizationId: out.organizationId || out.organization?.id,
          role: out.role,
          expiresAt: out.expiresAt,
          token: out.token
        }, { 'cache-control': 'no-store', 'pragma': 'no-cache' });
      }
      return json(res, 200, {
        ...out,
        token: undefined
      }, { 'set-cookie': `__Host-opscore_session=${ encodeURIComponent(out.token) }; HttpOnly; Path=/; SameSite=Strict; Secure` });
    }, req, res)).catch(e => {
      // Emit only a stable error code and correlation ID; never log credentials,
      // request bodies, password hashes, tokens, or provider exception details.
      console.error('auth.login.failed', {
        code: String(e?.message || 'UNKNOWN').split(':')[0].slice(0, 120),
        correlationId
      });
      return fail(res, e);
    });
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/auth/logout') {
    const raw = sessionTokenFromRequest(req);
    return json(res, 200, store.logout(raw), { 'set-cookie': '__Host-opscore_session=; Max-Age=0; HttpOnly; Path=/; SameSite=Strict; Secure' });
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/auth/password-reset')
    return body(req).then(b => json(res, 200, store.resetPassword(b.resetToken, b.password))).catch(e => fail(res, e));
  if (req.method === 'POST' && url.pathname === '/api/v1/auth/invitations/accept')
    return body(req).then(b => json(res, 200, store.acceptInvitation(b.inviteToken, {
      password: b.password,
      name: b.name
    }))).catch(e => fail(res, e));
  if (req.method === 'POST' && url.pathname === '/api/v1/self-scheduling/links') { const c=requireCtx(req,res);if(!c)return;try{requireScope(c,'admin');return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'self_schedule_link_create',idempotencyKey(req),b,()=>store.createSelfScheduleLink(c,b)),201)).catch(e=>fail(res,e));}catch(e){return fail(res,e);} }
  const ssl=url.pathname.match(/^\/api\/v1\/self-scheduling\/links\/([^/]+)\/revoke$/); if(ssl&&req.method==='POST'){const c=requireCtx(req,res);if(!c)return;try{requireScope(c,'admin');return idemJson(res,store.idempotentWrite(c,'self_schedule_link_revoke',idempotencyKey(req),{linkId:ssl[1]},()=>store.revokeSelfScheduleLink(c,ssl[1])),200);}catch(e){return fail(res,e);}}
  // Customer-facing Store and Portal APIs share one scoped customer session; bearer access remains supported for trusted clients.
  const portalBearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const portalCookies = parseCookies(req);
  const portalToken = portalBearer || portalCookies.__opscore_portal || null;
  if (req.method === 'POST' && url.pathname === '/api/v1/portal/logout') {
    const revoked = portalToken ? store.revokePortalAccess(portalToken) : false;
    return json(res, 200, { ok: true, revoked }, {
      'set-cookie': [
        '__opscore_portal=; Max-Age=0; HttpOnly; Path=/api/v1/; SameSite=Strict; Secure',
        '__opscore_portal=; Max-Age=0; HttpOnly; Path=/api/v1/portal; SameSite=Strict; Secure'
      ],
      'cache-control': 'no-store'
    });
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/portal/exchange') {
    return body(req).then(b => {
      const out = store.exchangePortalAccess(b.token);
      const maxAge = Math.max(0, Math.floor((new Date(out.expiresAt).getTime() - Date.now()) / 1000));
      return json(res, 200, {
        ok: true,
        expiresAt: out.expiresAt
      }, {
        'set-cookie': [
          `__opscore_portal=${ encodeURIComponent(out.token) }; HttpOnly; Path=/api/v1/; SameSite=Strict; Secure; Max-Age=${ maxAge }`,
          '__opscore_portal=; Max-Age=0; HttpOnly; Path=/api/v1/portal; SameSite=Strict; Secure'
        ],
        'cache-control': 'no-store'
      });
    }).catch(e => fail(res, e));
  }
  const psc=url.pathname.match(/^\/api\/v1\/portal\/self-scheduling\/([^/]+)\/candidates$/); if(psc&&req.method==='GET'){try{return json(res,200,store.selfScheduleCandidates(portalToken,psc[1]));}catch(e){return fail(res,e);}}
  const psb=url.pathname.match(/^\/api\/v1\/portal\/self-scheduling\/([^/]+)\/book$/); if(psb&&req.method==='POST'){
    // Token/link authentication is evaluated before write-protocol requirements so
    // unauthenticated portal callers receive 401 instead of IDEMPOTENCY_KEY_REQUIRED.
    try { store.selfScheduleCandidates(portalToken, psb[1]); } catch (tokenErr) {
      // FORBIDDEN on work-order mismatch still proves the token was valid; only
      // invalid/missing tokens should stop here before idempotency checks.
      if (String(tokenErr && tokenErr.message || tokenErr) === 'SELF_SCHEDULE_TOKEN_INVALID') return fail(res, tokenErr);
    }
    const k=idempotencyKey(req);if(!k)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'}));
    return body(req).then(b=>json(res,201,store.bookSelfSchedule(portalToken,psb[1],b,k))).catch(e=>fail(res,e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/portal/overview') {
    try {
      const session = store.portalContext(portalToken);
      if (!session) throw new Error('PORTAL_TOKEN_INVALID');
      const maxAge = Math.max(0, Math.floor((new Date(session.expiresAt).getTime() - Date.now()) / 1000));
      const overview = store.portalOverview(portalToken);
      return json(res, 200, overview, {
        'set-cookie': [
          `__opscore_portal=${ encodeURIComponent(portalToken) }; HttpOnly; Path=/api/v1/; SameSite=Strict; Secure; Max-Age=${ maxAge }`,
          '__opscore_portal=; Max-Age=0; HttpOnly; Path=/api/v1/portal; SameSite=Strict; Secure'
        ],
        'cache-control': 'no-store'
      });
    } catch (e) {
      return fail(res, e);
    }
  }
  const supply = new EnterpriseSupplyChain(store);
  if(req.method==='GET'&&url.pathname==='/api/v1/portal/documents'){try{return json(res,200,supply.listPortalDocuments(portalToken),{'cache-control':'no-store'});}catch(e){return fail(res,e);}}
  if(req.method==='POST'&&url.pathname==='/api/v1/portal/documents'){try{supply.assertPortalSession(portalToken);}catch(e){return fail(res,e);}const key=idempotencyKey(req);if(!key)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'}));return body(req,8000000).then(b=>json(res,201,supply.storePortalDocument(portalToken,b||{},key))).catch(e=>fail(res,e));}
  const portalDocument=url.pathname.match(/^\/api\/v1\/portal\/documents\/([^/]+)$/);
  if(req.method==='GET'&&portalDocument){try{return sendAttachment(res,supply.portalDocument(portalToken,decodeURIComponent(portalDocument[1])));}catch(e){return fail(res,e);}}
  if(req.method==='GET'&&url.pathname==='/api/v1/portal/preferences'){try{return json(res,200,supply.portalPreferences(portalToken),{'cache-control':'no-store'});}catch(e){return fail(res,e);}}
  if(req.method==='PATCH'&&url.pathname==='/api/v1/portal/preferences'){return body(req).then(b=>json(res,200,supply.updatePortalPreferences(portalToken,b||{}))).catch(e=>fail(res,e));}
  if(req.method==='GET'&&url.pathname==='/api/v1/portal/billing/config'){try{supply.assertPortalSession(portalToken);const publishableKey=String(process.env.STRIPE_PUBLISHABLE_KEY||'').trim();return json(res,200,{enabled:Boolean(publishableKey&&stripePaymentProviderConfigured()),publishableKey:publishableKey||null},{'cache-control':'no-store'});}catch(e){return fail(res,e);}}
  // The Store surface has a dedicated API namespace while reusing the
  // same tenant-scoped customer identity and authoritative commerce service.
  // Canonical commerce namespace. The former portal/store paths remain as
  // backwards-compatible aliases; both resolve to the same tenant-scoped
  // commerce service and never grant warehouse write access to the Store.
  if (req.method === 'GET' && url.pathname === '/api/v1/commerce/store/catalog') {
    try { return json(res, 200, supply.portalCatalog(portalToken, {sectorCode:url.searchParams.get('sector'),categoryCode:url.searchParams.get('category'),search:url.searchParams.get('q')})); }
    catch (e) { return fail(res,e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/portal/store/catalog') {
    try { return json(res, 200, supply.portalCatalog(portalToken, {sectorCode:url.searchParams.get('sector'),categoryCode:url.searchParams.get('category'),search:url.searchParams.get('q')})); }
    catch (e) { return fail(res,e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/commerce/store/orders') {
    try { supply.assertPortalSession(portalToken); } catch (e) { return fail(res,e); }
    const key=idempotencyKey(req);
    if(!key)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'}));
    return body(req).then(b => json(res,201,supply.createPortalOrder(portalToken,b||{},key))).catch(e => fail(res,e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/portal/store/orders') {
    try { supply.assertPortalSession(portalToken); } catch (e) { return fail(res,e); }
    const key=idempotencyKey(req);
    if(!key)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'}));
    return body(req).then(b => json(res,201,supply.createPortalOrder(portalToken,b||{},key))).catch(e => fail(res,e));
  }

  if (req.method === 'GET' && url.pathname === '/api/v1/portal/catalog') {
    try { return json(res, 200, supply.portalCatalog(portalToken, {sectorCode:url.searchParams.get('sector'),categoryCode:url.searchParams.get('category'),search:url.searchParams.get('q')})); }
    catch (e) { return fail(res,e); }
  }

  if (req.method === 'GET' && url.pathname === '/api/v1/portal/cases') { try { return json(res,200,supply.listPortalCases(portalToken)); } catch(e) { return fail(res,e); } }
  if (req.method === 'POST' && url.pathname === '/api/v1/portal/cases') {
    try { supply.assertPortalSession(portalToken); } catch (e) { return fail(res,e); }
    const key=idempotencyKey(req);if(!key)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'}));
    return body(req).then(b=>json(res,201,supply.createPortalCase(portalToken,b,key))).catch(e=>fail(res,e));
  }
  const portalCaseMessage=url.pathname.match(/^\/api\/v1\/portal\/cases\/([^/]+)\/messages$/);
  if (req.method === 'POST' && portalCaseMessage) {
    try { supply.assertPortalSession(portalToken); } catch (e) { return fail(res,e); }
    const key=idempotencyKey(req);if(!key)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'}));
    return body(req).then(b=>json(res,200,supply.addPortalCaseMessage(portalToken,decodeURIComponent(portalCaseMessage[1]),b,key))).catch(e=>fail(res,e));
  }
  const portalCaseDetails=url.pathname.match(/^\/api\/v1\/portal\/cases\/([^/]+)$/);
  if (req.method === 'GET' && portalCaseDetails) { try { return json(res,200,supply.portalCaseDetails(portalToken,decodeURIComponent(portalCaseDetails[1]))); } catch(e) { return fail(res,e); } }

  if (req.method === 'GET' && url.pathname === '/api/v1/portal/orders') {
    try { return json(res, 200, supply.portalOrders(portalToken)); } catch(e) { return fail(res,e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/portal/orders') {
    // Authenticate the customer before validating request metadata so unauthenticated
    // probes are consistently denied with 401, even when the idempotency key is absent.
    try { supply.assertPortalSession(portalToken); } catch (e) { return fail(res,e); }
    const key=idempotencyKey(req);if(!key)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'}));
    return body(req).then(b => json(res,201,supply.createPortalOrder(portalToken,b,key))).catch(e => fail(res,e));
  }

  const portalOrderCancel=url.pathname.match(/^\/api\/v1\/portal\/orders\/([^/]+)\/cancellation-request$/);
  if(req.method==='POST'&&portalOrderCancel){try{supply.assertPortalSession(portalToken);}catch(e){return fail(res,e);}const key=idempotencyKey(req);if(!key)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'}));return body(req).then(b=>json(res,201,supply.createPortalCancellationRequest(portalToken,decodeURIComponent(portalOrderCancel[1]),b||{},key))).catch(e=>fail(res,e));}
  const portalOrderPayment=url.pathname.match(/^\/api\/v1\/portal\/orders\/([^/]+)\/payment-intent$/);
  if(req.method==='POST'&&portalOrderPayment){
    try { supply.assertPortalSession(portalToken); } catch (e) { return fail(res,e); }
    const key=idempotencyKey(req);if(!key)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'}));
    try{
      const details=supply.portalOrderDetails(portalToken,decodeURIComponent(portalOrderPayment[1]));
      if(!details.invoice||!['issued','partially_paid','overdue'].includes(details.invoice.status))return json(res,409,{error:{code:'ORDER_INVOICE_NOT_PAYABLE'}});
      return createStripePaymentIntent(store,{organizationId:details.order.organization_id,role:'viewer'},details.invoice.id,key)
        .then(out=>json(res,200,out)).catch(e=>fail(res,e));
    }catch(e){return fail(res,e);}
  }

  const portalOrder = url.pathname.match(/^\/api\/v1\/portal\/orders\/([^/]+)$/);
  if (req.method === 'GET' && portalOrder) {
    try { return json(res,200,supply.portalOrderDetails(portalToken,decodeURIComponent(portalOrder[1]))); }
    catch(e) { return fail(res,e); }
  }
  const portalWo = url.pathname.match(/^\/api\/v1\/portal\/work-orders\/([^/]+)$/);
  if (portalWo && req.method === 'GET')
    return json(res, 200, store.portalWorkOrder(portalToken, portalWo[1]));
  const portalAppt = url.pathname.match(/^\/api\/v1\/portal\/appointments\/([^/]+)$/);
  if (portalAppt && req.method === 'PATCH') {
    return body(req).then(b => json(res, 200, store.portalReschedule(portalToken, portalAppt[1], b.startAt, b.endAt))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && !url.pathname.startsWith('/api/')) {
    const safe = path.normalize(url.pathname || '/').replace(/^([.][.][/\\])+/, '');
    let file = path.join(webRoot, safe === '/' ? 'index.html' : safe);
    if (!file.startsWith(webRoot))
      return json(res, 400, { error: { code: 'BAD_PATH' } });
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory())
      file = path.join(webRoot, 'index.html');
    return sendFile(res, file, false);
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/billing/stripe/webhook') {
    // Signed Stripe events are the only authority for external invoice settlement.
    if (!stripePaymentProviderConfigured())
      return json(res, 409, { error: { code: 'PAYMENT_PROVIDER_DISABLED' } });
    return rawBody(req).then(raw => {
      verifySignature(raw.toString('utf8'), req.headers['stripe-signature'], config.stripeWebhookSecret, config.stripeWebhookToleranceSeconds);
      let event;
      try {
        event = JSON.parse(raw.toString('utf8'));
      } catch {
        throw new Error('INVALID_JSON');
      }
      if (!event?.id || !event?.type || !event?.data?.object)
        throw new Error('INVALID_JSON');
      if (!Number.isSafeInteger(Number(event.created)) || Number(event.created) <= 0)
        throw new Error('STRIPE_EVENT_INVALID_TIMESTAMP');
      if(event.type==='payment_intent.succeeded'){
        const intent=event.data.object;
        const organizationId=String(intent.metadata?.opscore_organization_id||'').trim();
        const invoiceId=String(intent.metadata?.opscore_invoice_id||'').trim();
        const received=Number(intent.amount_received||0), charged=Number(intent.amount);
        if(!organizationId||!invoiceId||!intent.id||intent.status!=='succeeded'
            ||!Number.isSafeInteger(received)||received<=0||!Number.isSafeInteger(charged)||charged<=0
            ||received!==charged)throw new Error('STRIPE_PAYMENT_INTENT_INVALID');
        if(store.db&&typeof store.db.setSession==='function')store.db.setSession({tenantId:organizationId,accessMode:'system'});
        const ctx={organizationId,userId:null,role:'admin',source:'stripe_webhook'};
        const invoice=store.getInvoice(ctx,invoiceId);
        if(String(invoice.currency).toLowerCase()!==String(intent.currency||'').toLowerCase())throw new Error('STRIPE_PAYMENT_CURRENCY_MISMATCH');
        const paymentAmount=stripeMajorUnits(invoice.currency,received);
        // Stripe retries webhook deliveries. Return success for the exact event
        // already committed instead of rejecting it because the invoice balance
        // has since reached zero.
        const priorPayment=store.db.prepare('SELECT amount,provider_reference FROM invoice_payments WHERE organization_id=? AND invoice_id=? AND idempotency_key=?').get(organizationId,invoiceId,event.id);
        if(priorPayment){
          if(Math.abs(Number(priorPayment.amount)-paymentAmount)>0.000001
              ||String(priorPayment.provider_reference||'')!==String(intent.id))
            throw new Error('STRIPE_PAYMENT_EVENT_IDEMPOTENCY_CONFLICT');
          return {settled:true,duplicate:true,providerReference:intent.id,invoiceId,status:invoice.status,amountPaid:Number(invoice.amount_paid)};
        }
        const remaining=Number(invoice.total)-Number(invoice.amount_paid);
        if(remaining<=0||stripeMinorUnits(invoice.currency,remaining)!==charged)throw new Error('STRIPE_PAYMENT_AMOUNT_MISMATCH');
        const settled=store.recordInvoicePayment(ctx,invoiceId,paymentAmount,{source:'stripe',providerReference:intent.id,idempotencyKey:event.id});
        return {settled:true,providerReference:intent.id,invoiceId,status:settled.status,amountPaid:Number(settled.amount_paid)};
      }
      if(event.type==='payment_intent.payment_failed')return {settled:false,eventId:event.id,eventType:event.type};
      if ([
          'customer.subscription.created',
          'customer.subscription.updated',
          'customer.subscription.deleted'
        ].includes(event.type))
        return store.applyStripeSubscription(event.id, event.type, event.data.object, Number(event.created) || 0);
      if ([
          'invoice.paid',
          'invoice.payment_failed'
        ].includes(event.type))
        return store.applyStripeInvoice(event.id, event.type, event.data.object, Number(event.created) || 0);
      return {
        ignored: true,
        eventId: event.id,
        eventType: event.type
      };
    }).then(x => json(res, 200, {
      received: true,
      ...x
    })).catch(e => fail(res, e));
  }
  const c = requireCtx(req, res);
  if (!c)
    return;
  if (c.apiKeyId) {
    const method = String(req.method || '').toUpperCase();
    requireScope(c, ['GET', 'HEAD', 'OPTIONS'].includes(method) ? 'read' : 'write');
  }
  const governancePath = url.pathname === '/api/v1/organization/governance' || url.pathname === '/api/v1/organization/status';
  if (c.organizationStatus && c.organizationStatus !== 'active' && !governancePath && url.pathname !== '/api/v1/me' && url.pathname !== '/api/v1/auth/logout') {
    return json(res, 423, { error: { code: c.organizationStatus === 'closed' ? 'ORGANIZATION_CLOSED' : 'ORGANIZATION_NOT_ACTIVE', status: c.organizationStatus } });
  }
  // Cross-resource write guard: viewer cannot mutate; read_only org blocks mutations.
  const method = String(req.method || 'GET').toUpperCase();
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  if (isMutation && !governancePath && url.pathname !== '/api/v1/auth/logout') {
    if (c.organizationStatus === 'read_only') {
      return json(res, 423, { error: { code: 'ORGANIZATION_READ_ONLY', status: 'read_only' } });
    }
    if (!rbacCan(c.role, 'write')) {
      return json(res, 403, { error: { code: 'ROLE_WRITE_FORBIDDEN', role: c.role } });
    }
  }


  if (url.pathname === '/api/v1/_internal/tenant-context-proof' && req.method === 'GET') {
    if (process.env.VERCEL_ENV !== 'preview'
        || String(process.env.OPSC_TENANT_CONTEXT_PROOF_ENABLED || '').toLowerCase() !== 'true') {
      return json(res, 404, { error: { code: 'NOT_FOUND' } });
    }
    if (c.apiKeyId || !c.sessionId || !c.userId || !c.organizationId) {
      return json(res, 401, { error: { code: 'SESSION_AUTHENTICATION_REQUIRED' } });
    }
    if (!store.db || store.db.engine !== 'postgres'
        || typeof store.db.setVerifiedPrincipal !== 'function'
        || typeof store.db.activateVerifiedTenantContext !== 'function') {
      return json(res, 503, { error: { code: 'SIGNED_TENANT_CONTEXT_UNAVAILABLE' } });
    }

    let transactionOpen = false;
    try {
      store.db.setVerifiedPrincipal({
        sessionId: c.sessionId,
        userId: c.userId,
        tenantId: c.organizationId
      });
      store.db.exec('BEGIN READ ONLY');
      transactionOpen = true;

      const binding = store.db.activateVerifiedTenantContext();

      // Red-team tampering: the verifier must ignore these unsigned settings.
      store.db.prepare(
        "SELECT set_config('app.tenant_id', ?, true), set_config('app.user_id', ?, true), set_config('app.access_mode', ?, true)"
      ).run('attacker-selected-tenant', 'attacker-selected-user', 'backoffice');

      const contextCheck = store.db.prepare(
        "SELECT pg_backend_pid() AS backend_pid, pg_current_xact_id()::text AS transaction_id, current_setting('app.signed_context_payload', true) AS payload, current_setting('app.signed_context_signature', true) AS signature, opscore_security.verified_tenant_context() AS verified"
      ).get();
      let claims = null;
      try { claims = JSON.parse(contextCheck.payload || 'null'); } catch (_) { claims = null; }
      const signingKey = String(process.env.OPSC_TENANT_CONTEXT_HMAC_KEY || '');
      let signatureMatchesNode = false;
      try {
        const expectedMac = crypto.createHmac('sha256', Buffer.from(signingKey, 'hex')).update(contextCheck.payload, 'utf8').digest();
        const suppliedMac = Buffer.from(String(contextCheck.signature || ''), 'hex');
        signatureMatchesNode = suppliedMac.length === expectedMac.length && crypto.timingSafeEqual(suppliedMac, expectedMac);
      } catch (_) { signatureMatchesNode = false; }
      const diagnostic = {
        payloadPresent: Boolean(contextCheck.payload),
        signaturePresent: Boolean(contextCheck.signature),
        signatureMatchesNode,
        principalClaimsMatch: Boolean(claims && claims.sub === c.userId && claims.tenant_id === c.organizationId && claims.session_id === c.sessionId),
        backendMatches: Boolean(claims && Number(claims.backend_pid) === Number(contextCheck.backend_pid)),
        transactionMatches: Boolean(claims && String(claims.transaction_id) === String(contextCheck.transaction_id)),
        databaseVerifierAccepted: Boolean(contextCheck.verified)
      };

      const rows = store.db.prepare(
        'SELECT probe_value FROM opscore_security.context_probe_rows WHERE organization_id=? ORDER BY id'
      ).all(c.organizationId);

      store.db.exec('COMMIT');
      transactionOpen = false;

      const passed = rows.length === 1 && rows[0].probe_value === 'proof:' + c.organizationId;
      return json(res, passed ? 200 : 409, {
        schemaVersion: 'opscore.signed-tenant-context-preview-proof.v1',
        ok: passed,
        status: passed ? 'PASS' : 'FAIL',
        signedContextBoundToBackendAndTransaction: true,
        rawGucTamperingIgnored: passed,
        visibleProbeRows: rows.length,
        assertionExpiresAt: binding.expiresAt,
        diagnostic
      }, { 'cache-control': 'no-store' });
    } catch (error) {
      if (transactionOpen) {
        try { store.db.exec('ROLLBACK'); } catch (_) { /* worker cleanup also rolls back an open transaction */ }
      }
      warn('signed_tenant_context_preview_proof_failed', {
        errorCode: safeDatabaseErrorCode(error),
        route: '/api/v1/_internal/tenant-context-proof'
      });
      return json(res, 503, {
        error: { code: 'SIGNED_TENANT_CONTEXT_PROOF_FAILED' },
        ...(process.env.VERCEL_ENV === 'preview'
          && String(process.env.OPSC_TENANT_CONTEXT_PROOF_ENABLED || '').toLowerCase() === 'true'
          ? { diagnosticCode: safeDatabaseErrorCode(error) }
          : {})
      }, { 'cache-control': 'no-store' });
    }
  }

  // AI Contact Center: every query and mutation is explicitly tenant-scoped. Transcript bodies are
  // encrypted at rest by the service; provider calls are opt-in and fail closed when unconfigured.
  if (url.pathname === '/api/v1/contact-center/status' && req.method === 'GET') {
    try { requireScope(c, 'read'); return json(res, 200, contactCenter.status(process.env)); } catch (e) { return fail(res, e); }
  }
  if (url.pathname === '/api/v1/contact-center/languages' && req.method === 'GET') {
    try { requireScope(c, 'read'); return json(res, 200, { ...contactCenter.languageSummary(), languages: contactCenter.languages }); } catch (e) { return fail(res, e); }
  }
  if (url.pathname === '/api/v1/contact-center/conversations' && req.method === 'POST') {
    try { requireScope(c, 'write'); return body(req).then(b => json(res, 201, contactCenter.createConversation(db, c, b, process.env))).catch(e => fail(res, e)); } catch (e) { return fail(res, e); }
  }
  if (url.pathname === '/api/v1/contact-center/handoffs' && req.method === 'GET') {
    try {
      requireScope(c, 'read');
      if (c.role === 'viewer') throw Object.assign(new Error('FORBIDDEN'), { code:'FORBIDDEN' });
      return json(res, 200, { schemaVersion:'opscore.contact-center-handoffs.v1', items:contactCenter.listHandoffs(db, c, { status:url.searchParams.get('status') || 'open', limit:url.searchParams.get('limit') || 50 }) });
    } catch (e) { return fail(res, e); }
  }
  const ccConversation = url.pathname.match(/^\/api\/v1\/contact-center\/conversations\/([A-Za-z0-9_-]+)$/);
  if (ccConversation && req.method === 'GET') {
    try {
      requireScope(c, 'read');
      if (c.role === 'viewer') throw Object.assign(new Error('FORBIDDEN'), { code:'FORBIDDEN' });
      return json(res, 200, contactCenter.getConversation(db, c, ccConversation[1], process.env, true));
    } catch (e) { return fail(res, e); }
  }
  if (url.pathname === '/api/v1/contact-center/crm/customers' && req.method === 'GET') {
    try {
      requireScope(c, 'read');
      const query = url.searchParams.get('query') || '';
      return json(res, 200, { schemaVersion:'opscore.contact-center-crm-search.v1', items:contactCenter.listCrmCustomers(db, c, query) });
    } catch (e) { return fail(res, e); }
  }
  const ccCustomerProfile = url.pathname.match(/^\/api\/v1\/contact-center\/conversations\/([A-Za-z0-9_-]+)\/customer-profile$/);
  if (ccCustomerProfile && req.method === 'GET') {
    try { requireScope(c, 'read'); return json(res, 200, contactCenter.getConversationCustomer(db, c, ccCustomerProfile[1])); } catch (e) { return fail(res, e); }
  }
  const ccCustomerLink = url.pathname.match(/^\/api\/v1\/contact-center\/conversations\/([A-Za-z0-9_-]+)\/customer-link$/);
  if (ccCustomerLink && req.method === 'POST') {
    try { requireScope(c, 'write'); return body(req).then(b => idemJson(res, store.idempotentWrite(c, 'contact_center_customer_link', idempotencyKey(req), { conversationId:ccCustomerLink[1], customerId:b.customerId }, () => contactCenter.linkConversationCustomer(db, c, ccCustomerLink[1], b.customerId)), 200)).catch(e => fail(res, e)); } catch (e) { return fail(res, e); }
  }
  const ccReassign = url.pathname.match(/^\/api\/v1\/contact-center\/handoffs\/([A-Za-z0-9_-]+)\/reassign$/);
  if (ccReassign && req.method === 'POST') {
    try { requireScope(c, 'write'); return body(req).then(b => idemJson(res, store.idempotentWrite(c, 'contact_center_handoff_reassign', idempotencyKey(req), { handoffId:ccReassign[1], assignedTo:b.assignedTo, reason:b.reason }, () => contactCenter.reassignHandoff(db, c, ccReassign[1], b)), 200)).catch(e => fail(res, e)); } catch (e) { return fail(res, e); }
  }
  if (url.pathname === '/api/v1/contact-center/supervisor/agents' && req.method === 'GET') {
    try { requireScope(c, 'read'); return json(res, 200, { schemaVersion:'opscore.contact-center-supervisor-agents.v1', items:contactCenter.listEligibleAgents(db, c) }); } catch (e) { return fail(res, e); }
  }
  if (url.pathname === '/api/v1/contact-center/supervisor/activity' && req.method === 'GET') {
    try {
      requireScope(c, 'read');
      if (!['owner','admin','manager'].includes(c.role)) throw Object.assign(new Error('FORBIDDEN'), { code:'FORBIDDEN' });
      const activity = store.auditLog(c, { actorUserId:url.searchParams.get('actorUserId') || null, actionPrefix:'contact_center_' });
      const entries = (activity.entries || []).slice(0,100);
      return json(res, 200, { schemaVersion:'opscore.contact-center-supervisor-activity.v1', entries, chain:activity.chain });
    } catch (e) { return fail(res, e); }
  }
  const ccErase = url.pathname.match(/^\/api\/v1\/contact-center\/conversations\/([A-Za-z0-9_-]+)\/erase$/);
  if (ccErase && req.method === 'POST') {
    try {
      requireScope(c, 'admin');
      if (!['owner','admin'].includes(c.role)) throw Object.assign(new Error('FORBIDDEN'), { code:'FORBIDDEN' });
      return body(req).then(b => json(res, 200, contactCenter.eraseConversation(db, c, ccErase[1], b.reason || 'customer_request'))).catch(e => fail(res, e));
    } catch (e) { return fail(res, e); }
  }
  const ccMessage = url.pathname.match(/^\/api\/v1\/contact-center\/conversations\/([A-Za-z0-9_-]+)\/messages$/);
  if (ccMessage && req.method === 'POST') {
    try { requireScope(c, 'write'); return body(req).then(async b => json(res, 200, await contactCenter.processTextMessage(db, c, ccMessage[1], b, process.env))).catch(e => fail(res, e)); } catch (e) { return fail(res, e); }
  }
  const ccTranscript = url.pathname.match(/^\/api\/v1\/contact-center\/conversations\/([A-Za-z0-9_-]+)\/transcript$/);
  if (ccTranscript && req.method === 'POST') {
    try { requireScope(c, 'write'); return body(req).then(b => json(res, 201, contactCenter.recordVoiceTranscript(db, c, ccTranscript[1], b, process.env))).catch(e => fail(res, e)); } catch (e) { return fail(res, e); }
  }
  const ccHumanReply = url.pathname.match(/^\/api\/v1\/contact-center\/conversations\/([A-Za-z0-9_-]+)\/human-reply$/);
  if (ccHumanReply && req.method === 'POST') {
    try { requireScope(c, 'write'); return body(req).then(b => json(res, 201, contactCenter.postHumanReply(db, c, ccHumanReply[1], b, process.env))).catch(e => fail(res, e)); } catch (e) { return fail(res, e); }
  }
  const ccHumanRequest = url.pathname.match(/^\/api\/v1\/contact-center\/conversations\/([A-Za-z0-9_-]+)\/handoff$/);
  if (ccHumanRequest && req.method === 'POST') {
    try {
      requireScope(c, 'write');
      return body(req).then(b => json(res, 201, contactCenter.createHandoff(db, c, ccHumanRequest[1], 'customer_requested_human', b.detail || 'Customer requested a human representative.', 'customer', b.priority || 'high'))).catch(e => fail(res, e));
    } catch (e) { return fail(res, e); }
  }
  const ccRealtime = url.pathname.match(/^\/api\/v1\/contact-center\/conversations\/([A-Za-z0-9_-]+)\/realtime-session$/);
  if (ccRealtime && req.method === 'POST') {
    try { requireScope(c, 'write'); return contactCenter.createRealtimeClientSecret(db, c, ccRealtime[1], process.env).then(out => json(res, 200, out, {'cache-control':'no-store','pragma':'no-cache'})).catch(e => fail(res, e)); } catch (e) { return fail(res, e); }
  }
  const ccClaim = url.pathname.match(/^\/api\/v1\/contact-center\/handoffs\/([A-Za-z0-9_-]+)\/claim$/);
  if (ccClaim && req.method === 'POST') {
    try { requireScope(c, 'write'); return idemJson(res, store.idempotentWrite(c, 'contact_center_handoff_claim', idempotencyKey(req), { handoffId:ccClaim[1] }, () => contactCenter.claimHandoff(db, c, ccClaim[1])), 200); } catch (e) { return fail(res, e); }
  }
  const ccResolve = url.pathname.match(/^\/api\/v1\/contact-center\/handoffs\/([A-Za-z0-9_-]+)\/resolve$/);
  if (ccResolve && req.method === 'POST') {
    try { requireScope(c, 'write'); return body(req).then(b => idemJson(res, store.idempotentWrite(c, 'contact_center_handoff_resolve', idempotencyKey(req), { handoffId:ccResolve[1], note:b.note || '' }, () => contactCenter.resolveHandoff(db, c, ccResolve[1], b.note || '')), 200)).catch(e => fail(res, e)); } catch (e) { return fail(res, e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/organization/governance')
    return json(res, 200, store.organizationGovernance(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/organization/status') {
    try { requireScope(c, 'admin'); } catch (e) { return fail(res, e); }
    return body(req).then(b => json(res, 200, store.changeOrganizationStatus(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/me') {
    let branding = null;
    try { branding = loadTenantBranding(c.organizationId); }
    catch (error) { warn('tenant.branding_unavailable', { errorCode: error.message }); }
    return json(res, 200, {
      user: { id: c.userId, email: c.email },
      organization: { id: c.organizationId, name: c.organizationName },
      role: c.role,
      branding
    });
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/security-center')
    return json(res, 200, store.securityCenter(c));
  if (req.method === 'GET' && url.pathname === '/api/v1/operational-intelligence')
    return json(res, 200, store.operationalIntelligence(c));
  if (req.method === 'GET' && url.pathname === '/api/v1/security/authorization-decisions') {
    try { return json(res, 200, store.authorizationDecisions(c, url.searchParams.get('limit'))); } catch (e) { return fail(res, e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/security/integrity-graph') {
    try { return json(res, 200, store.crossModuleIntegrity(c)); } catch (e) { return fail(res, e); }
  }
  const opEnv = url.pathname.match(/^\/api\/v1\/operation-envelopes\/([^/]+)$/);
  if (req.method === 'GET' && opEnv) {
    try { return json(res, 200, store.operationEnvelope(c, decodeURIComponent(opEnv[1])), { 'x-correlation-id': correlationId }); } catch (e) { return fail(res, e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/configs')
    return json(res, 200, store.listConfigVersions(c, url.searchParams.get('key')));
  if (req.method === 'POST' && url.pathname === '/api/v1/configs') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createConfigVersion(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/configuration-changes')
    return json(res, 200, store.listConfigChanges(c, url.searchParams.get('key'), url.searchParams.get('limit')));
  if (req.method === 'POST' && url.pathname === '/api/v1/configs/activate') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.activateConfigVersion(c, b.id))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/compliance/export') { const c=requireCtx(req,res);if(!c)return;try{requireScope(c,'admin');return json(res,200,store.complianceExport(c));}catch(e){return fail(res,e);} }
  if (req.method === 'GET' && url.pathname === '/api/v1/observability/performance')
    return json(res, 200, store.performanceSnapshot(c));
  if (req.method === 'GET' && url.pathname === '/api/v1/operations/daily-brief')
    return json(res, 200, store.dailyOperationsBrief(c, url.searchParams.get('date')));
  if (req.method === 'GET' && url.pathname === '/api/v1/operations/cockpit')
    return json(res, 200, operationsCockpitPayload(store, c, url));
  if (req.method === 'GET' && url.pathname === '/api/v1/value-intelligence')
    return json(res, 200, store.valueIntelligence(c));
  // Financial portfolio is an opt-in extension of the existing cockpit route.
  // This preserves the source-derived API inventory and its signed-route hash.
  // No new endpoint or signed-context certification claim is introduced.
  // The report remains tenant-scoped by the existing authenticated request.
  // Filters are parsed in operationsCockpitPayload below.
  // Missing financial inputs remain explicitly incomplete in the report.
  if (req.method === 'GET' && url.pathname === '/api/v1/control-tower')
    return json(res, 200, store.controlTower(c));
  if (req.method === 'GET' && url.pathname === '/api/v1/decision-engine')
    return json(res, 200, store.decisionEngine(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/control-tower/actions') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.executeControlAction(c, b), { 'x-correlation-id': correlationId })).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/financial-settings')
    return json(res, 200, store.getFinancialSettings(c));
  if (req.method === 'GET' && url.pathname === '/api/v1/estimates')
    return json(res, 200, store.listEstimates(c, url.searchParams.get('status')));
  if (req.method === 'POST' && url.pathname === '/api/v1/estimates') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createEstimate(c, b))).catch(e => fail(res, e));
  }
  const eg = url.pathname.match(/^\/api\/v1\/estimates\/([^/]+)$/);
  if (eg && req.method === 'GET')
    return json(res, 200, store.getEstimate(c, eg[1]));
  const es = url.pathname.match(/^\/api\/v1\/estimates\/([^/]+)\/status$/);
  if (es && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.updateEstimateStatus(c, es[1], b.status))).catch(e => fail(res, e));
  }
  const ew = url.pathname.match(/^\/api\/v1\/estimates\/([^/]+)\/convert-to-work-order$/);
  if (ew && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.convertEstimateToWorkOrder(c, ew[1], b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/invoices')
    return json(res, 200, store.listInvoices(c, url.searchParams.get('status')));
  if (req.method === 'POST' && url.pathname === '/api/v1/invoices') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createInvoice(c, b))).catch(e => fail(res, e));
  }
  const ig = url.pathname.match(/^\/api\/v1\/invoices\/([^/]+)$/);
  if (ig && req.method === 'GET')
    return json(res, 200, store.getInvoice(c, ig[1]));
  const is = url.pathname.match(/^\/api\/v1\/invoices\/([^/]+)\/status$/);
  if (is && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.updateInvoiceStatus(c, is[1], b.status))).catch(e => fail(res, e));
  }
  const ip = url.pathname.match(/^\/api\/v1\/invoices\/([^/]+)\/payments$/);
  if (ip && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => idemJson(res, store.idempotentWrite(c, 'invoice_payment', idempotencyKey(req), { invoiceId: ip[1], amount: b.amount }, () => store.recordInvoicePayment(c, ip[1], b.amount, { source: 'local_manual', idempotencyKey: idempotencyKey(req) })), 201)).catch(e => fail(res, e));
  }
  // REQ-02 PDF downloads (binary)
  const epdf = url.pathname.match(/^\/api\/v1\/estimates\/([^/]+)\/pdf$/);
  if (epdf && req.method === 'GET') {
    try {
      requireScope(c, 'read');
      const out = store.renderEstimatePdf(c, epdf[1]);
      res.writeHead(200, {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${out.fileName}"`,
        'x-opscore-pdf-sha256': out.sha256,
        'cache-control': 'no-store'
      });
      return res.end(out.buffer);
    } catch (e) { return fail(res, e); }
  }
  const ipdf = url.pathname.match(/^\/api\/v1\/invoices\/([^/]+)\/pdf$/);
  if (ipdf && req.method === 'GET') {
    try {
      requireScope(c, 'read');
      const out = store.renderInvoicePdf(c, ipdf[1]);
      res.writeHead(200, {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${out.fileName}"`,
        'x-opscore-pdf-sha256': out.sha256,
        'cache-control': 'no-store'
      });
      return res.end(out.buffer);
    } catch (e) { return fail(res, e); }
  }
  const cpdf = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/completion\.pdf$/);
  if (cpdf && req.method === 'GET') {
    try {
      requireScope(c, 'read');
      const out = store.renderCompletionPdf(c, cpdf[1]);
      res.writeHead(200, {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${out.fileName}"`,
        'x-opscore-pdf-sha256': out.sha256,
        'cache-control': 'no-store'
      });
      return res.end(out.buffer);
    } catch (e) { return fail(res, e); }
  }

  if (req.method === 'PUT' && url.pathname === '/api/v1/financial-settings') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.setFinancialSettings(c, b))).catch(e => fail(res, e));
  }
  const wfin = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/financials$/);
  if (wfin && req.method === 'PUT') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.setWorkOrderFinancials(c, wfin[1], b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/contracts')
    return json(res, 200, store.listContracts(c, url.searchParams.get('customerId')));
  if (req.method === 'POST' && url.pathname === '/api/v1/contracts') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createContract(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/warranties')
    return json(res, 200, store.listWarranties(c, url.searchParams.get('assetId')));
  if (req.method === 'POST' && url.pathname === '/api/v1/warranties') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createWarranty(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/maintenance-plans')
    return json(res, 200, store.listMaintenancePlans(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/maintenance-plans') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createMaintenancePlan(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/maintenance/evaluate') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    const k = req.headers['idempotency-key'] || req.headers['x-idempotency-key'];
    try {
      return json(res, 200, store.idempotentWrite(c, 'maintenance_evaluate', k, {}, () => store.evaluateMaintenance(c)).payload);
    } catch (e) {
      return fail(res, e);
    }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/safety-checklists')
    return json(res, 200, store.listSafetyChecklists(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/safety-checklists') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createSafetyChecklist(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/safety-acknowledgements') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => {
      const k = req.headers['idempotency-key'] || req.headers['x-idempotency-key'];
      return json(res, 201, store.idempotentWrite(c, 'safety_acknowledgement', k, b, () => store.acknowledgeSafety(c, b)).payload);
    }).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/completion-policies')
    return json(res, 200, store.getCompletionPolicies(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/completion-policies') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createCompletionPolicy(c, b))).catch(e => fail(res, e));
  }
  const cpv = url.pathname.match(/^\/api\/v1\/completion-policies\/([^/]+)\/versions$/);
  if (cpv && req.method === 'GET')
    return json(res, 200, store.listCompletionPolicyVersions(c, cpv[1]));
  const cpp = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/completion-assurance\/preview$/);
  if (cpp && req.method === 'POST') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.previewCompletionPolicy(c, cpp[1], b))).catch(e => fail(res, e));
  }
  
  const wo_why_blocked = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/why-blocked$/);
  if (req.method === 'GET' && wo_why_blocked) {
    try { return sendWorkOrderRead(req, res, c, () => store.whyBlocked(c, decodeURIComponent(wo_why_blocked[1])), { 'x-correlation-id': correlationId }); } catch (e) { return fail(res, e); }
  }

  
  const wo_changelog = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/changelog$/);
  if (req.method === 'GET' && wo_changelog) {
    try { return sendWorkOrderRead(req, res, c, () => store.workOrderReadableChangelog(c, decodeURIComponent(wo_changelog[1])), { 'x-correlation-id': correlationId }); } catch (e) { return fail(res, e); }
  }

  
  const wo_verified_job_record = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/verified-job-record$/);
  if (req.method === 'GET' && wo_verified_job_record) {
    try { return sendWorkOrderRead(req, res, c, () => store.verifiedJobRecord(c, decodeURIComponent(wo_verified_job_record[1])), { 'x-correlation-id': correlationId }); } catch (e) { return fail(res, e); }
  }

  
  const apptReschedule = url.pathname.match(/^\/api\/v1\/appointments\/([^/]+)\/reschedule$/);
  if (req.method === 'POST' && apptReschedule) {
    try {
      return body(req).then((b) => runSignedRouteWrite(
        req, res, c,
        () => store.idempotentWrite(c, 'appointment_reschedule', idempotencyKey(req), b, () => store.rescheduleAppointment(c, decodeURIComponent(apptReschedule[1]), b)),
        (record, headers) => json(res, 200, record.payload, {
          ...headers,
          'x-correlation-id': correlationId,
          'x-idempotency-replayed': record.__idempotent ? 'true' : 'false'
        })
      )).catch((e) => fail(res, e));
    } catch (e) { return fail(res, e); }
  }
  const woPack = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/work-pack$/);
  if (req.method === 'GET' && woPack) {
    try { return sendWorkOrderRead(req, res, c, () => store.technicianWorkPack(c, decodeURIComponent(woPack[1])), { 'x-correlation-id': correlationId }); } catch (e) { return fail(res, e); }
  }

  const ca = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/completion-assurance$/);
  if (ca && req.method === 'GET')
    return sendWorkOrderRead(req, res, c, () => store.completionAssurance(c, ca[1]));
  if (req.method === 'GET' && url.pathname === '/api/v1/workflows')
    return json(res, 200, store.listWorkflows(c));
  const wfv = url.pathname.match(/^\/api\/v1\/workflows\/([^/]+)\/versions$/);
  if (wfv && req.method === 'GET')
    return json(res, 200, store.listWorkflowVersions(c, wfv[1]));
  const wfp = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/workflow-transition-preview$/);
  if (wfp && req.method === 'POST') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.previewWorkflowTransition(c, wfp[1], b.toStatus))).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/workflows') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createWorkflow(c, b))).catch(e => fail(res, e));
  }
  const wtrans = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/transition$/);
  if (wtrans && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => {
      const write = () => store.idempotentWrite(c, 'work_order_transition', idempotencyKey(req), {
        workOrderId: wtrans[1],
        toStatus: b.toStatus,
        reason: b.reason
      }, () => store.transitionWorkOrder(c, wtrans[1], b.toStatus, b.reason));
      if (!signedWorkOrdersWriteEnabled(req, process.env, signedContextProductionReadiness)) return idemJson(res, write(), 200);
      return runSignedWorkOrderWrite(req, res, c, write, (record, headers) => idemJson(res, record, 200, headers));
    }).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/escalations') {
    try { requireScope(c,'read'); return sendWorkOrderRead(req,res,c,()=>store.listEscalations(c)); }
    catch(e) { return fail(res,e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/escalations/evaluate') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    const k = idempotencyKey(req);
    if(!k)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'}));
    return runSignedRouteWrite(req,res,c,
      () => store.idempotentWrite(c,'escalations_evaluate',k,{},()=>store.evaluateEscalations(c)),
      (record,headers)=>json(res,200,record.payload,headers)
    ).catch(e=>fail(res,e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/escalation-rules') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createEscalationRule(c, b))).catch(e => fail(res, e));
  }
  const esc = url.pathname.match(/^\/api\/v1\/escalations\/([^/]+)\/(acknowledge|resolve)$/);
  if (esc && req.method === 'POST') {
    try { requireScope(c,'write'); } catch(e) { return fail(res,e); }
    const key=idempotencyKey(req);
    if(!key)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'}));
    const escalationId=decodeURIComponent(esc[1]),action=esc[2];
    return runSignedRouteWrite(req,res,c,
      () => store.idempotentWrite(c,'escalation_'+action,key,{escalationId},()=>action==='acknowledge'?store.acknowledgeEscalation(c,escalationId):store.resolveEscalation(c,escalationId)),
      (record,headers)=>json(res,200,record.payload,headers)
    ).catch(e=>fail(res,e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/procedures')
    return json(res, 200, store.listProcedures(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/procedures') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createProcedure(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/procedure-runs') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.startProcedure(c, b))).catch(e => fail(res, e));
  }
  const pr = url.pathname.match(/^\/api\/v1\/procedure-runs\/([^/]+)\/steps$/);
  if (pr && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.completeProcedureStep(c, pr[1], b))).catch(e => fail(res, e));
  }
  const hist = url.pathname.match(/^\/api\/v1\/service-history\/(customer|site|asset|work_order)\/([^/]+)$/);
  if (hist && req.method === 'GET')
    return json(res, 200, store.serviceHistory(c, hist[1], hist[2]));
  if (req.method === 'GET' && url.pathname === '/api/v1/sessions')
    return json(res, 200, store.listSessions(c));
  const sr = url.pathname.match(/^\/api\/v1\/sessions\/([^/]+)$/);
  if (sr && req.method === 'DELETE') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return json(res, 200, store.revokeSession(c, sr[1]));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/api-keys')
    return json(res, 200, store.listApiKeys(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/api-keys') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createApiKey(c, b))).catch(e => fail(res, e));
  }
  const kr = url.pathname.match(/^\/api\/v1\/api-keys\/([^/]+)$/);
  if (kr && req.method === 'DELETE') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return json(res, 200, store.revokeApiKey(c, kr[1]));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/billing/stripe') {
    if (!c)
      return requireCtx(req, res);
    return json(res, 200, store.stripeBilling(c));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/billing/stripe/link') {
    if (!c)
      return requireCtx(req, res);
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    if (!stripePaymentProviderConfigured())
      return json(res, 409, { error: { code: 'PAYMENT_PROVIDER_DISABLED' } });
    return body(req).then(b => json(res, 200, store.linkStripeCustomer(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/entitlements')
    return json(res, 200, store.getEntitlements(c));
  if (req.method === 'PUT' && url.pathname === '/api/v1/entitlements') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.setEntitlements(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/usage')
    return json(res, 200, store.usage(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/usage') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.incrementUsage(c, b.metric, b.quantity))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/custom-fields')
    return json(res, 200, store.listCustomFields(c, url.searchParams.get('entityType') || 'work_order'));
  if (req.method === 'POST' && url.pathname === '/api/v1/custom-fields') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createCustomField(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/saved-views')
    return json(res, 200, store.listSavedViews(c, url.searchParams.get('entityType') || 'work_orders'));
  if (req.method === 'POST' && url.pathname === '/api/v1/saved-views') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createSavedView(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/admin/password-reset') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createPasswordReset(c, b.userId))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/technicians')
    return sendWorkOrderRead(req, res, c, () => store.listTechnicians(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/technicians') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c, () => store.upsertTechnician(c, b),
      (result, headers) => json(res, 201, result, headers)
    )).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/technicians/skills') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c, () => store.addTechnicianSkill(c, b),
      (result, headers) => json(res, 201, result, headers)
    )).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/technicians/skills')
    return sendWorkOrderRead(req, res, c, () => store.listSkills(c));
  if (req.method === 'GET' && url.pathname === '/api/v1/sla-policies')
    return json(res, 200, store.listSlaPolicies(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/sla-policies') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createSlaPolicy(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/sla-risks')
    return json(res, 200, store.listSlaRisks(c));
  if (req.method === 'GET' && url.pathname === '/api/v1/business-calendars')
    return json(res, 200, store.listBusinessCalendars(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/business-calendars') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createBusinessCalendar(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/business-calendars/exceptions') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.addBusinessCalendarException(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/business-due-at') {
    try {
      requireScope(c, 'read');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.businessDueAt(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/field/today')
    return json(res, 200, store.fieldToday(c, url.searchParams.get('date')));
  if (req.method === 'GET' && url.pathname === '/api/v1/dispatch-board') {
    return json(res, 200, store.dispatchBoard(c, url.searchParams.get('date')));
  }
    if (req.method === 'POST' && url.pathname === '/api/v1/demo/closeout-path') {
      if (process.env.OPSCORE_ENABLE_DEMO_RUNTIME !== 'true') return fail(res, Object.assign(new Error('DEMO_RUNTIME_DISABLED'), {status:404}));
    try { requireScope(c, 'admin'); } catch (e) { return fail(res, e); }
    try { return json(res, 201, store.runDemoCloseoutPath(c)); } catch (e) { return fail(res, e); }
  }


  if (req.method === 'GET' && url.pathname === '/api/v1/dispatcher-map') {
    try { const reader=()=>store.dispatcherMap(c); return config.nodeEnv==='production'?runSignedWorkOrdersRead(req,res,c,reader):sendWorkOrderRead(req,res,c,reader); } catch (e) { return fail(res, e); }
  }
    
  if (req.method === 'GET' && url.pathname === '/api/v1/daily-planning-board') {
    try { return json(res, 200, store.dailyPlanningBoard(c, url.searchParams.get('date')), { 'x-correlation-id': correlationId }); } catch (e) { return fail(res, e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/dispatcher-map/v2') {
    if (url.searchParams.has('tile')) {
      try { requireScope(c, 'read'); } catch (e) { return fail(res, e); }
      return proxy3DTilesRequest(req, res, process.env.OPSCORE_3D_TILES_ORIGIN || '', url.searchParams.get('tile'));
    }
    try { const reader=()=>store.dispatcherMapWithSiteDistance(c); return config.nodeEnv==='production'?runSignedWorkOrdersRead(req,res,c,reader,{ 'x-correlation-id': correlationId }):sendWorkOrderRead(req,res,c,reader,{ 'x-correlation-id': correlationId }); } catch (e) { return fail(res, e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/pm-templates') {
    try { return json(res, 200, store.listPreventiveMaintenanceTemplates(c), { 'x-correlation-id': correlationId }); } catch (e) { return fail(res, e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/intelligence/status') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'read'); return json(res,200,intelligenceStatus()); }
  const ipred = url.pathname.match(/^\/api\/v1\/intelligence\/work-orders\/([^/]+)\/predict$/);
  if (ipred && req.method === 'POST') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'read'); return predictWorkOrder(store,c,ipred[1]).then(out=>json(res,200,out)).catch(e=>fail(res,e)); }
    if (req.method === 'GET' && url.pathname === '/api/v1/ai/status') {
    const c = requireCtx(req,res); if (!c) return; requireScope(c,'read'); return json(res,200,aiStatus());
  }
  const aiw = url.pathname.match(/^\/api\/v1\/ai\/work-orders\/([^/]+)\/summary$/);
  if (aiw && req.method === 'POST') {
    const c=requireCtx(req,res); if(!c)return; requireScope(c,'read');
    try { store.consumeRateLimit(c, 'ai:summary', Number(process.env.AI_SUMMARY_PER_MINUTE || 5)); } catch (e) { return fail(res,e); }
    return openaiSummary(store.aiWorkOrderContext(c,aiw[1])).then(out=>{ const auditResult=auditSafeAi(store,c,aiw[1],out); return json(res,200,{...out,audit:auditResult},{ 'x-ai-context-sha256': out.grounding?.contextHashSha256 || '' }); }).catch(e=>fail(res,e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/sync/conflicts') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'read'); return json(res,200,store.listSyncConflicts(c,url.searchParams.get('status'))); }
  const sc = url.pathname.match(/^\/api\/v1\/sync\/conflicts\/([^/]+)\/resolve$/);
  if (sc && req.method === 'POST') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'write'); return body(req).then(b=>json(res,200,store.resolveSyncConflict(c,sc[1],b))).catch(e=>fail(res,e)); }
  if (req.method === 'GET' && url.pathname === '/api/v1/time-entries') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'read'); return json(res,200,store.technicianTimeEntries(c,{workOrderId:url.searchParams.get('workOrderId')||null,technicianId:url.searchParams.get('technicianId')||null,status:url.searchParams.get('status')||null})); }
  if (req.method === 'POST' && url.pathname === '/api/v1/time-entries/start') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'write'); return body(req).then(b=>{const r=store.startTimeEntry(c,b);return json(res,201,r)}).catch(e=>fail(res,e)); }
  const stopTime = url.pathname.match(/^\/api\/v1\/time-entries\/([^/]+)\/stop$/);
  if (stopTime && req.method === 'POST') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'write'); return body(req).then(b=>json(res,200,store.stopTimeEntry(c,stopTime[1],b))).catch(e=>fail(res,e)); }
  const wtime = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/time-summary$/);
  if (wtime && req.method === 'GET') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'read'); return sendWorkOrderRead(req,res,c,()=>store.workOrderTimeSummary(c,wtime[1])); }

  if (req.method === 'GET' && url.pathname === '/api/v1/search') {
    try { return json(res, 200, store.unifiedSearch(c, url.searchParams.get('q') || ''), { 'x-correlation-id': correlationId }); } catch (e) { return fail(res, e); }
  }
if (req.method === 'GET' && url.pathname === '/api/v1/operations-health') {
    try { return json(res, 200, store.operationsHealthCenter(c), { 'x-correlation-id': correlationId }); } catch (e) { return fail(res, e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/control-plane') {
    try { return json(res, 200, store.controlPlaneSnapshot(c), { 'x-correlation-id': correlationId }); } catch (e) { return fail(res, e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/control-plane/feature-flags') {
    try { requireScope(c, 'read'); return json(res, 200, { schemaVersion: 'opscore.feature-flags.v1', flags: store.listFeatureFlags(c) }); } catch (e) { return fail(res, e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/control-plane/feature-flags') {
    try { requireScope(c, 'admin'); } catch (e) { return fail(res, e); }
    return body(req).then(b => json(res, 200, store.setFeatureFlag(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/control-plane/safe-mode') {
    try { requireScope(c, 'read'); return json(res, 200, store.getSafeMode(c)); } catch (e) { return fail(res, e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/control-plane/safe-mode') {
    try { requireScope(c, 'admin'); } catch (e) { return fail(res, e); }
    return body(req).then(b => idemJson(res, store.idempotentWrite(c, 'control_plane_safe_mode', idempotencyKey(req), b, () => store.setSafeMode(c, b)), 200)).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/control-plane/recovery-bundle') {
    try { requireScope(c, 'admin'); const bundle = store.createRecoveryBundle(c, Number(url.searchParams.get('maxRows') || 5000)); return json(res, 200, bundle, { 'content-disposition': 'attachment; filename=opscore-recovery-bundle.json' }); } catch (e) { return fail(res, e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/control-plane/recovery-bundle/verify') {
    try { requireScope(c, 'admin'); } catch (e) { return fail(res, e); }
    return body(req).then(b => json(res, 200, store.verifyRecoveryBundle(c, b.bundle || b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/outbox/event-catalog') {
    try { return json(res, 200, store.outboxEventCatalog(c)); } catch (e) { return fail(res, e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/commands/execute') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'read'); return body(req).then(b=>json(res,200,store.executeSlashCommand(c,b.command))).catch(e=>fail(res,e)); }
  if (req.method === 'GET' && url.pathname === '/api/v1/commands') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'read'); return json(res,200,{schemaVersion:'opscore.slash-command-catalog.v1',commands:Object.keys(SLASH_COMMANDS)}); }
  if (req.method === 'POST' && url.pathname === '/api/v1/agent-memory') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'write'); return body(req).then(b=>json(res,201,store.storeAgentMemory(c,b))).catch(e=>fail(res,e)); }
  if (req.method === 'GET' && url.pathname === '/api/v1/agent-memory') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'read'); return json(res,200,store.listAgentMemories(c,{subjectType:url.searchParams.get('subjectType'),subjectId:url.searchParams.get('subjectId')})); }
  if (req.method === 'GET' && url.pathname === '/api/v1/custom-domains/resolve') {
    try {
      const hostname=url.searchParams.get('hostname')||req.headers.host||'';
      const hit=store.resolveTenantByHost(hostname.split(':')[0]);
      const authenticated=c;
      const sameTenant=authenticated && hit && authenticated.organizationId===hit.organization_id;
      return json(res,200,{schemaVersion:'opscore.custom-domain-resolution.v2',resolved:Boolean(hit),tenant:sameTenant?hit:null});
    } catch(e){ return fail(res,e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/custom-domains') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'admin'); return json(res,200,{schemaVersion:'opscore.custom-domains.v1',items:store.listTenantDomains(c)}); }
  if (req.method === 'POST' && url.pathname === '/api/v1/custom-domains') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'admin'); return body(req).then(b=>json(res,201,store.registerTenantDomain(c,b))).catch(e=>fail(res,e)); }
  const dv=url.pathname.match(/^\/api\/v1\/custom-domains\/([^/]+)\/verify$/); if(dv&&req.method==='POST'){const c=requireCtx(req,res);if(!c)return;requireScope(c,'admin');return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'custom_domain_verify',idempotencyKey(req),{domainId:dv[1],token:b.token},()=>store.verifyTenantDomain(c,dv[1],b.token)),200)).catch(e=>fail(res,e));}
  const da=url.pathname.match(/^\/api\/v1\/custom-domains\/([^/]+)\/activate$/); if(da&&req.method==='POST'){const c=requireCtx(req,res);if(!c)return;requireScope(c,'admin');try{return idemJson(res,store.idempotentWrite(c,'custom_domain_activate',idempotencyKey(req),{domainId:da[1]},()=>store.activateTenantDomain(c,da[1])),200)}catch(e){return fail(res,e)}}
  if (req.method === 'GET' && url.pathname === '/api/v1/notification-providers') {
    try { return json(res, 200, store.notificationProviderStatus(c)); } catch (e) { return fail(res, e); }
  }
  const ndel = url.pathname.match(/^\/api\/v1\/notifications\/([^/]+)\/deliver$/);
  if (ndel && req.method === 'POST') {
    try { requireScope(c, 'admin'); } catch (e) { return fail(res, e); }
    return body(req).then(async b => {
      try {
        const out = await store.deliverNotificationExternal(c, ndel[1], b);
        return json(res, 200, out);
      } catch (e) { return fail(res, e); }
    }).catch(e => fail(res, e));
  }

  // Platform Intelligence Layer: multidomain operational twin, persisted snapshots and independent integrity checks.
  if (req.method === 'GET' && url.pathname === '/api/v1/platform/twin/integrity') { const c=requireCtx(req,res);if(!c)return;try{requireScope(c,'read');return json(res,200,store.verifyPlatformTwinChain(c));}catch(e){return fail(res,e);} }
  if (req.method === 'GET' && url.pathname === '/api/v1/platform/twin/snapshots') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'read');return json(res,200,store.listPlatformTwinSnapshots(c,{limit:url.searchParams.get('limit')||20,beforeCreatedAt:url.searchParams.get('beforeCreatedAt')||undefined,beforeId:url.searchParams.get('beforeId')||undefined}));}catch(e){return fail(res,e);} }
  if (req.method === 'POST' && url.pathname === '/api/v1/platform/twin/snapshots') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'write');}catch(e){return fail(res,e);} return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'platform_twin_snapshot',idempotencyKey(req),b,()=>{const snapshot=store.platformTwin(c,{persist:true});return{...snapshot,integrity:store.verifyPlatformTwinSnapshot(c,snapshot.snapshotId)};}),201)).catch(e=>fail(res,e)); }
  const twinVerify=url.pathname.match(/^\/api\/v1\/platform\/twin\/snapshots\/([^/]+)\/verify$/); if(twinVerify&&req.method==='GET'){const c=requireCtx(req,res);if(!c)return;try{requireScope(c,'read');return json(res,200,store.verifyPlatformTwinSnapshot(c,decodeURIComponent(twinVerify[1])));}catch(e){return fail(res,e);}}
  if (req.method === 'GET' && url.pathname === '/api/v1/platform/twin') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'read');const twin=store.platformTwin(c,{persist:false});const include=url.searchParams.get('include');const limit=url.searchParams.get('limit');if(include==='world-model'||include==='world-model-operational'){twin.worldModelGraph=store.worldModelGraph(c,{limit,phase:include==='world-model-operational'?3:undefined,includeState:include==='world-model-operational'});}if(include==='world-model-impact'||url.searchParams.get('impactSeed')){const seed=String(url.searchParams.get('impactSeed')||'');const [seedType,seedId]=seed.includes(':')?seed.split(':',2):[url.searchParams.get('seedType'),url.searchParams.get('seedId')];twin.worldModelImpact=store.worldModelImpactAnalysis(c,{seedType,seedId,depth:url.searchParams.get('depth'),limit});}if(include==='world-model-map'){twin.worldModelMapBridge=store.worldModelMapBridge(c,{limit});}if(include==='world-model-events'){twin.worldModelEvents=store.worldModelCorrelateEvents(c,{limit});}if(include==='world-model-predictive'){twin.worldModelPredictive=store.worldModelPredictiveForecast(c,{asOf:url.searchParams.get('asOf'),horizonDays:url.searchParams.get('horizonDays'),limit});}if(include==='world-model-predictive-recommendations'){twin.worldModelPredictiveRecommendations=store.worldModelPredictiveRecommendations(c,{asOf:url.searchParams.get('asOf'),horizonDays:url.searchParams.get('horizonDays'),limit});}if(include==='world-model-predictive-simulation'){twin.worldModelPredictiveSimulation=store.worldModelPredictiveSimulate(c,{asOf:url.searchParams.get('asOf'),horizonDays:url.searchParams.get('horizonDays'),complianceRate:url.searchParams.get('complianceRate'),limit});}if(include==='world-model-predictive-evaluation'){twin.worldModelPredictiveEvaluation=store.worldModelPredictiveEvaluate(c,{asOf:url.searchParams.get('asOf'),horizonDays:url.searchParams.get('horizonDays'),stepDays:url.searchParams.get('stepDays'),threshold:url.searchParams.get('threshold'),limit});}return json(res,200,twin);}catch(e){return fail(res,e);} }
  if (req.method === 'GET' && url.pathname === '/api/v1/platform/recommendations') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'read');return json(res,200,store.platformRecommendations(c));}catch(e){return fail(res,e);} }
  if (req.method === 'POST' && url.pathname === '/api/v1/platform/decisions') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'write');}catch(e){return fail(res,e);} return body(req).then(b=>json(res,201,store.recordPlatformDecision(c,b))).catch(e=>fail(res,e)); }
  const dr=url.pathname.match(/^\/api\/v1\/platform\/decisions\/([^/]+)\/replay$/); if(dr&&req.method==='POST'){const c=requireCtx(req,res);if(!c)return;try{requireScope(c,'write');return idemJson(res,store.idempotentWrite(c,'platform_decision_replay',idempotencyKey(req),{decisionId:dr[1]},()=>store.replayPlatformDecision(c,dr[1])),200);}catch(e){return fail(res,e);}}
  if (req.method === 'POST' && url.pathname === '/api/v1/platform/scenarios') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'write');}catch(e){return fail(res,e);} return body(req).then(b=>json(res,201,store.simulatePlatformScenario(c,b))).catch(e=>fail(res,e)); }
  if (req.method === 'GET' && url.pathname === '/api/v1/platform/capacity') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'read');return json(res,200,store.platformCapacity(c,{date:url.searchParams.get('date')||undefined,dailyHoursPerTechnician:url.searchParams.get('dailyHoursPerTechnician')||undefined}));}catch(e){return fail(res,e);} }
  if (req.method === 'GET' && url.pathname === '/api/v1/platform/skills/certifications') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'read');return json(res,200,store.listSkillCertifications(c,url.searchParams.get('userId')||null));}catch(e){return fail(res,e);} }
  if (req.method === 'POST' && url.pathname === '/api/v1/platform/skills/certifications') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'admin');}catch(e){return fail(res,e);} return body(req).then(b=>json(res,201,store.registerSkillCertification(c,b))).catch(e=>fail(res,e)); }
  if (req.method === 'POST' && url.pathname === '/api/v1/platform/skills/match') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'read');}catch(e){return fail(res,e);} return body(req).then(b=>json(res,200,store.matchPlatformSkills(c,b))).catch(e=>fail(res,e)); }
  // Governed Operational Autopilot: incident replay, decision memory, proposal/approval/execute workflow.
  if (req.method === 'POST' && url.pathname === '/api/v1/autopilot/incidents/replay') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'write');}catch(e){return fail(res,e);} return body(req).then(b=>json(res,201,store.createIncidentReplay(c,b))).catch(e=>fail(res,e)); }
  if (req.method === 'GET' && url.pathname === '/api/v1/autopilot/incidents/replay') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'read');return json(res,200,{schemaVersion:'opscore.incident-replay.catalog.v1',items:store.listIncidentReplays(c,url.searchParams.get('limit')||20)});}catch(e){return fail(res,e);} }
  if (req.method === 'POST' && url.pathname === '/api/v1/autopilot/decision-memory/build') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'write');}catch(e){return fail(res,e);} return body(req).then(b=>json(res,200,store.buildDecisionMemory(c,b))).catch(e=>fail(res,e)); }
  if (req.method === 'GET' && url.pathname === '/api/v1/autopilot/decision-memory') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'read');return json(res,200,{schemaVersion:'opscore.decision-memory.v1',items:store.searchDecisionMemory(c,{query:url.searchParams.get('q')||'',limit:url.searchParams.get('limit')||50})});}catch(e){return fail(res,e);} }
  if (req.method === 'POST' && url.pathname === '/api/v1/autopilot/proposals/generate') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'write');}catch(e){return fail(res,e);} return body(req).then(b=>json(res,201,store.generateAutopilotProposals(c,b))).catch(e=>fail(res,e)); }
  if (req.method === 'GET' && url.pathname === '/api/v1/autopilot/proposals') { const c=requireCtx(req,res); if(!c)return; try{requireScope(c,'read');return json(res,200,{schemaVersion:'opscore.autopilot.v1',items:store.listAutopilotProposals(c,{status:url.searchParams.get('status')||'',limit:url.searchParams.get('limit')||50})});}catch(e){return fail(res,e);} }
  const ap=url.pathname.match(/^\/api\/v1\/autopilot\/proposals\/([^/]+)\/(approve|reject|execute)$/); if(ap&&req.method==='POST'){const c=requireCtx(req,res);if(!c)return;try{requireScope(c,ap[2]==='execute'?'admin':'write');}catch(e){return fail(res,e);}if(ap[2]==='approve')return idemJson(res,store.idempotentWrite(c,'autopilot_proposal_approve',idempotencyKey(req),{proposalId:ap[1]},()=>store.approveAutopilotProposal(c,ap[1])),200);if(ap[2]==='reject')return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'autopilot_proposal_reject',idempotencyKey(req),{proposalId:ap[1],reason:b.reason},()=>store.rejectAutopilotProposal(c,ap[1],b.reason)),200)).catch(e=>fail(res,e));try{return idemJson(res,store.idempotentWrite(c,'autopilot_proposal_execute',idempotencyKey(req),{proposalId:ap[1]},()=>store.executeAutopilotProposal(c,ap[1])),200)}catch(e){return fail(res,e);}}

  // Operational Intelligence Fabric: deterministic simulation, evidence graph, guardrails and outcome learning.
  if (req.method === 'GET' && url.pathname === '/api/v1/autopilot/evidence-center') {
    const c=requireCtx(req,res);if(!c)return; try{requireScope(c,'read');return json(res,200,store.getOperationalEvidenceCenter(c,{incidentRef:url.searchParams.get('incidentRef')||'',limit:url.searchParams.get('limit')||100}));}catch(e){return fail(res,e);}
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/autopilot/replay-package') {
    const c=requireCtx(req,res);if(!c)return; try{requireScope(c,'read');return body(req).then(b=>json(res,200,store.exportOperationalReplayPackage(c,b))).catch(e=>fail(res,e));}catch(e){return fail(res,e);}
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/autopilot/evidence-integrity') {
    const c=requireCtx(req,res);if(!c)return; try{requireScope(c,'read');return json(res,200,store.verifyOperationalEvidence(c,{limit:url.searchParams.get('limit')||50}));}catch(e){return fail(res,e);}
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/autopilot/safety-contract') {
    const c=requireCtx(req,res);if(!c)return; try{requireScope(c,'read');return json(res,200,store.evaluateAutopilotSafetyContract(c,{limit:url.searchParams.get('limit')||100}));}catch(e){return fail(res,e);}
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/autopilot/simulations') {
    if (process.env.OPSCORE_ENABLE_SIMULATION_RUNTIME !== 'true') return fail(res, Object.assign(new Error('SIMULATION_RUNTIME_DISABLED'), {status:404}));
    const c=requireCtx(req,res);if(!c)return;
    try{requireScope(c,'write');}catch(e){return fail(res,e);}
    return body(req).then(b=>json(res,200,store.simulateOperationalScenario(c,b))).catch(e=>fail(res,e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/autopilot/evidence-graph') {
    const c=requireCtx(req,res);if(!c)return;
    try{requireScope(c,'read');}catch(e){return fail(res,e);}
    return body(req).then(b=>json(res,200,store.buildCausalEvidenceGraph(c,b))).catch(e=>fail(res,e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/autopilot/guardrails') {
    const c=requireCtx(req,res);if(!c)return;
    try{requireScope(c,'read');return json(res,200,{schemaVersion:'opscore.guardrail-catalog.v1',items:store.listGuardrailPolicies(c)});}catch(e){return fail(res,e);}
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/autopilot/guardrails') {
    const c=requireCtx(req,res);if(!c)return;
    try{requireScope(c,'admin');}catch(e){return fail(res,e);}
    return body(req).then(b=>json(res,200,store.setGuardrailPolicy(c,b))).catch(e=>fail(res,e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/autopilot/learning') {
    const c=requireCtx(req,res);if(!c)return;
    try{requireScope(c,'read');return json(res,200,store.learningLoop(c,{actionType:url.searchParams.get('actionType')||'',limit:url.searchParams.get('limit')||100}));}catch(e){return fail(res,e);}
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/autopilot/outcomes') {
    const c=requireCtx(req,res);if(!c)return;
    try{requireScope(c,'write');}catch(e){return fail(res,e);}
    return body(req).then(b=>json(res,201,store.recordAutopilotOutcome(c,b))).catch(e=>fail(res,e));
  }

  if (req.method === 'GET' && url.pathname === '/api/v1/technicians/availability') {
    try {
      requireScope(c, 'read');
      return sendWorkOrderRead(req, res, c, () => store.findTechnicianAvailability(c, {
        technicianId: url.searchParams.get('technicianId'),
        date: url.searchParams.get('date') || undefined,
        windowStartHour: url.searchParams.get('windowStartHour') || undefined,
        windowEndHour: url.searchParams.get('windowEndHour') || undefined,
        slotMinutes: url.searchParams.get('slotMinutes') || undefined
      }));
    } catch (e) { return fail(res, e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/appointments')
    return sendWorkOrderRead(req, res, c, () => store.listAppointments(c, {
      from: url.searchParams.get('from'),
      to: url.searchParams.get('to'),
      technicianId: url.searchParams.get('technicianId')
    }));
  if (req.method === 'POST' && url.pathname === '/api/v1/appointments') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c,
      () => store.idempotentWrite(c, 'appointment_create', idempotencyKey(req), b, () => store.createAppointment(c, b)),
      (record, headers) => json(res, 201, record.payload, headers)
    )).catch(e => fail(res, e));
  }
  const aw = url.pathname.match(/^\/api\/v1\/appointments\/([^/]+)\/on-my-way$/);
  if (aw && req.method === 'POST') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return runSignedRouteWrite(
      req, res, c,
      () => store.idempotentWrite(c, 'appointment_on_my_way', idempotencyKey(req), {}, () => store.onMyWay(c, aw[1])),
      (record, headers) => json(res, 200, record.payload, headers)
    );
  }
  const aun = url.pathname.match(/^\/api\/v1\/appointments\/([^/]+)\/unreachable$/);
  if (req.method === 'POST' && aun) {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c,
      () => store.idempotentWrite(c, 'appointment_unreachable', idempotencyKey(req), { appointmentId: aun[1], ...b }, () => store.markAppointmentUnreachable(c, decodeURIComponent(aun[1]), b)),
      (record, headers) => json(res, 200, record.payload, headers)
    )).catch(e => fail(res, e));
  }
  const apt = url.pathname.match(/^\/api\/v1\/appointments\/([^/]+)$/);
  if (apt && req.method === 'GET')
    return sendWorkOrderRead(req, res, c, () => store.getAppointment(c, apt[1]));
  if (apt && req.method === 'PATCH') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c,
      () => store.idempotentWrite(c, 'appointment_update', idempotencyKey(req), b, () => store.updateAppointment(c, apt[1], b)),
      (record, headers) => json(res, 200, record.payload, headers)
    )).catch(e => fail(res, e));
  }
  const cand = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/dispatch-candidates$/);
  if (cand && req.method === 'GET')
    return sendWorkOrderRead(req, res, c, () => url.searchParams.get('plan') === 'true'
      ? require('./autonomous-field-dispatch').buildFieldDispatchPlan(store, c, decodeURIComponent(cand[1]))
      : store.dispatchCandidates(c, cand[1]));
  if (req.method === 'POST' && url.pathname === '/api/v1/scheduling/conflicts/analyze') {
    try { const c=requireCtx(req,res); if(!c)return; requireScope(c,'read');
      return body(req).then(b=>json(res,200,schedulingConflictAnalysis(store,c,b))).catch(e=>fail(res,e));
    } catch(e){ return fail(res,e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/scheduling/conflicts/candidates') {
    try { const c=requireCtx(req,res); if(!c)return; requireScope(c,'read');
      return body(req).then(b=>json(res,200,candidateSlots(store,c,b))).catch(e=>fail(res,e));
    } catch(e){ return fail(res,e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/routes/osrm') {
    try { const c=requireCtx(req,res); if(!c)return; requireScope(c,'read');
      return body(req).then(b=>osrmRoute(b,c).then(out=>json(res,200,out))).catch(e=>fail(res,e));
    } catch(e){ return fail(res,e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/invoices/stripe/payment-intent') {
    try { const c=requireCtx(req,res); if(!c)return; requireScope(c,'write');
      const key=String(req.headers['idempotency-key']||req.headers['x-idempotency-key']||'');
      return body(req).then(b=>createStripePaymentIntent(store,c,b.invoiceId,key).then(out=>json(res,200,out))).catch(e=>fail(res,e));
    } catch(e){ return fail(res,e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/route-plan') {
    try {
      requireScope(c, 'read');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.routePlan(c, b))).catch(e => fail(res, e));
  }
  if (url.pathname.startsWith('/api/v1/supply/') || url.pathname.startsWith('/api/v1/marketplace/') || url.pathname.startsWith('/api/v1/delivery/') || url.pathname.startsWith('/api/v1/fleet/telemetry/') || url.pathname.startsWith('/api/v1/customer-support/')) {
    const supplyApi = new EnterpriseSupplyChain(store);
    const deliveryApi = new DeliveryOperations(store);
    const fleetTelemetry = new FleetTelemetry(store);
    const writeOnce = (operation,b,fn) => store.idempotentWrite(c,operation,idempotencyKey(req),b,fn).payload;
    try {
      if (req.method==='GET' && url.pathname==='/api/v1/fleet/telemetry/devices') { requireScope(c,'read'); const reader=()=>fleetTelemetry.listDevices(c); return config.nodeEnv==='production'?runSignedWorkOrdersRead(req,res,c,reader):sendWorkOrderRead(req,res,c,reader); }
      if (req.method==='POST' && url.pathname==='/api/v1/fleet/telemetry/devices') { requireScope(c,'write'); if(!idempotencyKey(req))return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'})); return body(req).then(b=>{const writer=()=>fleetTelemetry.registerDevice(c,b||{}),responder=(result,headers)=>json(res,201,result,headers);return config.nodeEnv==='production'?runSignedWorkOrderWrite(req,res,c,writer,responder):runSignedRouteWrite(req,res,c,writer,responder);}).catch(e=>fail(res,e)); }
      const fleetDeviceRevoke=url.pathname.match(/^\/api\/v1\/fleet\/telemetry\/devices\/([^/]+)\/revoke$/); if(req.method==='POST'&&fleetDeviceRevoke){requireScope(c,'write');if(!idempotencyKey(req))return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'}));const writer=()=>fleetTelemetry.revokeDevice(c,decodeURIComponent(fleetDeviceRevoke[1])),responder=(result,headers)=>json(res,200,result,headers);return config.nodeEnv==='production'?runSignedWorkOrderWrite(req,res,c,writer,responder):runSignedRouteWrite(req,res,c,writer,responder);}
      if (req.method==='GET' && url.pathname==='/api/v1/fleet/telemetry/events') { requireScope(c,'read'); const reader=()=>fleetTelemetry.listEvents(c,{vehicleId:url.searchParams.get('vehicleId'),limit:url.searchParams.get('limit')}); return config.nodeEnv==='production'?runSignedWorkOrdersRead(req,res,c,reader):sendWorkOrderRead(req,res,c,reader); }
      if (req.method==='POST' && url.pathname==='/api/v1/fleet/telemetry/events') { requireScope(c,'write'); const key=idempotencyKey(req); if(!key)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'})); const deviceToken=String(req.headers['x-opscore-telemetry-token']||''); return body(req).then(b=>{const writer=()=>{fleetTelemetry.assertDeviceCredential(c,deviceToken);const fingerprint=crypto.createHash('sha256').update(deviceToken).digest('hex');return writeOnce('fleet_telemetry_ingest',{...(b||{}),deviceTokenFingerprint:fingerprint},()=>fleetTelemetry.ingest(c,b||{},deviceToken));},responder=(result,headers)=>json(res,201,result,headers);return config.nodeEnv==='production'?runSignedWorkOrderWrite(req,res,c,writer,responder):runSignedRouteWrite(req,res,c,writer,responder);}).catch(e=>fail(res,e)); }
      if (req.method==='GET' && url.pathname==='/api/v1/delivery/agents') { requireScope(c,'read'); return sendWorkOrderRead(req,res,c,()=>deliveryApi.listAgents(c)); }
      if (req.method==='POST' && url.pathname==='/api/v1/delivery/agents') { requireScope(c,'write'); return body(req).then(b=>runSignedRouteWrite(req,res,c,()=>writeOnce('delivery_agent_create',b,()=>deliveryApi.createAgent(c,b||{})),(result,headers)=>json(res,201,result,headers))).catch(e=>fail(res,e)); }
      if (req.method==='GET' && url.pathname==='/api/v1/delivery/vehicles') { requireScope(c,'read'); return sendWorkOrderRead(req,res,c,()=>deliveryApi.listVehicles(c)); }
      if (req.method==='POST' && url.pathname==='/api/v1/delivery/vehicles') { requireScope(c,'write'); return body(req).then(b=>runSignedRouteWrite(req,res,c,()=>writeOnce('delivery_vehicle_create',b,()=>deliveryApi.createVehicle(c,b||{})),(result,headers)=>json(res,201,result,headers))).catch(e=>fail(res,e)); }
      if (req.method==='GET' && url.pathname==='/api/v1/delivery/shipments') { requireScope(c,'read'); return sendWorkOrderRead(req,res,c,()=>deliveryApi.listShipments(c)); }
      const deliveryAssignmentDetails=url.pathname.match(/^\/api\/v1\/delivery\/assignments\/([^/]+)$/);
      if (req.method==='GET' && deliveryAssignmentDetails) { requireScope(c,'read'); return sendWorkOrderRead(req,res,c,()=>deliveryApi.details(c,decodeURIComponent(deliveryAssignmentDetails[1]))); }
      const deliveryAssign=url.pathname.match(/^\/api\/v1\/delivery\/shipments\/([^/]+)\/assign$/);
      if (req.method==='POST' && deliveryAssign) { requireScope(c,'write'); return body(req).then(b=>runSignedRouteWrite(req,res,c,()=>writeOnce('delivery_shipment_assign',{shipmentId:deliveryAssign[1],...b},()=>deliveryApi.assignShipment(c,decodeURIComponent(deliveryAssign[1]),b||{})),(result,headers)=>json(res,201,result,headers))).catch(e=>fail(res,e)); }
      const deliveryTransition=url.pathname.match(/^\/api\/v1\/delivery\/assignments\/([^/]+)\/transition$/);
      if (req.method==='POST' && deliveryTransition) { requireScope(c,'write'); const key=idempotencyKey(req); if(!key)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'})); return body(req).then(b=>runSignedRouteWrite(req,res,c,()=>writeOnce('delivery_assignment_transition',{assignmentId:deliveryTransition[1],...b},()=>deliveryApi.transitionAssignment(c,decodeURIComponent(deliveryTransition[1]),b||{},key)),(result,headers)=>json(res,200,result,headers))).catch(e=>fail(res,e)); }

      if (url.pathname.startsWith('/api/v1/supply/')) store.assertSectorSession(c);
      if (req.method==='GET' && url.pathname==='/api/v1/supply/legacy-parts/reconciliation') {
        requireScope(c,'read');
        return json(res,200,supplyApi.previewLegacyPartsReconciliation(c,{
          sectorCode:url.searchParams.get('sector'),
          siteId:url.searchParams.get('siteId')
        }));
      }
      if (req.method==='POST' && url.pathname==='/api/v1/supply/legacy-parts/item-mappings') {
        requireScope(c,'admin');
        return body(req).then(b=>json(res,201,writeOnce('legacy_part_wms_mapping_create',b,()=>supplyApi.createLegacyPartWmsMapping(c,b)))).catch(e=>fail(res,e));
      }
      if (req.method==='POST' && url.pathname==='/api/v1/supply/legacy-parts/location-mappings') {
        requireScope(c,'admin');
        return body(req).then(b=>json(res,201,writeOnce('legacy_location_wms_mapping_create',b,()=>supplyApi.createLegacyLocationWmsMapping(c,b)))).catch(e=>fail(res,e));
      }
      const legacyPartMappingRevoke=url.pathname.match(/^\/api\/v1\/supply\/legacy-parts\/item-mappings\/([^/]+)\/revoke$/);
      if (req.method==='POST' && legacyPartMappingRevoke) {
        requireScope(c,'admin');
        return body(req).then(b=>json(res,200,writeOnce('legacy_part_wms_mapping_revoke',{...b,id:legacyPartMappingRevoke[1]},()=>supplyApi.revokeLegacyPartWmsMapping(c,{...b,id:legacyPartMappingRevoke[1]})))).catch(e=>fail(res,e));
      }
      const legacyLocationMappingRevoke=url.pathname.match(/^\/api\/v1\/supply\/legacy-parts\/location-mappings\/([^/]+)\/revoke$/);
      if (req.method==='POST' && legacyLocationMappingRevoke) {
        requireScope(c,'admin');
        return body(req).then(b=>json(res,200,writeOnce('legacy_location_wms_mapping_revoke',{...b,id:legacyLocationMappingRevoke[1]},()=>supplyApi.revokeLegacyLocationWmsMapping(c,{...b,id:legacyLocationMappingRevoke[1]})))).catch(e=>fail(res,e));
      }
      if (req.method==='GET' && url.pathname==='/api/v1/supply/warehouses') { requireScope(c,'read'); return json(res,200,supplyApi.listWarehouses(c)); }
      if (req.method==='POST' && url.pathname==='/api/v1/supply/warehouses') { requireScope(c,'write'); return body(req).then(b=>json(res,201,writeOnce('supply_warehouse_create',b,()=>supplyApi.createWarehouse(c,b)))).catch(e=>fail(res,e)); }
      if (req.method==='GET' && url.pathname==='/api/v1/supply/bins') { requireScope(c,'read'); return json(res,200,supplyApi.listBins(c,url.searchParams.get('warehouseId'))); }
      if (req.method==='POST' && url.pathname==='/api/v1/supply/bins') { requireScope(c,'write'); return body(req).then(b=>json(res,201,writeOnce('supply_bin_create',b,()=>supplyApi.createBin(c,b)))).catch(e=>fail(res,e)); }
      if (req.method==='GET' && url.pathname==='/api/v1/supply/items') { requireScope(c,'read'); return json(res,200,supplyApi.listItems(c,{sectorCode:url.searchParams.get('sector'),itemType:url.searchParams.get('type')})); }
      if (req.method==='POST' && url.pathname==='/api/v1/supply/items') { requireScope(c,'write'); return body(req).then(b=>json(res,201,writeOnce('supply_item_create',b,()=>supplyApi.createItem(c,b)))).catch(e=>fail(res,e)); }


      if (req.method==='GET' && url.pathname==='/api/v1/customer-support/cases') { requireScope(c,'read'); return json(res,200,supplyApi.listCustomerCases(c,{status:url.searchParams.get('status')})); }
      const staffCaseDetails=url.pathname.match(/^\/api\/v1\/customer-support\/cases\/([^/]+)$/);
      if (req.method==='GET' && staffCaseDetails) { requireScope(c,'read'); return json(res,200,supplyApi.customerCaseDetails(c,decodeURIComponent(staffCaseDetails[1]))); }
      const staffCaseReply=url.pathname.match(/^\/api\/v1\/customer-support\/cases\/([^/]+)\/replies$/);
      if (req.method==='POST' && staffCaseReply) { requireScope(c,'write'); const key=idempotencyKey(req);if(!key)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'})); return body(req).then(b=>json(res,200,supplyApi.replyCustomerCase(c,decodeURIComponent(staffCaseReply[1]),b,key))).catch(e=>fail(res,e)); }
      const staffCaseTransition=url.pathname.match(/^\/api\/v1\/customer-support\/cases\/([^/]+)\/transition$/);
      if (req.method==='POST' && staffCaseTransition) { requireScope(c,'admin'); return body(req).then(b=>json(res,200,supplyApi.transitionCustomerCase(c,decodeURIComponent(staffCaseTransition[1]),b))).catch(e=>fail(res,e)); }

      if (req.method==='GET' && url.pathname==='/api/v1/supply/cycle-counts') { requireScope(c,'read'); return json(res,200,supplyApi.listCycleCounts(c)); }
      const cycleCountDetails=url.pathname.match(/^\/api\/v1\/supply\/cycle-counts\/([^/]+)$/);
      if (req.method==='GET' && cycleCountDetails) { requireScope(c,'read'); return json(res,200,supplyApi.cycleCountDetails(c,decodeURIComponent(cycleCountDetails[1]))); }
      if (req.method==='POST' && url.pathname==='/api/v1/supply/cycle-counts') { requireScope(c,'write'); return body(req).then(b=>json(res,201,writeOnce('supply_cycle_count_create',b,()=>supplyApi.createCycleCount(c,b)))).catch(e=>fail(res,e)); }
      const cycleCountLineAdd=url.pathname.match(/^\/api\/v1\/supply\/cycle-counts\/([^/]+)\/lines$/);
      if (req.method==='POST' && cycleCountLineAdd) {
         requireScope(c,'write');
         return body(req).then(b=>idemJson(
           res,
           store.idempotentWrite(c,'supply_cycle_count_line_add',idempotencyKey(req),{countId:cycleCountLineAdd[1],...b},()=>supplyApi.addCycleCountLine(c,decodeURIComponent(cycleCountLineAdd[1]),b)),
           201
         )).catch(e=>fail(res,e));
       }
      const cycleCountLine=url.pathname.match(/^\/api\/v1\/supply\/cycle-counts\/([^/]+)\/lines\/([^/]+)$/);
      if (req.method==='PATCH' && cycleCountLine) { requireScope(c,'write'); return body(req).then(b=>json(res,200,writeOnce('supply_cycle_count_line',{countId:cycleCountLine[1],lineId:cycleCountLine[2],...b},()=>supplyApi.recordCycleCountLine(c,decodeURIComponent(cycleCountLine[1]),decodeURIComponent(cycleCountLine[2]),b)))).catch(e=>fail(res,e)); }
      const cycleCountSubmit=url.pathname.match(/^\/api\/v1\/supply\/cycle-counts\/([^/]+)\/submit$/);
      if (req.method==='POST' && cycleCountSubmit) { requireScope(c,'write'); return json(res,200,writeOnce('supply_cycle_count_submit',{id:cycleCountSubmit[1]},()=>supplyApi.submitCycleCount(c,decodeURIComponent(cycleCountSubmit[1])))); }
      const cycleCountApprove=url.pathname.match(/^\/api\/v1\/supply\/cycle-counts\/([^/]+)\/approve$/);
      if (req.method==='POST' && cycleCountApprove) { requireScope(c,'admin'); return body(req).then(b=>json(res,200,writeOnce('supply_cycle_count_approve',{id:cycleCountApprove[1],...b},()=>supplyApi.approveCycleCount(c,decodeURIComponent(cycleCountApprove[1]),b||{})))).catch(e=>fail(res,e)); }

      if (req.method==='GET' && url.pathname==='/api/v1/supply/stock') { requireScope(c,'read'); return json(res,200,supplyApi.listStock(c)); }
      if (req.method==='GET' && url.pathname==='/api/v1/supply/stock/ledger') { requireScope(c,'read'); return json(res,200,supplyApi.listInventoryLedger(c,{itemId:url.searchParams.get('itemId'),orderId:url.searchParams.get('orderId'),limit:url.searchParams.get('limit')})); }
      if (req.method==='GET' && url.pathname==='/api/v1/supply/stock/reservations') { requireScope(c,'read'); return json(res,200,supplyApi.listReservations(c,url.searchParams.get('orderId'))); }
      if (req.method==='POST' && url.pathname==='/api/v1/supply/stock/adjust') { requireScope(c,'write'); return body(req).then(b=>json(res,200,writeOnce('supply_stock_adjust',b,()=>supplyApi.adjustStock(c,b)))).catch(e=>fail(res,e)); }
      if (req.method==='POST' && url.pathname==='/api/v1/supply/stock/transfer') { requireScope(c,'write'); return body(req).then(b=>json(res,201,writeOnce('supply_stock_transfer',b,()=>supplyApi.transferStock(c,b)))).catch(e=>fail(res,e)); }
      if (req.method==='GET' && url.pathname==='/api/v1/supply/suppliers') { requireScope(c,'read'); return json(res,200,supplyApi.listSuppliers(c)); }
      if (req.method==='POST' && url.pathname==='/api/v1/supply/suppliers') { requireScope(c,'write'); return body(req).then(b=>json(res,201,writeOnce('supply_supplier_create',b,()=>supplyApi.createSupplier(c,b)))).catch(e=>fail(res,e)); }
      if (req.method==='POST' && url.pathname==='/api/v1/supply/supplier-offers') { requireScope(c,'write'); return body(req).then(b=>json(res,201,writeOnce('supply_supplier_offer',b,()=>supplyApi.addSupplierOffer(c,b)))).catch(e=>fail(res,e)); }
      if (req.method==='GET' && url.pathname==='/api/v1/supply/purchase-orders') { requireScope(c,'read'); return json(res,200,supplyApi.listPurchaseOrders(c)); }
      const poDetails=url.pathname.match(/^\/api\/v1\/supply\/purchase-orders\/([^/]+)$/);
      if (req.method==='GET' && poDetails) { requireScope(c,'read'); return json(res,200,supplyApi.purchaseOrderDetails(c,decodeURIComponent(poDetails[1]))); }
      if (req.method==='POST' && url.pathname==='/api/v1/supply/purchase-orders') { requireScope(c,'write'); return body(req).then(b=>json(res,201,writeOnce('supply_purchase_order_create',b,()=>supplyApi.createPurchaseOrder(c,b)))).catch(e=>fail(res,e)); }
      const approve=url.pathname.match(/^\/api\/v1\/supply\/purchase-orders\/([^/]+)\/approve$/);
      if (req.method==='POST' && approve) { requireScope(c,'write'); return json(res,200,writeOnce('supply_purchase_order_approve',{id:approve[1]},()=>supplyApi.approvePurchaseOrder(c,decodeURIComponent(approve[1])))); }
      const receive=url.pathname.match(/^\/api\/v1\/supply\/purchase-orders\/([^/]+)\/receive$/);
      if (req.method==='POST' && receive) { requireScope(c,'write'); return body(req).then(b=>json(res,201,writeOnce('supply_purchase_order_receive',{id:receive[1],...b},()=>supplyApi.receivePurchaseOrder(c,decodeURIComponent(receive[1]),b)))).catch(e=>fail(res,e)); }
      if (req.method==='GET' && url.pathname==='/api/v1/marketplace/catalog') { requireScope(c,'read'); return json(res,200,supplyApi.marketplaceCatalog(c,{sectorCode:url.searchParams.get('sector'),categoryCode:url.searchParams.get('category'),search:url.searchParams.get('q')})); }
      if (req.method==='GET' && url.pathname==='/api/v1/marketplace/orders') { requireScope(c,'read'); return json(res,200,supplyApi.listOrders(c)); }
      const marketplaceOrder=url.pathname.match(/^\/api\/v1\/marketplace\/orders\/([^/]+)$/);
      if (req.method==='GET' && marketplaceOrder) { requireScope(c,'read'); return json(res,200,supplyApi.orderDetails(c,decodeURIComponent(marketplaceOrder[1]))); }

      const orderInvoice=url.pathname.match(/^\/api\/v1\/marketplace\/orders\/([^/]+)\/invoice$/);
      if(req.method==='POST'&&orderInvoice){requireScope(c,'write');return body(req).then(b=>json(res,201,writeOnce('marketplace_order_invoice',{orderId:orderInvoice[1],...b},()=>supplyApi.createOrderInvoice(c,decodeURIComponent(orderInvoice[1]),b||{})))).catch(e=>fail(res,e));}

      const cancellationDecision=url.pathname.match(/^\/api\/v1\/marketplace\/cancellation-requests\/([^/]+)\/decision$/);
      if(req.method==='POST'&&cancellationDecision){requireScope(c,'admin');return body(req).then(b=>json(res,200,writeOnce('marketplace_cancellation_decision',{requestId:cancellationDecision[1],...b},()=>supplyApi.decideOrderCancellationRequest(c,decodeURIComponent(cancellationDecision[1]),b||{})))).catch(e=>fail(res,e));}
      const marketplacePicks=url.pathname.match(/^\/api\/v1\/marketplace\/orders\/([^/]+)\/picks$/);
      if(req.method==='POST'&&marketplacePicks){requireScope(c,'write');const key=idempotencyKey(req);if(!key)return fail(res,Object.assign(new Error('IDEMPOTENCY_KEY_REQUIRED'),{status:400,code:'IDEMPOTENCY_KEY_REQUIRED'}));return body(req).then(b=>json(res,200,supplyApi.recordOrderPick(c,decodeURIComponent(marketplacePicks[1]),b||{},key))).catch(e=>fail(res,e));}
      const marketplacePacking=url.pathname.match(/^\/api\/v1\/marketplace\/orders\/([^/]+)\/packing\/complete$/);
      if(req.method==='POST'&&marketplacePacking){requireScope(c,'write');return body(req).then(b=>json(res,200,writeOnce('marketplace_order_packing',{orderId:marketplacePacking[1],...b},()=>supplyApi.completeOrderPacking(c,decodeURIComponent(marketplacePacking[1]),b||{})))).catch(e=>fail(res,e));}
      const marketplacePicking=url.pathname.match(/^\/api\/v1\/marketplace\/orders\/([^/]+)\/picking\/complete$/);
      if (req.method==='POST' && marketplacePicking) { requireScope(c,'write'); return body(req).then(b=>json(res,200,writeOnce('marketplace_order_picking',{orderId:marketplacePicking[1],...b},()=>supplyApi.completeOrderPicking(c,decodeURIComponent(marketplacePicking[1]),b||{})))).catch(e=>fail(res,e)); }
      const marketplaceTransition=url.pathname.match(/^\/api\/v1\/marketplace\/orders\/([^/]+)\/transition$/);
      if (req.method==='POST' && marketplaceTransition) { requireScope(c,'write'); return body(req).then(b=>json(res,200,writeOnce('marketplace_order_transition',{orderId:marketplaceTransition[1],...b},()=>supplyApi.transitionOrder(c,decodeURIComponent(marketplaceTransition[1]),b)))).catch(e=>fail(res,e)); }
      if (req.method==='POST' && url.pathname==='/api/v1/marketplace/orders') { requireScope(c,'write'); return body(req).then(b=>json(res,201,writeOnce('marketplace_order_create',b,()=>supplyApi.createOrder(c,b,'marketplace')))).catch(e=>fail(res,e)); }
      return json(res,404,{error:{code:'NOT_FOUND'}});
    } catch(e) { return fail(res,e); }
  }

  if (url.pathname.startsWith('/api/v1/inventory') || url.pathname.startsWith('/api/v1/work-order-parts/') || (url.pathname.startsWith('/api/v1/work-orders/') && url.pathname.endsWith('/parts'))) {
    const legacyWms = new EnterpriseSupplyChain(store);
    const legacyWrite = (operation,b,fn) => store.idempotentWrite(c,operation,idempotencyKey(req),b,fn).payload;
    try {
      store.assertSectorSession(c);
      if (req.method === 'GET' && url.pathname === '/api/v1/inventory') {
        requireScope(c,'read');
        return json(res,200,legacyWms.listLegacyInventory(c));
      }
      if (req.method === 'GET' && url.pathname === '/api/v1/inventory/ledger') {
        requireScope(c,'read');
        return json(res,200,legacyWms.listLegacyInventoryLedger(c,{
          partId:url.searchParams.get('partId'),
          locationId:url.searchParams.get('locationId'),
          workOrderId:url.searchParams.get('workOrderId'),
          limit:url.searchParams.get('limit')
        }));
      }
      if (req.method === 'POST' && url.pathname === '/api/v1/inventory/ledger/adjust') {
        requireScope(c,'write');
        return body(req).then(b=>json(res,201,legacyWrite('legacy_inventory_wms_adjust',b,()=>legacyWms.adjustLegacyStock(c,b)))).catch(e=>fail(res,e));
      }
      if (req.method === 'POST' && url.pathname === '/api/v1/inventory/locations') {
        requireScope(c,'write');
        return body(req).then(b=>json(res,201,legacyWrite('legacy_inventory_location_create',b,()=>store.createPartsLocation(c,b)))).catch(e=>fail(res,e));
      }
      if (req.method === 'POST' && url.pathname === '/api/v1/inventory/parts') {
        requireScope(c,'write');
        return body(req).then(b=>json(res,201,legacyWrite('legacy_inventory_part_create',b,()=>store.createPart(c,b)))).catch(e=>fail(res,e));
      }
      if (req.method === 'POST' && url.pathname === '/api/v1/inventory/receive') {
        requireScope(c,'write');
        return body(req).then(b=>json(res,200,legacyWrite('legacy_inventory_wms_receive',b,()=>legacyWms.receiveLegacyStock(c,b,idempotencyKey(req))))).catch(e=>fail(res,e));
      }
      if (req.method === 'POST' && url.pathname === '/api/v1/work-order-parts/reserve') {
        requireScope(c,'write');
        return body(req).then(b=>json(res,201,legacyWrite('legacy_work_order_part_wms_reserve',b,()=>legacyWms.reserveLegacyWorkOrderPart(c,b)))).catch(e=>fail(res,e));
      }

      const partPath = url.pathname.split('/').filter(Boolean);
      if (req.method === 'POST' && partPath.length===5 && partPath[0]==='api' && partPath[1]==='v1' && partPath[2]==='work-order-parts' && partPath[4]==='consume') {
        requireScope(c,'write');
        const workOrderPartId=decodeURIComponent(partPath[3]);
        return json(res,200,legacyWrite('legacy_work_order_part_wms_consume',{workOrderPartId},()=>legacyWms.consumeLegacyWorkOrderPart(c,workOrderPartId)));
      }
      if (req.method === 'POST' && partPath.length===5 && partPath[0]==='api' && partPath[1]==='v1' && partPath[2]==='work-order-parts' && partPath[4]==='release') {
        requireScope(c,'write');
        const workOrderPartId=decodeURIComponent(partPath[3]);
        return body(req).then(b=>json(res,200,legacyWrite('legacy_work_order_part_wms_release',{workOrderPartId,...b},()=>legacyWms.releaseLegacyWorkOrderPart(c,workOrderPartId,b.reason)))).catch(e=>fail(res,e));
      }
      if (req.method === 'POST' && partPath.length===5 && partPath[0]==='api' && partPath[1]==='v1' && partPath[2]==='work-order-parts' && partPath[4]==='return') {
        requireScope(c,'write');
        const workOrderPartId=decodeURIComponent(partPath[3]);
        return body(req).then(b=>json(res,200,legacyWrite('legacy_work_order_part_wms_return',{workOrderPartId,...b},()=>legacyWms.returnLegacyWorkOrderPart(c,workOrderPartId,b.reason,idempotencyKey(req))))).catch(e=>fail(res,e));
      }
      if (req.method === 'GET' && partPath.length===5 && partPath[0]==='api' && partPath[1]==='v1' && partPath[2]==='work-orders' && partPath[4]==='parts') {
        requireScope(c,'read');
        const workOrderId=decodeURIComponent(partPath[3]);
        return sendWorkOrderRead(req,res,c,()=>legacyWms.listLegacyWorkOrderParts(c,workOrderId));
      }
      return json(res,404,{error:{code:'NOT_FOUND'}});
    } catch(e) { return fail(res,e); }
  }
  if (url.pathname.startsWith('/api/v1/admin/sectors/')) {
    try {
      requireScope(c, 'admin');
      if (req.method === 'GET' && url.pathname === '/api/v1/admin/sectors/assignments') {
        return json(res,200,store.listOrganizationSectorAssignments(c));
      }
      if (req.method === 'GET' && url.pathname === '/api/v1/admin/sectors/sites') {
        return json(res,200,store.listOrganizationSectorSiteAssignments(c,url.searchParams.get('sectorCode')));
      }
      if (req.method === 'GET' && url.pathname === '/api/v1/admin/sectors/grants') {
        return json(res,200,store.listMembershipSectorSiteGrants(c,url.searchParams.get('userId')));
      }
      const adminWrite = (operation,b,fn) => store.idempotentWrite(c,operation,idempotencyKey(req),b,fn).payload;
      if (req.method === 'GET' && url.pathname === '/api/v1/admin/sectors/decisions') {
        const rawLimit=Number(url.searchParams.get('limit')||100);
        return json(res,200,store.listSectorAuthorizationDecisions(c,rawLimit));
      }
      if (req.method === 'GET' && url.pathname === '/api/v1/admin/sectors/unassigned-resources') {
        const type=url.searchParams.get('type')||'';
        const rawLimit=Number(url.searchParams.get('limit')||100);
        const offset=Number(url.searchParams.get('offset')||0);
        return json(res,200,store.listUnassignedSectorResources(c,type,rawLimit,offset));
      }
      const disableSector = url.pathname.match(/^\/api\/v1\/admin\/sectors\/assignments\/([^/]+)\/disable$/);
      if (req.method === 'POST' && disableSector) {
        return body(req).then(b => { const input={...b,sectorCode:decodeURIComponent(disableSector[1])}; return json(res,200,adminWrite('sector_assignment_disable',input,()=>store.disableOrganizationSector(c,input))); }).catch(e => fail(res,e));
      }
      const disableSectorSite = url.pathname.match(/^\/api\/v1\/admin\/sectors\/sites\/([^/]+)\/([^/]+)\/disable$/);
      if (req.method === 'POST' && disableSectorSite) {
        return body(req).then(b => { const input={...b,sectorCode:decodeURIComponent(disableSectorSite[1]),siteId:decodeURIComponent(disableSectorSite[2])}; return json(res,200,adminWrite('sector_site_disable',input,()=>store.disableOrganizationSectorSite(c,input))); }).catch(e => fail(res,e));
      }
      if (req.method === 'POST' && url.pathname === '/api/v1/admin/sectors/assignments') {
        return body(req).then(b => json(res, 201, adminWrite('sector_assignment',b,()=>store.assignOrganizationSector(c,b)))).catch(e => fail(res, e));
      }
      if (req.method === 'POST' && url.pathname === '/api/v1/admin/sectors/sites') {
        return body(req).then(b => json(res, 201, adminWrite('sector_site_assignment',b,()=>store.assignOrganizationSectorSite(c,b)))).catch(e => fail(res, e));
      }
      const itemMapping = url.pathname.match(/^\/api\/v1\/admin\/sectors\/items\/([^/]+)\/map$/);
      if (req.method === 'POST' && itemMapping) {
        return body(req).then(b => { const input={...b,itemId:decodeURIComponent(itemMapping[1])}; return json(res,200,adminWrite('sector_item_mapping',input,()=>store.mapLegacyItemSector(c,input))); }).catch(e => fail(res, e));
      }
      const supplierMapping = url.pathname.match(/^\/api\/v1\/admin\/sectors\/suppliers\/([^/]+)\/map$/);
      if (req.method === 'POST' && supplierMapping) {
        return body(req).then(b => { const input={...b,supplierId:decodeURIComponent(supplierMapping[1])}; return json(res,200,adminWrite('sector_supplier_mapping',input,()=>store.mapLegacySupplierSector(c,input))); }).catch(e => fail(res, e));
      }
      const purchaseOrderMapping = url.pathname.match(/^\/api\/v1\/admin\/sectors\/purchase-orders\/([^/]+)\/map$/);
      if (req.method === 'POST' && purchaseOrderMapping) {
        return body(req).then(b => { const input={...b,purchaseOrderId:decodeURIComponent(purchaseOrderMapping[1])}; return json(res,200,adminWrite('sector_purchase_order_mapping',input,()=>store.mapLegacyPurchaseOrderSector(c,input))); }).catch(e => fail(res, e));
      }
      const warehouseMapping = url.pathname.match(/^\/api\/v1\/admin\/sectors\/warehouses\/([^/]+)\/map$/);
      if (req.method === 'POST' && warehouseMapping) {
        return body(req).then(b => { const input={...b,warehouseId:decodeURIComponent(warehouseMapping[1])}; return json(res,200,adminWrite('sector_warehouse_mapping',input,()=>store.mapWarehouseSectorSite(c,input))); }).catch(e => fail(res, e));
      }
      if (req.method === 'POST' && url.pathname === '/api/v1/admin/sectors/grants') {
        return body(req).then(b => json(res, 201, adminWrite('sector_membership_grant',b,()=>store.grantMembershipSectorSite(c,b)))).catch(e => fail(res, e));
      }
      const revokeSectorGrant = url.pathname.match(/^\/api\/v1\/admin\/sectors\/grants\/([^/]+)\/revoke$/);
      if (req.method === 'POST' && revokeSectorGrant) {
        return body(req).then(b => { const input={...b,grantId:revokeSectorGrant[1]}; return json(res,200,adminWrite('sector_membership_revoke',input,()=>store.revokeMembershipSectorSiteGrant(c,input))); }).catch(e => fail(res, e));
      }
      return json(res, 405, { error: { code: 'METHOD_NOT_ALLOWED' } }, { allow: 'POST', 'cache-control': 'no-store' });
    } catch (e) {
      return fail(res, e);
    }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/portal/access') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createPortalAccess(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/work-order-signoffs') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => {
      const k = req.headers['idempotency-key'] || req.headers['x-idempotency-key'];
      return json(res, 201, store.idempotentWrite(c, 'customer_signoff', k, b, () => store.customerSignoff(c, b)).payload);
    }).catch(e => fail(res, e));
  }
  const sign = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/signoffs$/);
  if (sign && req.method === 'GET')
    return sendWorkOrderRead(req, res, c, () => store.listSignoffs(c, sign[1]));
  if (req.method === 'POST' && url.pathname === '/api/v1/sync') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => {
      const block = b?.block && typeof b.block === 'object' ? b.block : b;
      const events = Array.isArray(block?.events) ? block.events : [];
      return json(res, 200, store.applySyncEvents(c, events, block));
    }).catch(e => fail(res, e));
  }
  const del = url.pathname.match(/^\/api\/v1\/(customers|sites|work-orders|assets)\/([^/]+)$/);
  if (del && req.method === 'DELETE') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    const et = {
      customers: 'customer',
      sites: 'site',
      'work-orders': 'work_order',
      assets: 'asset'
    }[del[1]];
    if (del[1] === 'work-orders' && signedWorkOrdersWriteEnabled(req, process.env, signedContextProductionReadiness)) {
      return runSignedWorkOrderWrite(req, res, c,
        () => store.softDelete(c, 'work_order', del[2]),
        (result, headers) => json(res, 200, result, headers));
    }
    return json(res, 200, store.softDelete(c, et, del[2]));
  }
  const rest = url.pathname.match(/^\/api\/v1\/(customers|sites|work-orders|assets)\/([^/]+)\/restore$/);
  if (rest && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    const et = {
      customers: 'customer',
      sites: 'site',
      'work-orders': 'work_order',
      assets: 'asset'
    }[rest[1]];
    if (rest[1] === 'work-orders' && signedWorkOrdersWriteEnabled(req, process.env, signedContextProductionReadiness)) {
      return runSignedWorkOrderWrite(req, res, c,
        () => store.restore(c, 'work_order', rest[2]),
        (result, headers) => json(res, 200, result, headers));
    }
    return json(res, 200, store.restore(c, et, rest[2]));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/deleted') {
    return json(res, 200, {
      customers: store.deleted(c, 'customer'),
      sites: store.deleted(c, 'site'),
      workOrders: store.deleted(c, 'work_order'),
      assets: store.deleted(c, 'asset')
    });
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/client-contract') {
    const requested = url.searchParams.get('mobileVersion');
    const contract = store.clientContract(c, requested);
    if (requested && !contract.compatibility.compatible)
      return json(res, 409, {
        error: {
          code: 'CLIENT_CONTRACT_MISMATCH',
          reasons: [{
              code: contract.compatibility.reason,
              severity: 'blocking'
            }]
        },
        compatibility: contract.compatibility
      });
    return json(res, 200, contract);
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/metrics')
    return json(res, 200, store.metrics(c));
  if (req.method === 'GET' && url.pathname === '/api/v1/observability')
    return json(res, 200, store.runtimeObservability(c));
  if (req.method === 'GET' && url.pathname === '/api/v1/outbox')
    return json(res, 200, store.listOutbox(c, url.searchParams.get('limit')));
  const ob = url.pathname.match(/^\/api\/v1\/outbox\/([^/]+)\/claim$/);
  if (ob && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return json(res, 200, store.claimOutbox(c, ob[1]));
  }
  const oc = url.pathname.match(/^\/api\/v1\/outbox\/([^/]+)\/complete$/);
  if (oc && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.completeOutbox(c, oc[1], b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/members')
    return json(res, 200, store.listMembers(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/invitations') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.inviteMember(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/customers')
    return sendWorkOrderRead(req, res, c, () => store.listCustomers(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/customers') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c,
      () => store.createCustomer(c, b),
      (result, headers) => json(res, 201, result, headers)
    )).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/sites')
    return sendWorkOrderRead(req, res, c, () => store.listSites(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/sites') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c,
      () => store.createSite(c, b),
      (result, headers) => json(res, 201, result, headers)
    )).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/faults/classify') {
    try { requireScope(c, 'read'); } catch (e) { return fail(res, e); }
    return body(req).then(b => sendWorkOrderRead(req, res, c, () => store.classifyFaultInfrastructure(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/faults') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c,
      () => store.idempotentWrite(c, 'fault_ticket_create', idempotencyKey(req), b, () => store.createFaultTicket(c, b)),
      (record, headers) => json(res, 201, record.payload, headers)
    )).catch(e => fail(res, e));
  }
  const ftrans = url.pathname.match(/^\/api\/v1\/faults\/([^/]+)\/transition$/);
  if (ftrans && req.method === 'POST') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c,
      () => store.idempotentWrite(c, 'fault_status_transition', idempotencyKey(req), { workOrderId: ftrans[1], ...b }, () => store.transitionFaultStatus(c, decodeURIComponent(ftrans[1]), b)),
      (record, headers) => json(res, 200, record.payload, headers)
    )).catch(e => fail(res, e));
  }
  const funr = url.pathname.match(/^\/api\/v1\/faults\/([^/]+)\/unreachable$/);
  if (funr && req.method === 'POST') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c,
      () => store.idempotentWrite(c, 'fault_unreachable', idempotencyKey(req), { workOrderId: funr[1], ...b }, () => store.markFaultUnreachable(c, decodeURIComponent(funr[1]), b)),
      (record, headers) => json(res, 200, record.payload, headers)
    )).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/faults/offline-sync') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => {
      const k = idempotencyKey(req);
      return json(res, 200, store.idempotentWrite(c, 'fault_offline_sync', k, b, () => store.ingestOfflineFaultEvents(c, b.events || b, b.block || b.blockMeta || null)).payload);
    }).catch(e => fail(res, e));
  }

  if (req.method === 'POST' && url.pathname === '/api/v1/technicians/tracking-sessions') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(req,res,c,
      () => store.idempotentWrite(c,'technician_tracking_session_start',idempotencyKey(req),b,()=>store.startTechnicianTrackingSession(c,b)),
      (record,headers) => json(res,201,record.payload,headers)
    )).catch(e => fail(res,e));
  }
  const trackingSessionStop = url.pathname.match(/^\/api\/v1\/technicians\/tracking-sessions\/([^/]+)\/stop$/);
  if (req.method === 'POST' && trackingSessionStop) {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(req,res,c,
      () => store.idempotentWrite(c,'technician_tracking_session_stop',idempotencyKey(req),{sessionId:trackingSessionStop[1],...b},()=>store.stopTechnicianTrackingSession(c,{...b,sessionId:decodeURIComponent(trackingSessionStop[1])})),
      (record,headers) => json(res,200,record.payload,headers)
    )).catch(e => fail(res,e));
  }
  const trackingSessionPoint = url.pathname.match(/^\/api\/v1\/technicians\/tracking-sessions\/([^/]+)\/points$/);
  if (req.method === 'POST' && trackingSessionPoint) {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(req,res,c,
      () => store.idempotentWrite(c,'technician_tracking_session_point',idempotencyKey(req),{sessionId:trackingSessionPoint[1],...b},()=>store.recordTechnicianTrackingSessionPoint(c,{...b,sessionId:decodeURIComponent(trackingSessionPoint[1])})),
      (record,headers) => json(res,201,record.payload,headers)
    )).catch(e => fail(res,e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/technicians/tracking-sessions') {
    try {
      requireScope(c,'read');
      const requestedTechnicianId=url.searchParams.get('technicianId');
      return sendWorkOrderRead(req,res,c,()=>store.listTechnicianTrackingSessions(c,{
        technicianId:requestedTechnicianId==='self'?c.userId:(requestedTechnicianId||undefined),
        limit:url.searchParams.get('limit')||undefined
      }));
    } catch(e) { return fail(res,e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/technicians/trail') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c,
      () => store.idempotentWrite(c, 'technician_trail_point', idempotencyKey(req), b, () => store.recordTechnicianTrailPoint(c, b)),
      (record, headers) => json(res, 201, record.payload, headers)
    )).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/technicians/trail') {
    try { requireScope(c, 'read'); } catch (e) { return fail(res, e); }
    return sendWorkOrderRead(req, res, c, () => store.listTechnicianTrail(c, {
      technicianId: url.searchParams.get('technicianId') || undefined,
      from: url.searchParams.get('from') || undefined,
      to: url.searchParams.get('to') || undefined,
      limit: url.searchParams.get('limit') || undefined,
      silentForbidden: true
    }));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/technicians/trail.geojson') {
    try { requireScope(c, 'read'); } catch (e) { return fail(res, e); }
    return sendWorkOrderRead(req, res, c, () => store.getTechnicianTrailGeoJSON(c, {
      technicianId: url.searchParams.get('technicianId') || undefined,
      from: url.searchParams.get('from') || undefined,
      to: url.searchParams.get('to') || undefined,
      limit: url.searchParams.get('limit') || undefined,
      silentForbidden: true
    }));
  }

  if (req.method === 'GET' && url.pathname === '/api/v1/governance/audit-chain') {
    try { requireScope(c, 'admin'); } catch (e) { return fail(res, e); }
    try {
      const result = verifyAuditChain(store.db, c.organizationId);
      return json(res, 200, { schemaVersion: 'opscore.audit-chain.v1', organizationId: c.organizationId, ...result });
    } catch (e) { return fail(res, e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/governance/domain-isolation') {
    try { requireScope(c, 'read'); } catch (e) { return fail(res, e); }
    try {
      return json(res, 200, store.getDomainIsolationPolicy(c));
    } catch (e) { return fail(res, e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/governance/domain-assert') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => {
      const claimed = b.fingerprint || req.headers['x-domain-fingerprint'] || null;
      c.domainFingerprint = claimed;
      return json(res, 200, store.assertDomainAccess(c, b.scope || null));
    }).catch(e => fail(res, e));
  }

  if (req.method === 'POST' && url.pathname === '/api/v1/geofences/assert-access') {
    try { requireScope(c, 'read'); } catch (e) { return fail(res, e); }
    return body(req).then(b => sendWorkOrderRead(req, res, c, () => store.assertGeoAccess(c, b.longitude, b.latitude, { enforceIfEmpty: Boolean(b.enforceIfEmpty) }))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/geofences/role-polygons') {
    try { requireScope(c, 'read'); } catch (e) { return fail(res, e); }
    try { return sendWorkOrderRead(req, res, c, () => store.listRoleIsolationPolygons(c)); } catch (e) { return fail(res, e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/circuits') {
    try { requireScope(c, 'admin'); } catch (e) { return fail(res, e); }
    try {
      const { GatewayCircuitBreaker } = require('./gateway-circuit-breaker');
      return json(res, 200, { schemaVersion: 'opscore.circuit-snapshot.v1', organizationId: c.organizationId, circuits: breaker.snapshot(c.organizationId), sectors: GatewayCircuitBreaker.sectors() });
    } catch (e) { return fail(res, e); }
  }

  if (req.method === 'GET' && url.pathname === '/api/v1/map/viewport') {
    try { requireScope(c, 'read'); } catch (e) { return fail(res, e); }
    try {
      const bounds = {
        west: url.searchParams.get('west'),
        south: url.searchParams.get('south'),
        east: url.searchParams.get('east'),
        north: url.searchParams.get('north'),
        limit: url.searchParams.get('limit')
      };
      const readViewport = () => sendWorkOrderRead(req, res, c, () => store.listMapViewport(c, {
        ...bounds,
        includeSpatialFeatures: signedWorkOrdersReadEnabled(req, process.env, signedContextProductionReadiness)
      }), { 'cache-control': 'no-store, private, max-age=0', 'pragma': 'no-cache' });
      const recordViewportAudit = () => store.recordMapViewportAccess(c, { limit: bounds.limit });
      // The signed read path is read-only. Persist the minimal audit event in its
      // own verified tenant transaction before executing the viewport SELECT.
      if (signedWorkOrdersReadEnabled(req, process.env, signedContextProductionReadiness)) {
        return runSignedWorkOrderWrite(req, res, c, recordViewportAudit, () => readViewport());
      }
      recordViewportAudit();
      return readViewport();
    } catch (e) { return fail(res, e); }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/work-orders') {
    const filters = {
      q: url.searchParams.get('q'),
      status: url.searchParams.get('status'),
      priority: url.searchParams.get('priority'),
      assignedTo: url.searchParams.get('assignedTo'),
      limit: url.searchParams.get('limit')
    };
    return sendWorkOrderRead(req, res, c, () => store.listWorkOrders(c, filters));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/work-orders/bulk') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => {
      const k = req.headers['idempotency-key'] || req.headers['x-idempotency-key'];
      const write = () => store.idempotentWrite(c, 'work_orders_bulk', k, b, () => store.bulkWorkOrders(c, b));
      if (!signedWorkOrdersWriteEnabled(req, process.env, signedContextProductionReadiness)) return json(res, 200, write().payload);
      return runSignedWorkOrderWrite(req, res, c, write, (record, headers) => json(res, 200, record.payload, headers));
    }).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/work-orders') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => {
      const write = () => store.createWorkOrder(c, b);
      if (!signedWorkOrdersWriteEnabled(req, process.env, signedContextProductionReadiness)) return json(res, 201, write());
      return runSignedWorkOrderWrite(req, res, c, write, (result, headers) => json(res, 201, result, headers));
    }).catch(e => fail(res, e));
  }
  const wcp = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/completion-package$/);
  if (wcp && req.method === 'GET')
    return sendWorkOrderRead(req, res, c, () => store.completionPackage(c, wcp[1]));
  const ep = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/evidence-package$/);
  if (ep && req.method === 'GET')
    return json(res, 200, store.evidencePackage(c, ep[1]));
  const wt = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/timeline$/);
  if (wt && req.method === 'GET')
    return sendWorkOrderRead(req, res, c, () => store.workOrderTimeline(c, wt[1]));
  const wh = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/handoff$/);
  if (wh && req.method === 'GET')
    return sendWorkOrderRead(req, res, c, () => store.workOrderHandoff(c, wh[1]));
  const wm = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)$/);
  if (wm && req.method === 'GET') {
    return sendWorkOrderRead(req, res, c, () => store.getWorkOrder(c, wm[1]));
  }
  if (wm && req.method === 'POST') {
    return json(res, 405, { error: { code: 'METHOD_NOT_ALLOWED', reasons: [{ code: 'METHOD_NOT_ALLOWED', severity: 'blocking' }] } });
  }
  if (wm && req.method === 'PATCH') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => {
      const write = () => store.idempotentWrite(c, 'work_order_update', idempotencyKey(req), {
        workOrderId: wm[1],
        body: b
      }, () => store.updateWorkOrder(c, wm[1], b));
      if (!signedWorkOrdersWriteEnabled(req, process.env, signedContextProductionReadiness)) return idemJson(res, write(), 200);
      return runSignedWorkOrderWrite(req, res, c, write, (record, headers) => idemJson(res, record, 200, headers));
    }).catch(e => fail(res, e));
  }
  const wr = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/operational-risk$/);
  if (wr && req.method === 'GET')
    return sendWorkOrderRead(req, res, c, () => store.workOrderOperationalRisk(c, wr[1]));
  const cm = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/comments$/);
  if (cm && req.method === 'GET')
    return sendWorkOrderRead(req, res, c, () => store.listComments(c, cm[1]));
  if (cm && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => {
      const write = () => store.idempotentWrite(c, 'work_order_comment', idempotencyKey(req), {
        workOrderId: cm[1],
        body: b.body
      }, () => store.addComment(c, cm[1], b.body));
      if (!signedWorkOrdersWriteEnabled(req, process.env, signedContextProductionReadiness)) return idemJson(res, write(), 201);
      return runSignedWorkOrderWrite(req, res, c, write, (record, headers) => idemJson(res, record, 201, headers));
    }).catch(e => fail(res, e));
  }
  const eu = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/evidence-uploads$/);
  if (eu && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req, 32000).then(b => {
      const write = () => store.idempotentWrite(c, 'evidence_upload_initiate', idempotencyKey(req), {
        workOrderId: eu[1],
        body: b
      }, () => store.initiateEvidenceUpload(c, {
        workOrderId: eu[1],
        ...b
      }));
      if (!signedWorkOrdersWriteEnabled(req, process.env, signedContextProductionReadiness)) return idemJson(res, write(), 201);
      return runSignedWorkOrderWrite(req, res, c, write, (record, headers) => idemJson(res, record, 201, headers));
    }).catch(e => fail(res, e));
  }
  const ec = url.pathname.match(/^\/api\/v1\/evidence-uploads\/([^/]+)\/chunks\/(\d+)$/);
  if (ec && req.method === 'PUT') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req, 800000).then(b => {
      const write = () => store.putEvidenceChunk(c, ec[1], ec[2], b.contentBase64);
      if (!signedWorkOrdersWriteEnabled(req, process.env, signedContextProductionReadiness)) return json(res, 200, write());
      return runSignedWorkOrderWrite(req, res, c, write, (result, headers) => json(res, 200, result, headers));
    }).catch(e => fail(res, e));
  }
  const ex = url.pathname.match(/^\/api\/v1\/evidence-uploads\/([^/]+)\/complete$/);
  if (ex && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    const write = () => store.completeEvidenceUpload(c, ex[1]);
    if (!signedWorkOrdersWriteEnabled(req, process.env, signedContextProductionReadiness)) return json(res, 201, write());
    return runSignedWorkOrderWrite(req, res, c, write, (result, headers) => json(res, 201, result, headers));
  }
  const am = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/attachments$/);
  if (am && req.method === 'GET')
    return sendWorkOrderRead(req, res, c, () => store.listAttachments(c, 'work_order', am[1]));
  if (am && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req, 8000000).then(b => {
      const write = () => store.idempotentWrite(c, 'work_order_evidence', idempotencyKey(req), {
        workOrderId: am[1],
        fileName: b.fileName,
        mediaType: b.mediaType,
        contentBase64: b.contentBase64
      }, () => store.storeAttachment(c, {
        workOrderId: am[1],
        ...b
      }));
      if (!signedWorkOrdersWriteEnabled(req, process.env, signedContextProductionReadiness)) return idemJson(res, write(), 201);
      return runSignedWorkOrderWrite(req, res, c, write, (record, headers) => idemJson(res, record, 201, headers));
    }).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/operational-codes') {
    try {
      // Barcode lookup exposes field assets and WMS stock. It is session-only;
      // read-scoped integration keys and customer portal tokens are not WMS principals.
      store.assertSectorSession(c);
      requireScope(c, 'read');
    } catch (e) { return fail(res, e); }
    const scanCode = url.searchParams.get('code');
    if (scanCode === null || !scanCode.trim() || scanCode.length > 128 || /[\u0000-\u001f\u007f]/.test(scanCode) || /^[a-z][a-z0-9+.-]*:/i.test(scanCode) || scanCode.startsWith('{') || scanCode.startsWith('[')) {
      return json(res, 422, { error: { code: 'OPERATIONAL_CODE_INVALID' } }, { 'cache-control': 'no-store' });
    }
    const supplyApi = new EnterpriseSupplyChain(store);
    const lookup = () => supplyApi.lookupOperationalCode(c, scanCode);
    if (signedAssetsReadEnabled(req, process.env, signedContextProductionReadiness)) {
      return runSignedWorkOrdersRead(req, res, c, lookup);
    }
    return json(res, 200, lookup(), { 'cache-control': 'no-store' });
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/assets') {
    try { requireScope(c, 'read'); } catch (e) { return fail(res, e); }
    if (signedAssetsReadEnabled(req, process.env, signedContextProductionReadiness)) {
      return runSignedWorkOrdersRead(req, res, c, () => store.listAssets(c));
    }
    return json(res, 200, store.listAssets(c));
  }
  const pm = url.pathname.match(/^\/api\/v1\/assets\/([^/]+)\/predictive-maintenance$/);
  if (pm && req.method === 'GET') {
    const c = requireCtx(req, res);
    if (!c) return;
    try { requireScope(c, 'read'); } catch (e) { return fail(res, e); }
    return (async () => {
      const options = {};
      if (signedSessionAutobindEnabled(process.env, signedContextProductionReadiness) && c.sessionId) {
        const { getPool } = require('./postgres-runtime');
        const { search } = require('./postgres-knowledge');
        const principal = { sessionId: c.sessionId, userId: c.userId, tenantId: c.organizationId };
        options.searchKnowledge = query => search(getPool(config), { organizationId: c.organizationId, query, limit: 6, principal });
      }
      const { buildPredictiveMaintenanceAssessment } = require('./predictive-maintenance');
      const out = await buildPredictiveMaintenanceAssessment(store, c, decodeURIComponent(pm[1]), options);
      return json(res, 200, out, { 'cache-control': 'no-store' });
    })().catch(e => fail(res, e));
  }
  const ai = url.pathname.match(/^\/api\/v1\/assets\/([^/]+)\/intelligence$/);
  if (ai && req.method === 'GET')
    return json(res, 200, store.getAssetIntelligence(c, ai[1]));
  const ae = url.pathname.match(/^\/api\/v1\/assets\/([^/]+)\/events$/);
  if (ae && req.method === 'POST') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c,
      () => store.recordAssetEvent(c, { ...b, assetId: ae[1] }),
      (result, headers) => json(res, 201, result, headers)
    )).catch(e => fail(res, e));
  }
  const ah=url.pathname.match(/^\/api\/v1\/assets\/([^/]+)\/health$/); if(ah && req.method==='GET'){const c=requireCtx(req,res);if(!c)return;try{requireScope(c,'read');return json(res,200,store.evaluateAssetHealth(c,ah[1]));}catch(e){return fail(res,e);}}
  if (req.method === 'POST' && url.pathname === '/api/v1/assets') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c,
      () => store.createAsset(c, b),
      (result, headers) => json(res, 201, result, headers)
    )).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/locations')
    return json(res, 200, store.listLocations(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/locations') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createLocation(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/activity')
    return json(res, 200, store.listActivity(c));
  if (req.method === 'GET' && url.pathname === '/api/v1/audit/verify')
    return json(res, 200, store.verifyAuditChain(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/approvals') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createApprovalRequest(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/approvals')
    return json(res, 200, store.listApprovalRequests(c, url.searchParams.get('status')));
  const apr = url.pathname.match(/^\/api\/v1\/approvals\/([^/]+)\/decide$/);
  if (apr && req.method === 'POST') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.decideApproval(c, apr[1], b))).catch(e => fail(res, e));
  }
  const de = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/dispatch-eligibility$/);
  if (de && req.method === 'GET')
    return json(res, 200, store.dispatchEligibility(c, de[1]));
  if (req.method === 'GET' && url.pathname === '/api/v1/operations/doctor') {
    try {
      if (![
          'owner',
          'admin'
        ].includes(c.role))
        throw new Error('FORBIDDEN');
      return json(res, 200, store.operationalDoctor(c));
    } catch (e) {
      return fail(res, e);
    }
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/admin/migration-preflight') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return json(res, 200, store.releaseMigrationPreflight(c));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/audit')
    return json(res, 200, store.auditLog(c, {
      action: url.searchParams.get('action'),
      resourceType: url.searchParams.get('resourceType'),
      actorUserId: url.searchParams.get('actorUserId'),
      resourceId: url.searchParams.get('resourceId'),
      from: url.searchParams.get('from'),
      to: url.searchParams.get('to')
    }));
  if (req.method === 'GET' && url.pathname === '/api/v1/operational-jobs') return json(res,200,store.listOperationalJobs(c,url.searchParams.get('queue'),url.searchParams.get('status'),url.searchParams.get('limit')));
  if (req.method === 'POST' && url.pathname === '/api/v1/operational-jobs'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>json(res,201,store.enqueueOperationalJob(c,b))).catch(e=>fail(res,e));}
  const oj=url.pathname.match(/^\/api\/v1\/operational-jobs\/([^/]+)$/); if(oj&&req.method==='GET') return json(res,200,store.getOperationalJob(c,oj[1]));
  if(req.method==='GET'&&url.pathname==='/api/v1/service-lines')return json(res,200,store.listServiceLines(c));
  if(req.method==='POST'&&url.pathname==='/api/v1/service-lines'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'service_line_create',idempotencyKey(req),b,()=>store.createServiceLine(c,b)),201)).catch(e=>fail(res,e));}
  const csl=url.pathname.match(/^\/api\/v1\/customers\/([^/]+)\/service-line$/);
  if(csl&&req.method==='GET')return sendWorkOrderRead(req,res,c,()=>store.getCustomerServiceLine(c,csl[1]));
  if(csl&&req.method==='POST'){
    try{requireScope(c,'write')}catch(e){return fail(res,e)}
    return body(req).then(b=>runSignedRouteWrite(
      req,res,c,
      ()=>store.idempotentWrite(c,'customer_service_line_assign',idempotencyKey(req),{customerId:csl[1],lineId:b.lineId},()=>store.assignCustomerServiceLine(c,csl[1],b.lineId)),
      (record,headers)=>idemJson(res,record,200,headers)
    )).catch(e=>fail(res,e));
  }
  if(req.method==='POST'&&url.pathname==='/api/v1/service-line-migrations/preflight'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'service_line_migration_preflight',idempotencyKey(req),{customerId:b.customerId,toLineId:b.toLineId},()=>store.preflightLineMigration(c,b.customerId,b.toLineId)),201)).catch(e=>fail(res,e));}
  const lm=url.pathname.match(/^\/api\/v1\/service-line-migrations\/([^/]+)$/); if(lm&&req.method==='GET')return json(res,200,store.getLineMigration(c,lm[1])); if(lm&&req.method==='POST'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return idemJson(res,store.idempotentWrite(c,'service_line_migration_execute',idempotencyKey(req),{migrationId:lm[1]},()=>store.executeLineMigration(c,lm[1])),200);}
  const lmr=url.pathname.match(/^\/api\/v1\/service-line-migrations\/([^/]+)\/rollback$/); if(lmr&&req.method==='POST'){try{requireScope(c,'admin')}catch(e){return fail(res,e)}return idemJson(res,store.idempotentWrite(c,'service_line_migration_rollback',idempotencyKey(req),{migrationId:lmr[1]},()=>store.rollbackLineMigration(c,lmr[1])),200);}
  const lmu=url.pathname.match(/^\/api\/v1\/service-line-migrations\/([^/]+)\/unreachable$/); if(lmu&&req.method==='POST'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'service_line_migration_unreachable',idempotencyKey(req),{migrationId:lmu[1],reasonCode:b.reasonCode||b.reason,detail:b.detail},()=>store.markLineMigrationUnreachable(c,lmu[1],b)),200)).catch(e=>fail(res,e));}
  if(req.method==='POST'&&url.pathname==='/api/v1/operations/closure-sheets/compile'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'closure_sheet_compile',idempotencyKey(req),b,()=>store.compileClosureSheet(c,b)),201)).catch(e=>fail(res,e));}
  if(req.method==='GET'&&url.pathname==='/api/v1/operations/closure-sheets/verify'){try{requireScope(c,'read')}catch(e){return fail(res,e)}const date=url.searchParams.get('date')||new Date().toISOString().slice(0,10);const tech=url.searchParams.get('technicianId');try{return json(res,200,store.verifyClosureSheet(c,date,tech))}catch(e){return fail(res,e)}}
  if(req.method==='GET'&&url.pathname==='/api/v1/operations/closure-sheets/latest'){try{requireScope(c,'read')}catch(e){return fail(res,e)}const date=url.searchParams.get('date')||new Date().toISOString().slice(0,10);const tech=url.searchParams.get('technicianId');try{return json(res,200,store.getClosureSheet(c,date,tech));}catch(e){return fail(res,e)}}
  if(req.method==='POST'&&url.pathname==='/api/v1/operations/dependencies'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'operational_dependency_add',idempotencyKey(req),b,()=>store.addOperationalDependency(c,b)),201)).catch(e=>fail(res,e));}
  if(req.method==='GET'&&url.pathname==='/api/v1/operations/deadlocks'){try{requireScope(c,'read')}catch(e){return fail(res,e)}return json(res,200,store.analyzeOperationalDeadlocks(c,{workOrderId:url.searchParams.get('workOrderId')||undefined}));}
  if(req.method==='POST'&&url.pathname==='/api/v1/operations/deadlocks/resolve'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'operational_deadlock_resolve',idempotencyKey(req),b,()=>store.resolveOperationalDeadlocks(c,b)),200)).catch(e=>fail(res,e));}
  if(req.method==='GET'&&url.pathname==='/api/v1/system/parity-heartbeat'){try{requireScope(c,'read')}catch(e){return fail(res,e)}return json(res,200,store.bootstrapParityHeartbeat(c,{persist:false}));}
  if(req.method==='POST'&&url.pathname==='/api/v1/security/tenant-field/protect'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'tenant_field_protect',idempotencyKey(req),b,()=>store.protectTenantField(c,b)),200)).catch(e=>fail(res,e));}
  if(req.method==='POST'&&url.pathname==='/api/v1/security/tenant-field/reveal'){try{requireScope(c,'admin')}catch(e){return fail(res,e)}return body(req).then(b=>json(res,200,store.revealTenantField(c,b))).catch(e=>fail(res,e));}
  if(req.method==='GET'&&url.pathname==='/api/v1/operations/closure-sheets/chunked-preview'){try{requireScope(c,'read')}catch(e){return fail(res,e)}return json(res,200,store.chunkedClosureSheetPreview(c,{date:url.searchParams.get('date'),chunkSize:url.searchParams.get('chunkSize'),maxItems:url.searchParams.get('maxItems')}));}
  if(req.method==='POST'&&url.pathname==='/api/v1/geofences'){
    try{requireScope(c,'write')}catch(e){return fail(res,e)}
    return body(req).then(b=>runSignedRouteWrite(
      req,res,c,
      ()=>store.idempotentWrite(c,'geofence_create',idempotencyKey(req),b,()=>store.createGeofence(c,b)),
      (record,headers)=>idemJson(res,record,201,headers)
    )).catch(e=>fail(res,e));
  }
   const gta=url.pathname.match(/^\/api\/v1\/geofences\/([^/]+)\/technicians$/);
   if(gta&&req.method==='POST'){
     const c=requireCtx(req,res);if(!c)return;
     try{requireScope(c,'write')}catch(e){return fail(res,e)}
     return body(req).then(b=>runSignedRouteWrite(
       req,res,c,
       ()=>store.idempotentWrite(c,'geofence_technician_assign',idempotencyKey(req),{...b,geofenceId:gta[1]},()=>store.assignTechnicianToGeofence(c,{...b,geofenceId:gta[1]})),
       (record,headers)=>idemJson(res,record,200,headers)
     )).catch(e=>fail(res,e));
   }
   const gtl=url.pathname.match(/^\/api\/v1\/technicians\/([^/]+)\/geofences$/);
   if(gtl&&req.method==='GET'){
     const c=requireCtx(req,res);if(!c)return;
     try{requireScope(c,'read');return sendWorkOrderRead(req,res,c,()=>store.listTechnicianGeofences(c,gtl[1]));}
     catch(e){return fail(res,e)}
   }
   if(req.method==='POST'&&url.pathname==='/api/v1/security/signature-chain/seal'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'signature_chain_seal',idempotencyKey(req),b,()=>store.sealSignatureChain(c,b)),200)).catch(e=>fail(res,e));}

  if(req.method==='GET'&&url.pathname==='/api/v1/geofences'){
    try{requireScope(c,'read')}catch(e){return fail(res,e)}
    if(url.searchParams.get('view')==='transitions')return sendWorkOrderRead(req,res,c,()=>store.listGeofenceTransitionEvents(c,{geofenceId:url.searchParams.get('geofenceId'),subjectId:url.searchParams.get('subjectId'),limit:url.searchParams.get('limit')}));
    return sendWorkOrderRead(req,res,c,()=>store.listGeofences(c));
  }
  const fdf=url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/field-duration-forecast$/);
  if(fdf&&req.method==='GET'){try{requireScope(c,'read');return json(res,200,store.predictFieldDuration(c,fdf[1],{limit:url.searchParams.get('limit')}));}catch(e){return fail(res,e)}}
  if(req.method==='POST'&&url.pathname==='/api/v1/geofences/dynamic-events'){
    try{requireScope(c,'write')}catch(e){return fail(res,e)}
    return body(req).then(b=>runSignedRouteWrite(
      req,res,c,
      ()=>{const observation=b.transitionObservation===true,operation=observation?'geofence_observation':'geofence_dynamic_event',key=idempotencyKey(req)||(observation?String(b.eventId||b.sourceEventId||''):null);return store.idempotentWrite(c,operation,key,b,()=>observation?store.recordGeofenceObservation(c,b):store.recordDynamicGeofenceEvent(c,b));},
      (record,headers)=>idemJson(res,record,201,headers)
    )).catch(e=>fail(res,e));
  }
  if(req.method==='POST'&&url.pathname==='/api/v1/geofences/dynamic-evaluate'){try{requireScope(c,'read')}catch(e){return fail(res,e)}return body(req).then(b=>sendWorkOrderRead(req,res,c,()=>store.evaluateDynamicGeofence(c,b))).catch(e=>fail(res,e));}
  const fsc=url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/signoff-assurance\/challenge$/);
  if(fsc&&req.method==='POST'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>json(res,201,store.issueFieldSignoffChallenge(c,{workOrderId:fsc[1],documentSha256:b.documentSha256}))).catch(e=>fail(res,e));}
  const fscDone=url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/signoff-assurance\/complete$/);
  if(fscDone&&req.method==='POST'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'field_signoff_assurance_complete',idempotencyKey(req),{...b,workOrderId:fscDone[1]},()=>store.consumeFieldSignoffChallenge(c,{...b,workOrderId:fscDone[1]})),201)).catch(e=>fail(res,e));}
  const fsig=url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/signoff-assurance$/);
  if(fsig&&req.method==='POST'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>{const mode=String(b.assuranceMode||'none');if(['os_local_biometric_gate','device_pin_gate'].includes(mode)){if(!b.challengeId||!b.challenge)throw new Error('SIGNOFF_CHALLENGE_REQUIRED');return idemJson(res,store.idempotentWrite(c,'field_signoff_assurance_complete',idempotencyKey(req),{...b,workOrderId:fsig[1]},()=>store.consumeFieldSignoffChallenge(c,{...b,workOrderId:fsig[1]})),201);}return idemJson(res,store.idempotentWrite(c,'field_signoff_assurance',idempotencyKey(req),{...b,workOrderId:fsig[1]},()=>store.recordFieldSignoffAssurance(c,{...b,workOrderId:fsig[1]})),201)}).catch(e=>fail(res,e));}
  const fb=url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/field-invoice$/);
  if(fb&&req.method==='POST'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'field_invoice',idempotencyKey(req),{...b,workOrderId:fb[1]},()=>store.createFieldInvoiceFromWork(c,{...b,workOrderId:fb[1]})),201)).catch(e=>fail(res,e));}
  if(req.method==='GET'&&url.pathname==='/api/v1/field/live-snapshot'){try{requireScope(c,'read');return sendWorkOrderRead(req,res,c,()=>store.liveFieldOperationsSnapshot(c));}catch(e){return fail(res,e)}}
  if(req.method==='POST'&&url.pathname==='/api/v1/geofences/evaluate'){
    try{requireScope(c,'read')}catch(e){return fail(res,e)}
    return body(req).then(b=>sendWorkOrderRead(req,res,c,()=>store.evaluateGeofences(c,b))).catch(e=>fail(res,e));
  }
  if(req.method==='GET'&&url.pathname==='/api/v1/security/signature-chain/levels'){try{requireScope(c,'read')}catch(e){return fail(res,e)}return json(res,200,{schemaVersion:'opscore.signature-chain-policy.v1',levels:[{level:1,minimumRole:'member'},{level:2,minimumRole:'manager'},{level:3,minimumRole:'admin'}]});}
  if(req.method==='GET'&&url.pathname==='/api/v1/security/gateway-circuit'){try{requireScope(c,'read')}catch(e){return fail(res,e)}return json(res,200,store.gatewayCircuitSnapshot(c));}
  if(req.method==='POST'&&url.pathname==='/api/v1/security/privacy-purge'){try{requireScope(c,'admin')}catch(e){return fail(res,e)}return body(req).then(b=>runSignedRouteWrite(req,res,c,()=>store.idempotentWrite(c,'privacy_purge',idempotencyKey(req),b,()=>store.runPrivacyPurge(c,b)),(record,headers)=>idemJson(res,record,200,headers))).catch(e=>fail(res,e));}
  if(req.method==='POST'&&url.pathname==='/api/v1/security/signature-chain'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'signature_chain_append',idempotencyKey(req),b,()=>store.appendSignatureChain(c,b)),201)).catch(e=>fail(res,e));}
  if(req.method==='POST'&&url.pathname==='/api/v1/security/signature-chain/verify'){try{requireScope(c,'read')}catch(e){return fail(res,e)}return body(req).then(b=>json(res,200,store.verifySignatureChain(c,b))).catch(e=>fail(res,e));}
  if(req.method==='GET'&&url.pathname==='/api/v1/billing/providers'){try{requireScope(c,'read')}catch(e){return fail(res,e)}return json(res,200,store.listBillingProviders(c));}
  if(req.method==='POST'&&url.pathname==='/api/v1/billing/providers'){try{requireScope(c,'admin')}catch(e){return fail(res,e)}return body(req).then(b=>idemJson(res,store.idempotentWrite(c,'billing_provider_register',idempotencyKey(req),b,()=>store.registerBillingProvider(c,b)),201)).catch(e=>fail(res,e));}
  if(req.method==='POST'&&url.pathname==='/api/v1/billing/reconcile-provider'){try{requireScope(c,'write')}catch(e){return fail(res,e)}return body(req).then(b=>store.reconcileViaBillingProvider(c,{...b,idempotencyKey:idempotencyKey(req)}).then(out=>json(res,200,out))).catch(e=>fail(res,e));}
  if(req.method==='GET'&&url.pathname==='/api/v1/reconciliation/latest')return json(res,200,store.latestReconciliation(c));
if(req.method==='POST'&&url.pathname==='/api/v1/reconciliation/run'){try{requireScope(c,'write')}catch(e){return fail(res,e)}const provider=url.searchParams.get('provider')||'local';if(provider==='stripe')return store.idempotentAsyncWrite(c,'commercial_reconciliation_stripe',idempotencyKey(req),{provider},()=>store.reconcileCommercialStripe(c,{})).then(out=>idemJson(res,out,200)).catch(e=>fail(res,e));return idemJson(res,store.idempotentWrite(c,'commercial_reconciliation',idempotencyKey(req),{provider},()=>store.reconcileCommercial(c,{provider})),200);}
  if (req.method === 'GET' && url.pathname === '/api/v1/notifications') {
    try { requireScope(c, 'read'); } catch (scopeError) { return fail(res, scopeError); }
    return json(res, 200, store.notifications(c), { 'cache-control': 'no-store', pragma: 'no-cache' });
  }
  const nr = url.pathname.match(/^\/api\/v1\/notifications\/([^/]+)\/read$/);
  if (nr && req.method === 'POST') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return json(res, 200, store.markNotificationRead(c, nr[1]));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/webhooks')
    return json(res, 200, store.listWebhooks(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/webhooks') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createWebhook(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/webhook-deliveries')
    return json(res, 200, store.webhookDeliveries(c));
  if (req.method === 'GET' && url.pathname === '/api/v1/webhook-deliveries/health') {
    try {
      try { requireScope(c, 'admin'); } catch (scopeError) { return fail(res, scopeError); }
      const dlqSession = signedSessionCtx(req);
      if (!dlqSession || store.db?.engine !== 'postgres') {
        throw new Error('WEBHOOK_DLQ_SIGNED_SESSION_REQUIRED');
      }
      const { assertAdmin } = require('./webhook-dlq-replay');
      assertAdmin({ id: dlqSession.userId, role: dlqSession.role });
      const { getPool, withSignedTenantClient } = require('./postgres-runtime');
      const { evaluateHealth } = require('../scripts/webhook-dlq-alerts');
      return withSignedTenantClient(
        getPool(config),
        { sessionId: dlqSession.sessionId, userId: dlqSession.userId, tenantId: dlqSession.organizationId },
        async client => {
          const metrics = await client.query(
            "SELECT " +
            "count(*) FILTER (WHERE status='delivered' AND created_at >= now() - interval '1 hour')::int AS delivered, " +
            "count(*) FILTER (WHERE status='failed' AND created_at >= now() - interval '1 hour')::int AS failed, " +
            "count(*) FILTER (WHERE status='dead_letter')::int AS dlq_backlog, " +
            "count(*) FILTER (WHERE status='processing' AND lease_until < now())::int AS expired_leases " +
            "FROM public.webhook_deliveries WHERE organization_id=$1",
            [dlqSession.organizationId]
          );
          const row = metrics.rows?.[0] || {};
          const health = evaluateHealth({
            delivered: Number(row.delivered || 0),
            failed: Number(row.failed || 0),
            dlqBacklog: Number(row.dlq_backlog || 0),
            expiredLeases: Number(row.expired_leases || 0)
          });
          return json(res, health.status === 'critical' ? 503 : 200, {
            schemaVersion: 'opscore.webhook-delivery-health.v1',
            organizationId: dlqSession.organizationId,
            window: '1h',
            ...health
          }, { 'cache-control': 'no-store' });
        }
      ).catch(e => fail(res, e));
    } catch (e) {
      return fail(res, e);
    }
  }
  const webhookReplay = url.pathname.match(/^\/api\/v1\/webhook-deliveries\/([^/]+)\/replay$/);
  if (req.method === 'POST' && webhookReplay) {
    try {
      // Session-only principal resolution keeps API-key authentication out of the
      // replay/audit dataflow entirely, rather than relying on a downstream deny check.
      // Member/plain-session denials are recorded as admin-scope authorization
      // decisions (fail-closed, audited) before the engine check, without going
      // through requireScope so API-key principals never enter this dataflow.
      try {
        store.recordAuthorizationDecision(c, {
          action: 'api_scope:admin',
          resourceType: 'api',
          resourceId: 'admin',
          decision: 'deny',
          reasonCode: 'SESSION_ROLE_FORBIDDEN'
        });
      } catch (auditError) { return fail(res, new Error('AUTHZ_EVIDENCE_REQUIRED')); }
      const dlqSession = signedSessionCtx(req);
      if (!dlqSession || store.db?.engine !== 'postgres') {
        throw new Error('WEBHOOK_DLQ_SIGNED_SESSION_REQUIRED');
      }
      const { assertAdmin, replayDeadLetter } = require('./webhook-dlq-replay');
      assertAdmin({ id: dlqSession.userId, role: dlqSession.role });
      const { getPool, withSignedTenantClient } = require('./postgres-runtime');
      return body(req).then(async b => {
        const result = await withSignedTenantClient(
          getPool(config),
          { sessionId: dlqSession.sessionId, userId: dlqSession.userId, tenantId: dlqSession.organizationId },
          client => replayDeadLetter({
            client,
            actor: { id: dlqSession.userId, role: dlqSession.role },
            organizationId: dlqSession.organizationId,
            deliveryId: decodeURIComponent(webhookReplay[1]),
            reason: b.reason
          })
        );
        return json(res, 200, result);
      }).catch(e => fail(res, e));
    } catch (e) {
      return fail(res, e);
    }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/webhook-deliveries/deliver') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => store.deliverWebhook(c, b.deliveryId)).then(x => json(res, 200, x)).catch(e => fail(res, e));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/hierarchy')
    return json(res, 200, store.hierarchy(c));
  if (req.method === 'POST' && url.pathname === '/api/v1/hierarchy/units') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.createOrgUnit(c, b))).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/hierarchy/memberships') {
    try {
      requireScope(c, 'admin');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.assignUserToUnit(c, b))).catch(e => fail(res, e));
  }
  const mr = url.pathname.match(/^\/api\/v1\/memberships\/([^/]+)$/);
  if (mr && req.method === 'PATCH') {
    try { requireScope(c, 'admin'); } catch (e) { return fail(res, e); }
    return body(req).then(b => json(res, 200, store.updateMembershipRole(c, mr[1], b.role))).catch(e => fail(res,e));
  }
  if (mr && req.method === 'DELETE') {
    try { requireScope(c, 'admin'); } catch (e) { return fail(res, e); }
    try { return json(res, 200, store.removeMembership(c, mr[1])); } catch(e) { return fail(res,e); }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/import/customers/dry-run') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 200, store.validateCustomerImportDryRun(c, b.rows ?? b))).catch(e => fail(res, e));
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/import/customers.json') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req).then(b => json(res, 201, store.importCustomersJSON(c, b))).catch(e => fail(res, e));
  }
  const cur = url.pathname.match(/^\/api\/v1\/customers\/([^/]+)$/);
  if (cur && req.method === 'PATCH') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c, () => store.updateCustomer(c, cur[1], b),
      (result, headers) => json(res, 200, result, headers)
    )).catch(e => fail(res, e));
  }
  const sir = url.pathname.match(/^\/api\/v1\/sites\/([^/]+)$/);
  if (sir && req.method === 'PATCH') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c, () => store.updateSite(c, sir[1], b),
      (result, headers) => json(res, 200, result, headers)
    )).catch(e => fail(res, e));
  }
  const asr = url.pathname.match(/^\/api\/v1\/assets\/([^/]+)$/);
  if (asr && req.method === 'PATCH') {
    try { requireScope(c, 'write'); } catch (e) { return fail(res, e); }
    return body(req).then(b => runSignedRouteWrite(
      req, res, c, () => store.updateAsset(c, asr[1], b),
      (result, headers) => json(res, 200, result, headers)
    )).catch(e => fail(res, e));
  }
  const ar = url.pathname.match(/^\/api\/v1\/attachments\/([^/]+)$/);
  if (ar && req.method === 'GET') {
    try {
      const a = store.readAttachment(c, ar[1]);
      return sendAttachment(res, a);
    } catch (e) {
      return fail(res, e);
    }
  }
  if (req.method === 'POST' && url.pathname === '/api/v1/import/customers') {
    try {
      requireScope(c, 'write');
    } catch (e) {
      return fail(res, e);
    }
    return body(req, config.maxCsvBodyBytes).then(b => json(res, 201, store.importCustomers(c, String(b.csv || '')))).catch(e => fail(res, e));
  }
  const ftr = url.pathname.match(/^\/api\/v1\/work-orders\/([^/]+)\/first-time-right$/);
  if (ftr && req.method === 'GET') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'read'); return sendWorkOrderRead(req,res,c,()=>store.firstTimeRightAssessment(c,ftr[1])); }
  if (ftr && req.method === 'POST') { const c=requireCtx(req,res); if(!c)return; requireScope(c,'write'); return json(res,200,store.recordFirstTimeRightCheck(c,ftr[1])); }
  if (req.method === 'GET' && url.pathname === '/api/v1/export/organization.json') {
    try {
      requireScope(c, 'read');
    } catch (e) {
      return fail(res, e);
    }
    const payload = store.exportOrganizationSnapshot(c, config.maxExportRows);
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': 'attachment; filename="organization-export.json"',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'"
    });
    return res.end(JSON.stringify(payload, null, 2));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/export/customers.csv') {
    requireScope(c, 'read');
    res.writeHead(200, {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="customers.csv"',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'"
    });
    return res.end(store.exportCustomers(c, config.maxExportRows));
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/export/work-orders.csv') {
    requireScope(c, 'read');
    res.writeHead(200, {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="work-orders.csv"',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'"
    });
    return res.end(store.exportWorkOrders(c, config.maxExportRows));
  }
  if (url.pathname.startsWith('/api/'))
    return json(res, 404, { error: { code: 'NOT_FOUND' } });
  const safe = path.normalize(url.pathname || '/').replace(/^([.][.][/\\])+/, '');
  let file = path.join(webRoot, safe === '/' ? 'index.html' : safe);
  if (!file.startsWith(webRoot))
    return json(res, 400, { error: { code: 'BAD_PATH' } });
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory())
    file = path.join(webRoot, 'index.html');
  sendFile(res, file, false);
}
const productionGate = config.nodeEnv === 'production'
  ? evaluateProductionGate(config, process.env, productionSafetyGate)
  : { blocked: false, mode: 'development', reasonCode: null };
if (productionGate.blocked) warn('production_traffic_held', { reasonCode: productionGate.reasonCode });
const server = http.createServer({ maxHeaderSize: config.httpMaxHeaders * 1024 }, (req, res) => runWithRequest(() => {
  const started = process.hrtime.bigint();
  const originalEnd = res.end.bind(res);
  let recorded = false;
  res.end = (chunk, encoding, cb) => {
    if (!recorded) {
      recorded = true;
      try {
        if (!productionGate.blocked) {
          const ms = Number(process.hrtime.bigint() - started) / 1000000;
          store.recordRuntimeRequest(req.method || 'UNKNOWN', String((req.url || '').split('?')[0]), res.statusCode || 0, ms);
          if (Date.now()-lastOtelExport>=60000 && (process.env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT || process.env.OTEL_EXPORTER_OTLP_ENDPOINT)) { lastOtelExport=Date.now(); exportOtlp(store.runtimeObservability({role:'admin'})).catch(e=>warn('otlp_export_failed',{error:e})); }
        }
      } catch (metricsError) {
        warn('runtime_metrics_persistence_degraded', { error: metricsError });
      }
    }
    return originalEnd(chunk, encoding, cb);
  };
  if (productionGate.blocked
      && !isReadOnlyProductionVerificationRequest(req)
      && !isAuthorizedProductionCandidateProbeRequest(req, process.env, signedContextProductionReadiness)
      && !isAuthorizedProductionCandidateDatabaseIdentityRequest(req, process.env, signedContextProductionReadiness)
      && !isAuthorizedProductionCandidateRouteAcceptanceProbeRequest(req, process.env, signedContextProductionReadiness)) {
    const method = String(req && req.method || '').trim().toUpperCase();
    const pathname = String(req && req.url || '/').split('?')[0];
    const candidateRoute = ['read', 'write'].some(operation =>
      isSignedTenantContextRouteDefinition(method, pathname, operation)
    );
    const denial = candidateRoute
      ? candidateProbeBoundaryDenialReason(req, process.env, signedContextProductionReadiness)
      : null;
    const holdHeaders = {
      'retry-after': '60',
      ...(denial ? { 'x-opscore-candidate-guc-tamper': 'denied:' + denial } : {})
    };
    return json(res, 503, {
      schemaVersion: 'opscore.production-hold-response.v1',
      status: 'MAINTENANCE',
      error: { code: productionGate.reasonCode },
      note: 'Operational traffic is disabled while Production release evidence is not verified. Read-only deployment and release verification endpoints remain available.',
      ...(denial ? { candidateProbeDenial: denial } : {})
    }, holdHeaders);
  }
  const csrfDenial = csrfCookieOriginDenial(req, config.publicOrigin);
  if (csrfDenial) {
    return json(res, 403, { error: { code: csrfDenial } }, {
      'cache-control': 'no-store',
      'pragma': 'no-cache',
      'vary': 'Origin'
    });
  }
  try {
    const r = route(req, res);
    if (r?.catch)
      r.catch(e => {
        console.error('http.request.failed', {
          method: String(req.method || 'UNKNOWN').slice(0, 12),
          path: String((req.url || '').split('?')[0]).slice(0, 160),
          code: String(e?.message || 'UNKNOWN').split(':')[0].slice(0, 120)
        });
        fail(res, e);
      });
  } catch (e) {
    console.error('http.request.failed', {
      method: String(req.method || 'UNKNOWN').slice(0, 12),
      path: String((req.url || '').split('?')[0]).slice(0, 160),
      code: String(e?.message || 'UNKNOWN').split(':')[0].slice(0, 120)
    });
    fail(res, e);
  }
}, req, res));
server.requestTimeout = config.httpRequestTimeoutMs;
server.headersTimeout = config.httpHeadersTimeoutMs;
server.keepAliveTimeout = config.httpKeepAliveTimeoutMs;
server.on('clientError', (err, socket) => {
  if (!socket.writable) return;
  socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
});
server.listen(config.port, config.host, () => info('server_started', { message: `OpsCore Starter: http://${ config.host }:${ config.port }`, url: `http://${ config.host }:${ config.port }` }));
let shuttingDown = false;
function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  info('server_shutdown_started', { signal });
  // Stop accepting new work first; close the database only after in-flight HTTP
  // handlers have drained, preventing partial writes during deployment restarts.
  server.close(() => {
    Promise.resolve()
      .then(async () => {
        try { db.close(); } catch (_) { /* ignore */ }
      })
      .finally(() => process.exit(0));
  });
}
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

function operationsCockpitPayload(store, ctx, url) {
  const cockpit = store.operationsCockpit(ctx, url.searchParams.get('date'));
  if (url.searchParams.get('includeFinancialPortfolio') !== 'true') return cockpit;
  const filters = Object.fromEntries(['customerId', 'siteId', 'status', 'from', 'to', 'limit']
    .filter(key => url.searchParams.has(key))
    .map(key => [key, key === 'limit' ? Number(url.searchParams.get(key)) : url.searchParams.get(key)]));
  return { ...cockpit, financialPortfolio: store.financialPortfolioReport(ctx, filters) };
}
