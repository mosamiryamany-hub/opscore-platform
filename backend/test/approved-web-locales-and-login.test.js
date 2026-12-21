'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const APPROVED = ['en', 'ar', 'pt', 'yue', 'zh', 'zu', 'fr', 'de', 'it', 'hi', 'ru', 'ja'];
const CUSTOMER_LOCALES = APPROVED.filter(code => code !== 'en');

test('website exposes only eleven approved languages while Contact Center keeps all 100', () => {
  const loader = read('web/i18n/i18n-loader.js');
  const manifest = JSON.parse(read('web/i18n/locales/manifest.json'));
  const supported = loader.match(/const SUPPORTED = \[([^\]]+)\]/);
  assert.ok(supported, 'Contact Center supported locale declaration must exist');
  const codes = [...supported[1].matchAll(/'([a-z]+)'/g)].map(match => match[1]);
  assert.equal(codes.length, 100);
  assert.ok(loader.includes("const SITE_SUPPORTED = ['en','ar','pt','yue','zh','zu','fr','de','it','hi','ru','ja'];"));
  assert.match(loader, /ACTIVE_SUPPORTED = isContactCenterPage \? SUPPORTED : SITE_SUPPORTED/);
  assert.equal(manifest.localeCount, 100);
  assert.deepEqual(manifest.locales.filter(item => item.webSelectable === true).map(item => item.code).sort(), APPROVED.slice().sort());
  assert.equal(manifest.locales.filter(item => item.webSelectable !== true).length, 88);
  assert.match(manifest.note, /Contact Center retains all 100 language catalogs/);
  const platform = read('web/platform-language.js');
  assert.match(platform, /entries\.filter\(x=>x\.webSelectable===true\)/);
  assert.match(platform, /isContactCenter\?i18n\.supported/);
  assert.match(platform, /notice\.textContent='ترجمة آلية'/);
});

test('every approved customer language has exactly 1,193 visible keys and machine-translation provenance', () => {
  const map = JSON.parse(read('web/i18n/visible-string-map.json'));
  assert.ok(Object.keys(map.strings).length >= 1193, 'source map must cover at least the approved visible-text key set');
  for (const code of CUSTOMER_LOCALES) {
    const bundle = JSON.parse(read('web/i18n/visible-translations/' + code + '.json'));
    assert.equal(bundle.locale, code);
    assert.equal(bundle.sourceCommit, map.sourceCommit);
    assert.equal(bundle.provenance, 'machine_draft');
    const manifest = JSON.parse(read('web/i18n/locales/manifest.json'));
    assert.equal(manifest.locales.find(item => item.code === code).webApprovalStatus, 'approved_with_machine_translation_notice');
    assert.equal(bundle.humanReviewStatus, 'not_native_reviewed');
    assert.equal(bundle.totalKeys, 1193);
    assert.equal(Object.keys(bundle.visible).length, 1193);
    assert.ok(Object.values(bundle.visible).every(value => typeof value === 'string' && value.trim()));
  }
});

test('non-approved legacy locale catalogs cannot be selected by the web loader', () => {
  const loader = read('web/i18n/i18n-loader.js');
  const manifest = JSON.parse(read('web/i18n/locales/manifest.json'));
  for (const code of ['fa', 'tr', 'ku', 'am', 'nl', 'ko', 'ur', 'pl', 'sv']) {
    const entry = manifest.locales.find(item => item.code === code);
    assert.ok(entry, code + ' must remain archived');
    assert.equal(entry.webSelectable, false, code + ' must remain a non-selectable draft outside Contact Center');
    assert.equal(entry.webApprovalStatus, 'draft_not_approved');
  }
});

test('local-password mode restores web login and invitation controls', () => {
  const client = read('web/control-plane.js');
  const branch = client.slice(client.indexOf('async function initializeOidc()'), client.indexOf("const invitationPanel"));
  assert.match(branch, /AUTH_MODE_OIDC_REQUIRED/);
  assert.doesNotMatch(branch, /KEYCLOAK_NOT_CONFIGURED/);
  assert.match(branch, /oidcPanel\.hidden = true/);
  assert.match(branch, /\$\('loginForm'\)\.hidden = false/);
  assert.match(branch, /\$\('showInvitationForm'\)\.hidden = false/);
});

test('OIDC configuration failures stay fail-closed and do not expose local enrollment', () => {
  const client = read('web/control-plane.js');
  const branch = client.slice(client.indexOf('async function initializeOidc()'), client.indexOf("const invitationPanel"));
  assert.match(branch, /oidcPanel\.hidden = false/);
  assert.match(branch, /\$\('loginForm'\)\.hidden = true/);
  assert.match(branch, /\$\('showInvitationForm'\)\.hidden = true/);
  assert.match(branch, /invitationPanel\.hidden = true/);
});

test('web login uses same-origin session cookies and invitation-only enrollment', () => {
  const client = read('web/control-plane.js');
  const html = read('web/control-plane.html');
  assert.match(client, /credentials: 'same-origin'/);
  assert.match(client, /request\('\/api\/v1\/auth\/login'/);
  assert.match(client, /request\('\/api\/v1\/auth\/invitations\/accept'/);
  assert.match(client, /request\('\/api\/v1\/me'/);
  assert.doesNotMatch(client, /request\('\/api\/v1\/auth\/signup'/);
  assert.match(html, /id="invitationPanel"[^>]*hidden/);
  assert.match(html, /An organization invitation is required/);
});
