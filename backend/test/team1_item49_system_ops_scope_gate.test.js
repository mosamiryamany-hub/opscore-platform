'use strict';
// Item 49 — system operations must not escape tenant bounds.
//
// This gate is source-derived: it regenerates the route inventory from
// backend/src/server.js on every run, so a newly added system/ops route cannot
// ship unclassified. It never edits the committed inventory; instead it asserts
// that the committed evidence inventory is a subset of the source (no fabricated
// routes) and reports additions that need the 68-route manifest rebind.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const BACKEND_ROOT = path.join(__dirname, '..');
const COMMITTED_INVENTORY = path.join(BACKEND_ROOT, 'docs', 'API_INVENTORY.json');
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Prefixes that expose platform-wide or administrative behaviour rather than a
// single tenant's data. They may never be reachable without authentication, and
// their mutating verbs must declare write or admin scope.
const SYSTEM_PREFIXES = ['/api/v1/admin', '/api/v1/system', '/api/v1/platform', '/api/v1/maintenance', '/api/v1/webhook-deliveries'];

function sourceInventory() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-item49-'));
  const target = path.join(directory, 'API_INVENTORY.json');
  execFileSync(process.execPath, [path.join(BACKEND_ROOT, 'scripts', 'api-inventory.js')], {
    cwd: BACKEND_ROOT,
    env: { ...process.env, OPSC_API_INVENTORY_PATH: target },
    stdio: 'pipe'
  });
  const parsed = JSON.parse(fs.readFileSync(target, 'utf8'));
  fs.rmSync(directory, { recursive: true, force: true });
  return parsed;
}

