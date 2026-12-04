'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { normalizeBranding, loadBranding } = require('../src/branding-config');

const base = {
  platformName: 'Buyer Operations',
  tagline: 'Operate with evidence',
  logoPath: '/brand/logo.svg',
  primaryColor: '#123ABC',
  supportEmail: 'help@example.com',
  supportUrl: 'https://support.example.com/',
  welcomeText: 'Welcome'
};

test('buyer branding is normalized to a frozen public allowlist', () => {
  const value = normalizeBranding({ ...base, internalSecret: 'must-not-escape' });
  assert.deepEqual(Object.keys(value).sort(), [
    'logoPath', 'platformName', 'primaryColor', 'schemaVersion',
    'supportEmail', 'supportUrl', 'tagline', 'welcomeText'
  ].sort());
  assert.equal(value.primaryColor, '#123ABC');
  assert.equal(value.schemaVersion, 'opscore.branding.v1');
  assert.equal(Object.isFrozen(value), true);
});

test('branding rejects unsafe logo paths, arbitrary CSS and unsafe support URLs', () => {
  assert.throws(() => normalizeBranding({ ...base, logoPath: '/../secret' }), /BRANDING_LOGO_PATH_INVALID/);
  assert.throws(() => normalizeBranding({ ...base, logoPath: '//cdn.example.com/logo.svg' }), /BRANDING_LOGO_PATH_INVALID/);
  assert.throws(() => normalizeBranding({ ...base, logoPath: '/brand/%2e%2e/logo.svg' }), /BRANDING_LOGO_PATH_INVALID/);
  assert.throws(() => normalizeBranding({ ...base, primaryColor: 'url(javascript:alert(1))' }), /BRANDING_PRIMARY_COLOR_INVALID/);
  assert.throws(() => normalizeBranding({ ...base, supportUrl: 'http://support.example.com' }), /BRANDING_SUPPORT_URL_INVALID/);
  assert.throws(() => normalizeBranding({ ...base, supportUrl: 'https://user:secret@support.example.com' }), /BRANDING_SUPPORT_URL_INVALID/);
  assert.throws(() => normalizeBranding({ ...base, supportUrl: 'https://support.example.com/#secret' }), /BRANDING_SUPPORT_URL_INVALID/);
});

test('repository branding config is readable and schema-versioned', () => {
  const value = loadBranding();
  assert.equal(value.schemaVersion, 'opscore.branding.v1');
  assert.equal(value.platformName, 'OpsCore');
});

test('unreadable or invalid config fails closed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-branding-'));
  const file = path.join(dir, 'branding.json');
  try {
    assert.throws(() => loadBranding(file), /BRANDING_CONFIG_UNREADABLE/);
    fs.writeFileSync(file, JSON.stringify({ ...base, logoPath: '//evil.example/logo.svg' }));
    assert.throws(() => loadBranding(file), /BRANDING_LOGO_PATH_INVALID/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
