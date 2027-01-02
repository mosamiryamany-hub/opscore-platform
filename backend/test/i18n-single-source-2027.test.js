'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const i18n = path.join(web, 'i18n');
const loader = fs.readFileSync(path.join(i18n, 'i18n-loader.js'), 'utf8');
const picker = fs.readFileSync(path.join(web, 'platform-language.js'), 'utf8');
const single = JSON.parse(fs.readFileSync(path.join(i18n, 'site-locales.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(i18n, 'locales', 'manifest.json'), 'utf8'));

function loaderList(name) {
const m = loader.match(new RegExp('const ' + name + ' = \\[([^\\]]*)\\]'));
  assert.ok(m, name + ' must exist in loader');
  return m[1].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
}

test('site language list equals the runtime allowlist and is loaded from the central source', () => {
  const codes = single.locales.map(l => l.code);
  assert.equal(codes.length, 23);
  assert.equal(new Set(codes).size, codes.length, 'no duplicate locale codes');
  assert.deepEqual(codes.slice().sort(), loaderList('SITE_SUPPORTED').slice().sort(), 'site-locales.json == loader SITE_SUPPORTED');
  assert.ok(picker.includes('/i18n/site-locales.json'), 'picker reads the central site list');
  assert.doesNotMatch(picker, /SUPPORTED\s*\.map/, 'picker must not independently build the site list from the Contact Center catalog');
});

test('every site locale declares native name, direction and a runtime catalog', () => {
  for (const l of single.locales) {
    assert.ok(l.nativeName && l.nativeName.length > 1, l.code + ' nativeName');
    assert.ok(l.dir === 'rtl' || l.dir === 'ltr', l.code + ' dir');
    assert.ok(fs.existsSync(path.join(i18n, 'locales', l.code + '.json')), l.code + ' catalog exists');
  }
  assert.deepEqual(single.locales.filter(l => l.dir === 'rtl').map(l => l.code).sort(), ['ar', 'ur']);
});

test('all 23 website locales cover the visible source map with translations or explicit source fallbacks', () => {
  const sourceMap = JSON.parse(fs.readFileSync(path.join(i18n, 'visible-string-map.json'), 'utf8'));
  const fallbackRegister = JSON.parse(fs.readFileSync(path.join(i18n, 'visible-source-fallbacks.json'), 'utf8'));
  assert.equal(fallbackRegister.schemaVersion, 'opscore.visible-source-fallbacks.v1');
  assert.ok(fallbackRegister.reason.includes('do not yet have reviewed non-English visible translations'));
  const allIds = [...new Set(Object.values(sourceMap.strings))].sort();
  const fallbackIds = [...fallbackRegister.keys].sort();
  assert.equal(new Set(fallbackIds).size, fallbackIds.length, 'source fallback IDs must be unique');
  assert.ok(fallbackIds.every(id => allIds.includes(id)), 'every fallback ID must exist in the source map');
  const translatedIds = allIds.filter(id => !fallbackIds.includes(id));
  assert.equal(new Set(allIds).size, allIds.length, 'source map IDs must be unique');
  assert.equal(translatedIds.length + fallbackIds.length, allIds.length, 'every source-map ID is either translated or an explicit source fallback');
  assert.ok(fallbackIds.length > 0, 'explicit untranslated source fallback inventory must not be empty');
  const sourceById = new Map(Object.entries(sourceMap.strings).map(([source, id]) => [id, source]));
  for (const locale of single.locales) {
    const file = path.join(i18n, 'visible-translations', locale.code + '.json');
    assert.ok(fs.existsSync(file), locale.code + ' visible bundle exists');
    const bundle = JSON.parse(fs.readFileSync(file, 'utf8'));
    const bundleIds = Object.keys(bundle.visible || {}).map(key => 'visible.' + key).sort();
    assert.equal(bundle.locale, locale.code, locale.code + ' bundle locale identity');
    assert.equal(bundle.sourceCommit, sourceMap.sourceCommit, locale.code + ' source commit matches map');
    assert.equal(bundle.totalKeys, translatedIds.length, locale.code + ' translated key count');
    assert.equal(bundleIds.length, translatedIds.length, locale.code + ' visible map count');
    assert.deepEqual(bundleIds, translatedIds, locale.code + ' translated IDs plus fallback register cover the source map');
    assert.ok(fallbackIds.every(id => !bundleIds.includes(id)), locale.code + ' fallback IDs must not be falsely labelled translated');
    assert.ok(fallbackIds.every(id => typeof sourceById.get(id) === 'string' && sourceById.get(id).length > 0), locale.code + ' fallback IDs must retain their source text');
    if (locale.code === 'en') assert.equal(bundle.provenance, 'source');
    else {
      assert.equal(bundle.provenance, 'machine_draft');
      assert.equal(bundle.humanReviewStatus, 'not_native_reviewed');
    }
  }
});

test('contact center keeps its own extended list and never leaks into the site list', () => {
  const cc = loaderList('SUPPORTED');
  assert.ok(cc.length >= 100, 'contact center list is the extended one');
  const site = single.locales.map(l => l.code);
  assert.ok(site.every(c => cc.includes(c)), 'site locales are present in the contact center catalogue');
  assert.ok(single.contactCenter.separate === true && single.contactCenter.servesSiteList === false);
  assert.ok(cc.length > site.length, 'site list is a strict subset');
  assert.equal(manifest.localeCount, 100, 'contact center manifest remains 100 locales');
});

test('translation provenance wording is absent from customer-facing loader and DOM metadata', () => {
  assert.doesNotMatch(loader, /machine translation|machine-generated|machine draft|machine-translated/i);
  assert.doesNotMatch(loader, /MACHINE_NOTICE|machineNotice|data-i18n-machine-notice/);
  assert.doesNotMatch(picker, /machine-translation|data-i18n-machine-notice|data-i18n-legacy-provenance/);
  assert.doesNotMatch(loader, /setAttribute\(['\"]data-i18n-provenance/);
  assert.match(loader, /removeAttribute\('data-i18n-provenance'\)/);
  assert.match(loader, /element\.hidden = true/);
});
test('translation provenance is retained in release documentation and bundle metadata', () => {
  const doc = fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'i18n', 'LANGUAGE_SINGLE_SOURCE_2027-01-01.md'), 'utf8');
  assert.match(doc, /machine_draft/);
  assert.match(doc, /not_native_reviewed/);
  assert.match(doc, /0\/23/);
  assert.equal(manifest.translationProvenance, undefined, 'runtime manifest must not expose translation provenance');
  assert.equal(manifest.nativeReviewStatus, undefined, 'runtime manifest must not expose native-review status');
  assert.equal(manifest.note, undefined, 'runtime manifest must not expose release provenance notes');
  assert.ok(manifest.locales.every(locale => locale.status === undefined && locale.webApprovalStatus === undefined));
  const releaseRegister = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'contact-center', 'I18N_COMPLETION_REGISTER.json'), 'utf8'));
  assert.equal(releaseRegister.translationProvenance, 'machine_assisted_draft');
  assert.equal(releaseRegister.nativeReviewStatus, 'not_native_reviewed');
});

test('brand identity text is not treated as translatable visible content', () => {
  assert.match(loader, /data-branding-platform/);
  const browserAcceptance = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'i18n-browser-acceptance.js'), 'utf8');
  assert.match(browserAcceptance, /\[data-branding-platform\]/);
});

test('dynamic visible text nodes can recover their canonical source after replacement', () => {
  assert.match(loader, /visibleSourceById/);
  assert.match(loader, /visibleTextReverse/);
  assert.match(loader, /rememberVisibleTextTranslations\(visibleBundle\)/);
  assert.match(loader, /visibleTextReverse\.get/);
});