const inventory = sourceInventory();
const committed = JSON.parse(fs.readFileSync(COMMITTED_INVENTORY, 'utf8'));
const key = (row) => String(row.method).toUpperCase() + ' ' + row.route;
const systemRoutes = inventory.routes.filter((row) => SYSTEM_PREFIXES.some((prefix) => String(row.route).startsWith(prefix)));
const looksLikeSystem = (row) => /(^|[\/_-])(admin|system|platform|internal|superuser|maintenance|ops)([\/_-]|$)/i.test(String(row.route).replace(/^\/api\/v1\//, ''));

test('item49: no system or platform route is reachable without authentication', () => {
  assert.ok(inventory.routes.length > 300, 'source route inventory looks truncated: ' + inventory.routes.length);
  for (const row of inventory.routes) {
    if (!looksLikeSystem(row)) continue;
    assert.notEqual(row.auth, 'public', row.method + ' ' + row.route + ' is a system route classified public');
  }
});

test('item49: system operations outside the tenant prefix are all enumerated here', () => {
  // Keeps the gate honest: if the regexp stops matching, the count drops and the
  // assertion below fails instead of silently passing an empty set.
  assert.ok(systemRoutes.length >= 15, 'expected the documented system/ops route set, measured ' + systemRoutes.length);
  assert.ok(systemRoutes.some((row) => row.route.startsWith('/api/v1/admin/')), 'admin routes missing from the source inventory');
  assert.ok(systemRoutes.some((row) => row.route.startsWith('/api/v1/platform/')), 'platform routes missing from the source inventory');
});

// POST routes that only compute over the request body and persist nothing keep
// read scope on purpose. Each entry is reviewed code, not an escape hatch: the
// route must stay a pure read of tenant data.
const COMPUTE_ONLY_POST = new Set([
  // backend/src/server.js: store.matchPlatformSkills(c, b) — deterministic match, no write.
  'POST /api/v1/platform/skills/match'
]);

test('item49: mutating system operations declare write or admin scope', () => {
  const violations = systemRoutes
    .filter((row) => MUTATING.has(String(row.method).toUpperCase()))
    .filter((row) => !['write', 'admin'].includes(row.scope))
    .filter((row) => !COMPUTE_ONLY_POST.has(`${String(row.method).toUpperCase()} ${row.route}`))
    .map((row) => `${row.method} ${row.route} scope=${row.scope}`);
  assert.deepEqual(violations, [], 'mutating system routes without write/admin scope: ' + violations.join(', '));
});

test('item49: every route carries an authentication classification', () => {
  const allowed = new Set(['public', 'public/scoped', 'required', 'customer-cookie']);
  const unknown = inventory.routes.filter((row) => !allowed.has(row.auth)).map(key);
  assert.deepEqual(unknown, [], 'routes with an unknown authentication class: ' + unknown.join(', '));
});

test('item49: the committed evidence inventory contains no route absent from source', () => {
  const sourceKeys = new Set(inventory.routes.map(key));
  const fabricated = committed.routes.map(key).filter((entry) => !sourceKeys.has(entry));
  assert.deepEqual(fabricated, [], 'committed inventory rows with no source route: ' + fabricated.join(', '));
});

test('item49: route additions since the bound evidence are reported, not silently accepted', () => {
  const committedKeys = new Set(committed.routes.map(key));
  const added = inventory.routes.map(key).filter((entry) => !committedKeys.has(entry));
  // Baseline accepted at the time of this gate: the additions must be the ones
  // already reviewed in docs/closure/team-1/. A new addition fails here so the
  // 68-route manifest rebind is never skipped without notice.
  const REVIEWED = new Set([
    'GET /api/v1/auth/oidc/callback',
    'GET /api/v1/auth/oidc/config',
    'GET /api/v1/auth/oidc/start',
    'POST /api/v1/contact-center/conversations/([A-Za-z0-9_-]+)/customer-link',
    'GET /api/v1/contact-center/conversations/([A-Za-z0-9_-]+)/customer-profile',
    'GET /api/v1/contact-center/handoffs/([A-Za-z0-9_-]+)/reassign',
    'POST /api/v1/contact-center/handoffs/([A-Za-z0-9_-]+)/reassign',
    'POST /api/v1/webhook-deliveries/{id}/replay',
    'GET /api/v1/webhook-deliveries/health',
    // Reviewed PR #993 route: authenticated tenant context + read scope, with optional signed-session pgvector retrieval.
    'GET /api/v1/assets/{id}/predictive-maintenance',
    'GET /api/v1/operational-codes',
    // Reviewed mobile OIDC PKCE start/exchange (native multi-provider).
    'GET /api/v1/auth/oidc/mobile-start',
    'POST /api/v1/auth/oidc/mobile-exchange',
    // Reviewed persisted sector/site authorization administration routes; the enclosing
    // /api/v1/admin/sectors/ branch applies requireScope(c, 'admin') before dispatch.
    'GET /api/v1/admin/sectors/assignments',
    'POST /api/v1/admin/sectors/assignments',
    'POST /api/v1/admin/sectors/assignments/{sectorCode}/disable',
    'GET /api/v1/admin/sectors/decisions',
    'GET /api/v1/admin/sectors/grants',
    'POST /api/v1/admin/sectors/grants',
    'POST /api/v1/admin/sectors/grants/{grantId}/revoke',
    'POST /api/v1/admin/sectors/items/{itemId}/map',
    'POST /api/v1/admin/sectors/purchase-orders/{purchaseOrderId}/map',
    'GET /api/v1/admin/sectors/sites',
    'POST /api/v1/admin/sectors/sites',
    'POST /api/v1/admin/sectors/sites/{sectorCode}/{siteId}/disable',
    'POST /api/v1/admin/sectors/suppliers/{supplierId}/map',
    'GET /api/v1/admin/sectors/unassigned-resources',
    'POST /api/v1/admin/sectors/warehouses/{warehouseId}/map',
    // Reviewed WMS legacy-part mapping and scoped, read-only reconciliation routes.
    'GET /api/v1/supply/legacy-parts/reconciliation',
    'POST /api/v1/supply/legacy-parts/item-mappings',
    'POST /api/v1/supply/legacy-parts/item-mappings/{id}/revoke',
    'POST /api/v1/supply/legacy-parts/location-mappings',
    'POST /api/v1/supply/legacy-parts/location-mappings/{id}/revoke',
    'POST /api/v1/work-order-parts/{id}/consume',
    'GET /api/v1/work-orders/{id}/parts',
    // Reviewed portal logout revokes its scoped token and clears the browser cookie.
    'POST /api/v1/portal/logout',
    // PR #1140: staff-authenticated, tenant-scoped WMS picking write. It is intentionally
    // outside the 68 signed-operational-route manifest: the Preview signed-context policy
    // does not admit marketplace order routes, so do not claim signed-route coverage for it.
    'POST /api/v1/marketplace/orders/{id}/picking/complete',
    // PR #1168 reviewed tenant/customer-scoped commerce, WMS cycle-count and support routes.
    'GET /api/v1/customer-support/cases',
    'GET /api/v1/customer-support/cases/{id}',
    'POST /api/v1/customer-support/cases/{id}/replies',
    'POST /api/v1/customer-support/cases/{id}/transition',
    'POST /api/v1/marketplace/cancellation-requests/{id}/decision',
    'POST /api/v1/marketplace/orders/{id}/invoice',
    'POST /api/v1/marketplace/orders/{id}/packing/complete',
    'POST /api/v1/marketplace/orders/{id}/picks',
    'GET /api/v1/portal/billing/config',
    'GET /api/v1/portal/cases',
    'POST /api/v1/portal/cases',
    'GET /api/v1/portal/cases/{id}',
    'POST /api/v1/portal/cases/{id}/messages',
    'GET /api/v1/portal/documents',
    'POST /api/v1/portal/documents',
    'GET /api/v1/portal/documents/{id}',
    'POST /api/v1/portal/orders/{id}/cancellation-request',
    'POST /api/v1/portal/orders/{id}/payment-intent',
    'GET /api/v1/portal/preferences',
    'PATCH /api/v1/portal/preferences',
    'GET /api/v1/supply/cycle-counts',
    'POST /api/v1/supply/cycle-counts',
    'GET /api/v1/supply/cycle-counts/{id}',
    'POST /api/v1/supply/cycle-counts/{id}/approve',
    'POST /api/v1/supply/cycle-counts/{id}/lines',
    'PATCH /api/v1/supply/cycle-counts/{id}/lines/{id}',
    'POST /api/v1/supply/cycle-counts/{id}/submit',
    // PR #1180: tenant-scoped courier, shipment assignment and vehicle routes; writes use idempotency and RBAC.
    'GET /api/v1/delivery/agents',
    'POST /api/v1/delivery/agents',
    'GET /api/v1/delivery/assignments/{id}',
    'POST /api/v1/delivery/assignments/{id}/transition',
    'GET /api/v1/delivery/shipments',
    'POST /api/v1/delivery/shipments/{id}/assign',
    'GET /api/v1/delivery/vehicles',
    'POST /api/v1/delivery/vehicles',
    // PR #1180: consent-bound foreground tracking session routes; writes use signed tenant context and idempotency.
    'GET /api/v1/technicians/tracking-sessions',
    'POST /api/v1/technicians/tracking-sessions',
    'POST /api/v1/technicians/tracking-sessions/{id}/points',
    'POST /api/v1/technicians/tracking-sessions/{id}/stop',
    // PR map basemap: public street-style opt-in config for static CDN hosts
    'GET /api/v1/map/basemap-config',
    // PR #1294: public same-origin style document; no tenant context or signed-route scope is exposed.
    'GET /api/v1/map/basemap-style',
    // PR #1294: public tile/font/sprite proxy with strict fixed-host and resource-path allowlists; no tenant data.
    'GET /api/v1/map/upstream/{resource}',
    'POST /api/v1/auth/otp/request',
    'POST /api/v1/auth/otp/verify',
    'GET /api/v1/auth/otp/config'
  ]);
  const unreviewed = added.filter((entry) => !REVIEWED.has(entry));
  assert.deepEqual(unreviewed, [],
    'routes added since the bound inventory without review: ' + unreviewed.join(', ') +
    ' — regenerate backend/docs/API_INVENTORY.json and rebind SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json');
});
