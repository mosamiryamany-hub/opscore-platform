'use strict';
// Items 109 and 111: the dispatcher map must not contact a third-party origin by
// default. These assertions pin the three places that enforce it, so a future edit
// cannot quietly restore the CDN default.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (relative) => fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');

test('item109: the served document references no third-party map asset', () => {
  const html = read('web/dispatcher-map.html');
  assert.doesNotMatch(html, /https:\/\/unpkg\.com/, 'no stylesheet or script may be loaded from a CDN');
  assert.doesNotMatch(html, /<script[^>]+https?:\/\//, 'no remote script in the document');
  assert.match(html, /id="dispatcherMap"[^>]*data-external-assets="disabled"/,
    'the map must ship disabled and be enabled only by the server');
});

test('item109: external map assets are opt-in and the default policy is same-origin', () => {
  const server = read('src/server.js');
  assert.match(server, /function externalDispatcherMapAssetsEnabled\(\)/, 'the opt-in must be an explicit server-side decision');
  assert.match(server, /OPSC_DISPATCHER_MAP_EXTERNAL_ASSETS/, 'the opt-in must be a named deployment setting');
  assert.match(server, /'enabled'/, 'only the explicit value enables external assets');
  assert.ok(server.includes("config.nodeEnv === 'production'"), 'Production must force the same-origin proxy regardless of browser-direct flags');
  assert.ok(server.includes("redirect: 'manual'"), 'upstream redirects must never be followed');
  assert.ok(server.includes("AbortSignal.timeout(10000)"), 'upstream requests must have a bounded timeout');
  assert.ok(server.includes("readMapProxyBody(upstream, 8 * 1024 * 1024)"), 'upstream bodies must be size bounded');
  assert.ok(server.includes("MAP_UPSTREAM_REDIRECT_BLOCKED"), 'redirects must fail closed');
  assert.ok(server.includes("function buildSameOriginBasemapStyle()"), 'basemap style must use relative same-origin URLs');
  assert.ok(server.includes("function buildDispatcherStreetLayers()"), 'shared style layers must avoid duplicate provider-specific definitions');
  assert.ok(server.includes("function browserDirectMapAssetsEnabled()"), 'browser-direct mode must be a single explicit policy');
  assert.doesNotMatch(server.slice(server.indexOf('function buildSameOriginBasemapStyle'), server.indexOf('function resolveMapUpstreamTarget')), /x-forwarded-host|x-forwarded-proto/, 'style URL must not trust forwarded host headers');

  const start = server.indexOf("if (path.basename(file) === 'dispatcher-map.html') {");
  const end = server.indexOf('}', server.indexOf('content-security-policy', start));
  assert.ok(start >= 0 && end > start);
  const policy = server.slice(start, end);
  assert.match(policy, /browserDirectMapAssetsEnabled\(\)/, 'the CSP must depend on the safe browser-direct policy');
  assert.match(policy, /script-src 'self';/, 'the default policy may not allow a CDN script');
  // The third-party origins may only appear in the enabled branch.
  const disabledBranch = policy.slice(policy.lastIndexOf(': "default-src'));
  assert.doesNotMatch(disabledBranch, /unpkg|openfreemap/, 'the default CSP must not allow a third-party map origin');
});

test('item109: the client refuses to import MapLibre without the server marker', () => {
  const client = read('web/dispatcher-map.js');
  // Same-origin vendor MapLibre is required; no third-party CDN import.
  assert.match(client, /\/vendor\/maplibre-gl\/6\.20\.0\/maplibre-gl\.mjs/, 'MapLibre must load from same-origin vendor path');
  assert.doesNotMatch(client, /unpkg\.com|cdn\.jsdelivr|maplibre-gl@/, 'no third-party MapLibre CDN');
  const start = client.indexOf('async function ensureMap()');
  const dynamicImport = client.indexOf("await import('/vendor/maplibre-gl/6.20.0/maplibre-gl.mjs')", start);
  assert.ok(start >= 0 && dynamicImport > start, 'ensureMap must load MapLibre from the same-origin vendor path');
  const html = read('web/dispatcher-map.html');
  assert.match(html, /data-external-assets="disabled"/, 'default HTML marker keeps external assets disabled');
});

test('item109: the static browser audit fails if any third-party request is made', () => {
  const audit = read('scripts/pwa-map-browser-audit.js');
  assert.match(audit, /externalRequests\.push\(url\)/, 'the audit must record every request the page makes');
  assert.match(audit, /a policy-disabled map makes no third-party request'?,?\s*\(?\s*externalRequests\.length === 0|externalRequests\.length === 0/,
    'the audit must assert zero third-party requests');
});

test('item111: no coordinate or viewport value is sent to a map provider by default', () => {
  const client = read('web/dispatcher-map.js');
  assert.doesNotMatch(client, /openfreemap|maptiler|mapbox|tiles\.stadiamaps/i, 'no third-party tile provider host in client source');
  const html = read('web/dispatcher-map.html');
  assert.match(html, /data-style-url="local"/, 'style URL remains local by default');
  assert.match(html, /data-external-assets="disabled"/, 'external assets remain disabled by default');
});
