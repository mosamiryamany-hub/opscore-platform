'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'web', 'branding.js'), 'utf8');

function element() {
  return {
    textContent: '',
    style: { backgroundImage: '' },
    classList: { add(name) { this[name] = true; } },
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; if (name === 'href') this.href = value; },
    removeAttribute(name) { delete this.attributes[name]; delete this[name]; },
    hidden: true
  };
}

function harness(response, page = 'portal') {
  const selectors = new Map();
  for (const selector of [
    '[data-branding-platform]', '[data-branding-tagline]',
    '[data-branding-welcome]', '[data-branding-footer]', '[data-branding-logo]'
  ]) selectors.set(selector, [element()]);
  const theme = element();
  const favicon = element();
  const support = element();
  const document = {
    title: 'OpsCore — Command Fabric',
    body: { dataset: { brandingPage: page } },
    documentElement: { style: { values: {}, setProperty(name, value) { this.values[name] = value; } } },
    querySelectorAll(selector) { return selectors.get(selector) || []; },
    querySelector(selector) {
      if (selector === 'meta[name="theme-color"]') return theme;
      if (selector === '[data-branding-favicon]') return favicon;
      if (selector === '[data-branding-support]') return support;
      return null;
    }
  };
  const fetchCalls = [];
  const window = { fetch: async (url) => { fetchCalls.push(url); return response; } };
  vm.runInNewContext(source, { window, document, URL, encodeURIComponent });
  return window.OpsCoreBrandingReady.then(applied => ({
    applied, selectors, document, theme, favicon, support, fetchCalls
  }));
}

test('branding client applies validated server branding without HTML injection', async () => {
  const result = await harness({
    ok: true,
    json: async () => ({ branding: {
      schemaVersion: 'opscore.branding.v1', platformName: 'Buyer Ops',
      tagline: 'Connected operations', logoPath: '/brand/logo.svg',
      primaryColor: '#12AB34', supportEmail: 'help@example.com',
      supportUrl: '', welcomeText: 'Welcome to Buyer Ops'
    }})
  });
  assert.equal(result.applied, true);
  assert.deepEqual(result.fetchCalls, ['/api/health']);
  assert.equal(result.selectors.get('[data-branding-platform]')[0].textContent, 'Buyer Ops');
  assert.equal(result.selectors.get('[data-branding-tagline]')[0].textContent, 'Connected operations');
  assert.equal(result.document.title, 'Buyer Ops Customer Portal');
  assert.equal(result.document.documentElement.style.values['--cy'], '#12AB34');
  assert.equal(result.theme.attributes.content, '#12AB34');
  assert.equal(result.favicon.attributes.href, '/brand/logo.svg');
  assert.equal(result.selectors.get('[data-branding-logo]')[0].style.backgroundImage, 'url("/brand/logo.svg")');
  assert.equal(result.support.hidden, false);
  assert.equal(result.support.href, 'mailto:help@example.com');
});

test('invalid branding payload and failed endpoint preserve static safe defaults', async () => {
  const invalid = await harness({
    ok: true,
    json: async () => ({ branding: {
      schemaVersion: 'opscore.branding.v1', platformName: '<img src=x onerror=alert(1)>',
      tagline: '', logoPath: '//evil.example/logo.svg', primaryColor: 'red',
      supportEmail: '', supportUrl: '', welcomeText: ''
    }})
  });
  assert.equal(invalid.applied, false);
  assert.equal(invalid.selectors.get('[data-branding-platform]')[0].textContent, '');

  const unavailable = await harness({ ok: false, status: 503, json: async () => ({}) }, 'index');
  assert.equal(unavailable.applied, false);
  assert.equal(unavailable.document.title, 'OpsCore — Command Fabric');
});
