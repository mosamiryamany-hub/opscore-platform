'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'web', 'platform-language.js'), 'utf8');

function makeElement() {
  return {
    dataset: {}, children: [], listeners: Object.create(null), attributes: Object.create(null), textContent: '', hidden: false,
    setAttribute(name, value) { this.attributes[name] = String(value); },
    appendChild(child) { this.children.push(child); return child; },
    append(...children) { this.children.push(...children); },
    insertBefore(child) { this.children.unshift(child); return child; },
    replaceChildren(...children) {
      this.children = [];
      for (const child of children) {
        if (child && Array.isArray(child.children)) this.children.push(...child.children);
        else this.children.push(child);
      }
    },
    addEventListener(name, callback) { (this.listeners[name] ||= []).push(callback); }
  };
}

async function boot(pagePath, supported, options = {}) {
  const header = makeElement();
  const body = makeElement();
  const head = makeElement();
  const created = [];
  const document = {
    body, head,
    querySelector(selector) { return selector === 'header' ? header : null; },
    createElement() { const value = makeElement(); created.push(value); return value; },
    createDocumentFragment() { return makeElement(); }
  };
  const windowListeners = Object.create(null);
  let cleanupApplications = 0;
  const i18n = {
    ready: Promise.resolve(),
    supported: supported.slice(),
    locale: 'en',
    async setLocale(code) { this.locale = code; this.clearLegacyProvenance(); return code; },
    clearLegacyProvenance() { cleanupApplications += 1; const target = created.find(element => element.attributes['data-i18n-legacy-provenance'] !== undefined); if (target) { target.textContent = ''; target.hidden = true; delete target.attributes['data-i18n-provenance']; } }
  };
  const window = {
    OpsCoreI18n: i18n,
    addEventListener(name, callback) { (windowListeners[name] ||= []).push(callback); }
  };
  const siteLocales = options.siteLocales || supported.map(code => ({ code, nativeName: code, webSelectable: supported.length === 23 }));
  const manifestLocales = options.manifestLocales || siteLocales;
  const context = {
    document, window, location: { pathname: pagePath },
    fetch: async url => {
      if (url === '/i18n/site-locales.json') {
        return options.siteLocalesUnavailable
          ? { ok: false, json: async () => ({ locales: [] }) }
          : { ok: true, json: async () => ({ locales: siteLocales }) };
      }
      if (url === '/i18n/locales/manifest.json') return { ok: true, json: async () => ({ locales: manifestLocales }) };
      return { ok: false, json: async () => ({ locales: [] }) };
    },
    console, Promise
  };
  vm.runInNewContext(source, context, { filename: 'platform-language.js' });
  await new Promise(resolve => setTimeout(resolve, 0));
  const select = created.find(element => element.id === 'opscorePlatformLanguage');
  const notice = created.find(element => element.attributes['data-i18n-legacy-provenance'] !== undefined);
  assert.ok(select, 'global language selector must be mounted');
  assert.equal(notice, undefined, 'no provenance placeholder is mounted in customer UI');
  return { select, notice, i18n, windowListeners, get cleanupApplications() { return cleanupApplications; } };
}

const webLocales = ['en','ar','pt','yue','zh','zu','fr','de','it','hi','ru','ja','tr','ko','id','nl','pl','bn','ur','vi','th','uk','el'];
const contactCenterLocales = Array.from({ length: 100 }, (_, index) => 'cc-' + index);

test('website language selector uses the approved 23-locale allowlist without a provenance placeholder', async () => {
  const app = await boot('/store.html', webLocales);
  assert.equal(app.select.children.length, 23);
  assert.equal(app.select.value, 'en');
  assert.equal(app.cleanupApplications, 1);
  assert.equal(app.notice, undefined);
  app.windowListeners['opscore:localechange'][0]();
  assert.equal(app.cleanupApplications, 2);
});

test('website fallback filters the 100-language Contact Center manifest to the 23 approved site locales', async () => {
  const manifestLocales = contactCenterLocales.map(code => ({
    code,
    nativeName: code,
    webSelectable: webLocales.includes(code)
  }));
  const app = await boot('/store.html', webLocales, {
    siteLocalesUnavailable: true,
    manifestLocales
  });
  assert.equal(app.select.children.length, 23);
  assert.deepEqual(app.select.children.map(option => option.value).sort(), webLocales.slice().sort());
});

test('Contact Center global interface fallback remains limited to 23 website locales', async () => {
  const manifestLocales = contactCenterLocales.map(code => ({ code, nativeName: code, webSelectable: webLocales.includes(code) }));
  const app = await boot('/contact-center.html', webLocales, {
    siteLocalesUnavailable: true,
    manifestLocales
  });
  assert.equal(app.select.children.length, 23);
});

test('contact-center room selects all 100 locales without rendering provenance copy', async () => {
  const app = await boot('/contact-center-room.html', contactCenterLocales);
  assert.equal(app.select.children.length, 100);
  assert.equal(app.select.value, 'en');
  assert.equal(app.cleanupApplications, 1);
  assert.equal(app.notice, undefined);
  app.windowListeners['opscore:localechange'][0]();
  assert.equal(app.cleanupApplications, 2);
});

test('platform language controller never hardcodes an Arabic translation notice', () => {
  assert.doesNotMatch(source, /ترجمة آلية/);
  assert.match(source, /contact-center\(\?:-room\)\?/);
  assert.match(source, /i18n\.clearLegacyProvenance\?\.\(\)/);
  assert.match(source, /site-locales\.json/);
  assert.match(source, /const available=/);
});
