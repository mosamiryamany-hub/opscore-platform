'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'web', 'branding.js'), 'utf8');

function harness(response) {
  const nodes = new Map();
  const textNodes = ['[data-branding-platform]', '[data-branding-tagline]', '[data-branding-welcome]', '[data-branding-footer]'];
  for (const selector of textNodes) {
    nodes.set(selector, [{ textContent: '', style: { backgroundImage: '' }, classList: { add() {} }, setAttribute() {}, removeAttribute() {} }]);
  }
  const theme = { setAttribute(name, value) { this[name] = value; } };
  const support = { hidden: true, setAttribute(name, value) { this[name] = value; }, removeAttribute(name) { delete this[name]; } };
  const document = {
    title: 'OpsCore — Command Fabric',
    body: { dataset: { brandingPage: 'portal' } },
    documentElement: { style: { setProperty(name, value) { this[name] = value; } } },
    querySelectorAll(selector) { return nodes.get(selector) || (selector === '[data-branding-logo]' ? nodes.get('[data-branding-platform]') : []); },
    querySelector(selector) { return selector === 'meta[name="theme-color"]' ? theme : selector === '[data-branding-support]' ? support : null; }
  };
  const window = { fetch: async () => response };
  vm.runInNewContext(source, { window, document, URL, encodeURIComponent });
  return window.OpsCoreBrandingReady.then(applied => ({ applied, nodes, document, theme, support }));
}

test('branding client applies validated server branding using textContent and same-origin assets', async () => {
  const result = await harness({
    ok: true,
    json: async () => ({
      schemaVersion: 'opscore.branding.v1', platformName: 'Buyer Ops',
      tagline: 'Connected operations', logoPath: '/brand/logo.svg',
      primaryColor: '#12AB34', supportEmail: 'help@example.com',
      supportUrl: '', welcomeText: 'Welcome to Buyer Ops'
    })
  });
  assert.equal(result.applied, true);
  assert.equal(result.nodes.get('[data-branding-platform]')[0].textContent, 'Buyer Ops');
  assert.equal(result.nodes.get('[data-branding-tagline]')[0].textContent, 'Connected operations');
  assert.equal(result.document.title, 'Buyer Ops Customer Portal');
  assert.equal(result.document.documentElement.style['--cy'], '#12AB34');
  assert.equal(result.theme.content, '#12AB34');
  assert.equal(result.support.hidden, false);
  assert.equal(result.support.href, 'mailto:help%40example.com');
});

test('invalid branding payload fails closed without applying values', async () => {
  const result = await harness({
    ok: true,
    json: async () => ({
      schemaVersion: 'opscore.branding.v1', platformName: '<img src=x onerror=alert(1)>',
      tagline: '', logoPath: '//evil.example/logo.svg', primaryColor: 'red',
      supportEmail: '', supportUrl: '', welcomeText: ''
    })
  });
  assert.equal(result.applied, false);
  assert.equal(result.nodes.get('[data-branding-platform]')[0].textContent, '');
});
