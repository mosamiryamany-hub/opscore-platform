'use strict';
/* Contract for the localized standalone Commerce Store: the homepage section and
   the store page label themselves in every website language the platform exposes. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const WEB = path.join(__dirname, '..', 'web');
const read = (f) => fs.readFileSync(path.join(WEB, f), 'utf8');

const src = read('store-locale.js');
const dict = JSON.parse(src.slice(src.indexOf('var DICT = ') + 11, src.indexOf(';\n  var RTL'))).valueOf();
const loader = read('i18n/i18n-loader.js');
const siteSupported = JSON.parse(loader.match(/const SITE_SUPPORTED = (\[[^\]]+\]);/)[1].replace(/'/g, '"'));
const KEYS = ['title', 'lead', 'go', 'catalog', 'search', 'cart', 'add', 'submit', 'requests', 'total'];

test('the store dictionary covers every website locale the platform exposes', () => {
  assert.deepEqual(Object.keys(dict).sort(), siteSupported.slice().sort());
  for (const code of siteSupported) {
    for (const key of KEYS) {
      assert.ok(dict[code][key] && String(dict[code][key]).trim(), code + '.' + key + ' missing');
    }
  }
});

test('Arabic, Chinese and Russian titles really are translated, not copied English', () => {
  assert.match(dict.ar.title, /[\u0600-\u06FF]/, 'ar title must be Arabic script');
  assert.match(dict.zh.title, /[\u4e00-\u9fff]/, 'zh title must be Han script');
  assert.match(dict.ru.title, /[\u0400-\u04FF]/, 'ru title must be Cyrillic');
  assert.match(dict.hi.title, /[\u0900-\u097F]/, 'hi title must be Devanagari');
  for (const code of siteSupported) {
    if (code === 'en') continue;
    assert.notEqual(dict[code].title, dict.en.title, code + ' title is still the English string');
  }
});

test('the homepage carries the store as its own standalone section, linked to the store', () => {
  const html = read('index.html');
  assert.match(html, /data-store-section="commerce-store"/);
  assert.ok(html.includes('href="/commerce-store.html"'), 'homepage must link the standalone store');
  assert.match(html, /<h2 id="storeSpotTitle"(?=[^>]*data-store-i18n="title")(?=[^>]*data-i18n="visible\\.0198")[^>]*>/);
  assert.equal([...html.matchAll(/data-i18n="visible\\.0198"/g)].length, 3, "all repeated Commerce Store labels must use the shared visible translation key");
  assert.equal([...html.matchAll(/data-i18n="visible\\.0645"/g)].length, 2, "all repeated Open store labels must use the shared visible translation key");
  assert.match(html, /data-store-i18n="lead"/);
  assert.match(html, /data-store-i18n="go"/);
  assert.ok(html.includes('/store-spot.css'), 'section stylesheet');
  assert.ok(html.includes('/store-locale.js'), 'locale script');
});

test('the store page loads the locale dictionary and marks its controls', () => {
  const html = read('commerce-store.html');
  assert.ok(html.includes('/store-locale.js'));
  for (const m of html.matchAll(/data-store-i18n(?:-placeholder)?="([^"]+)"/g)) {
    assert.ok(KEYS.includes(m[1]), 'unknown key ' + m[1]);
  }
  assert.match(html, /data-store-i18n="catalog"/);
  assert.match(html, /data-store-i18n="cart"/);
  assert.match(html, /data-store-i18n="requests"/);
  const js = read('commerce-store.js');
  assert.ok(js.includes("T('submit'"), 'submit button must be localized');
  assert.ok(js.includes("T('add'"), 'add button must be localized');
  assert.ok(js.includes('onChange('), 'labels must refresh when the locale changes');
});


test('locale mutation observer is idempotent and cannot recurse on same-value lang writes', () => {
  assert.match(src, /getAttribute\('lang'\) !== loc/);
  assert.match(src, /getAttribute\('dir'\) !== direction/);
  assert.match(src, /new MutationObserver\(function \(\) \{ refresh\(\); \}\)/);
  assert.match(src, /attributeFilter: \['lang'\]/);
  assert.doesNotMatch(src, /setAttribute\('lang', loc\);\s*document\.documentElement\.setAttribute\('dir', RTL/);
});

test('the locale layer is same-origin and injection-free', () => {
  assert.ok(!/innerHTML/.test(src));
  assert.ok(!/\beval\s*\(/.test(src));
  assert.ok(!/https:\/\//.test(src));
  assert.ok(!/https:\/\//.test(read('store-spot.css')));
  assert.ok(!/https:\/\//.test(read('commerce-store.html')));
});

test('RTL is honoured and the Arabic notice provenance stays a machine translation', () => {
  assert.match(src, /RTL = \['ar','fa','ur'/);
  assert.match(src, /document\.documentElement\.setAttribute\('dir'/);
  assert.match(src, /MACHINE TRANSLATIONS/);
  assert.match(src, /opscore:localechange/);
});
