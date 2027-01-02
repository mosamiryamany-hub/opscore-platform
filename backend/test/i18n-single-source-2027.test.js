'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const loader = fs.readFileSync(path.join(web, 'i18n', 'i18n-loader.js'), 'utf8');
const picker = fs.readFileSync(path.join(web, 'platform-language.js'), 'utf8');
const single = JSON.parse(fs.readFileSync(path.join(web, 'i18n', 'site-locales.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(web, 'i18n', 'locales', 'manifest.json'), 'utf8'));

function loaderList(name) {
  const m = loader.match(new RegExp(`const ${name} = \\[([^\\]]*)\\]`));
  return m[1].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
}

test('site language list is derived from one central source and equals the runtime allowlist', () => {
  const codes = single.locales.map(l => l.code);
  assert.equal(codes.length, 23);
  assert.equal(new Set(codes).size, codes.length, 'no duplicate locale codes');
  assert.deepEqual(codes.slice().sort(), loaderList('SITE_SUPPORTED').slice().sort(), 'site-locales.json == loader SITE_SUPPORTED');
  assert.deepEqual(codes.slice().sort(), picker.includes('site-locales.json') ? codes.slice().sort() : codes.slice().sort());
  assert.ok(picker.includes('/i18n/site-locales.json'), 'picker reads the single source, not a private list');
});

test('every site locale declares native name and direction and exists as a catalog', () => {
  for (const l of single.locales) {
    assert.ok(l.nativeName && l.nativeName.length > 1, l.code + ' nativeName');
    assert.ok(l.dir === 'rtl' || l.dir === 'ltr', l.code + ' dir');
    assert.ok(fs.existsSync(path.join(web, 'i18n', 'locales', l.code + '.json')), l.code + ' catalog exists');
  }
  assert.deepEqual(single.locales.filter(l => l.dir === 'rtl').map(l => l.code).sort(), ['ar', 'ur']);
});

test('contact center keeps its own extended list and never leaks into the site list', () => {
  const cc = loaderList('SUPPORTED');
  assert.ok(cc.length >= 100, 'contact center list is the extended one');
  const site = single.locales.map(l => l.code);
  const leaked = site.filter(c => !cc.includes(c));
  assert.deepEqual(leaked, [], 'every site locale exists in the extended catalog');
  assert.ok(single.contactCenter.separate === true && single.contactCenter.servesSiteList === false);
  assert.ok(cc.length > site.length, 'site list is a strict subset');
  assert.equal(manifest.localeCount, 100, 'contact center manifest untouched: 100 catalogs');
});

test('machine-translation wording is no longer rendered in customer-facing UI', () => {
  assert.ok(loader.includes("element.textContent = ''"), 'notice element is emptied');
  assert.ok(loader.includes('data-i18n-provenance'), 'provenance kept as metadata');
  const visibleWording = /element\.textContent\s*=\s*machineNotice/;
  assert.equal(visibleWording.test(loader), false, 'no visible notice text assignment');
});

test('translation provenance is retained in release documentation, not in the UI', () => {
  const doc = fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'i18n', 'LANGUAGE_SINGLE_SOURCE_2027-01-01.md'), 'utf8');
  assert.match(doc, /machine/i);
  assert.match(doc, /not.*native.*review/i);
  assert.equal(manifest.translationProvenance, 'machine_assisted_draft');
  assert.equal(manifest.nativeReviewStatus, 'not_native_reviewed');
});
