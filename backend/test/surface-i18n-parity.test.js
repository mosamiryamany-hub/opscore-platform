/* codeql[js/html-constructed-from-input] test reads static HTML fixtures and asserts localization attributes */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const SURFACES = ['supply-chain.html', 'order-fulfillment.html', 'store.html', 'portal.html'];
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function stripMarkup(value) {
  return String(value || '').replace(new RegExp('<[^>]*>', 'g'), ' ').replace(/\s+/g, ' ').trim();
}

const en = JSON.parse(read('web/i18n/locales/en.json'));
const ar = JSON.parse(read('web/i18n/locales/ar.json'));

const flat = (o, pre = '') => Object.entries(o).flatMap(([k, v]) =>
  v && typeof v === 'object' ? flat(v, pre + k + '.') : [[pre + k, v]]);

test('every data-i18n key used by a surface exists in both en and ar', () => {
  const enKeys = new Set(flat(en).map(([k]) => k));
  const arKeys = new Set(flat(ar).map(([k]) => k));
  const missing = [];
  for (const f of SURFACES) {
    const html = read('web/' + f);
    for (const m of html.matchAll(/data-i18n(?:-placeholder|-aria-label|-title)?="([^"]+)"/g)) {
      const k = m[1];
      if (!enKeys.has(k)) missing.push('en:' + k + ' (' + f + ')');
      if (!arKeys.has(k)) missing.push('ar:' + k + '(' + f + ')');
    }
  }
  assert.deepEqual(missing, [], 'unresolved keys: ' + missing.join(', '));
});

test('en and ar expose the same surface key set (no drifting translations)', () => {
  assert.ok(en.surfaces && ar.surfaces, 'surfaces block required in both locales');
  assert.deepEqual(Object.keys(en.surfaces).sort(), Object.keys(ar.surfaces).sort());
  for (const [k, v] of Object.entries(ar.surfaces)) {
    assert.ok(String(v).trim().length > 0, 'empty arabic value for ' + k);
    assert.match(String(v), /[\u0600-\u06FF]/, 'arabic value for ' + k + ' is not arabic script');
  }
});

test('the loader switches direction to rtl for arabic', () => {
  const loader = read('web/i18n/i18n-loader.js');
  assert.match(loader, /RTL\s*=\s*new Set\(\[[^\]]*'ar'/);
  assert.match(loader, /documentElement\.dir\s*=/);
  assert.match(loader, /documentElement\.lang\s*=/);
});

test('all four independent surfaces localize every static heading, action and legend', () => {
  const missing = [];
  for (const file of SURFACES) {
    const html = read('web/' + file);
    for (const match of html.matchAll(new RegExp('<(h1|h2|h3|button|legend)\\b([^>]*)>([\\s\\S]*?)</\\1>', 'g'))) {
      const attrs = match[2];
      const inner = match[3];
      if (!/data-i18n=/.test(attrs) && !/data-i18n=/.test(inner)) {
        const text = stripMarkup(inner);
        if (text) missing.push(file + ': ' + match[1] + ' ' + text.slice(0, 80));
      }
    }
  }
  assert.deepEqual(missing, [], 'unlocalized static controls: ' + missing.join(' | '));
});

test('all visible form labels across the four surfaces use translated label spans', () => {
  const missing = [];
  for (const file of SURFACES) {
    const html = read('web/' + file);
    for (const match of html.matchAll(new RegExp('<label\\b([^>]*)>([\\s\\S]*?)</label>', 'g'))) {
      if (!/data-i18n=/.test(match[1]) && !/data-i18n=/.test(match[2])) {
        const text = stripMarkup(match[2]);
        if (text) missing.push(file + ': ' + text.slice(0, 80));
      }
    }
  }
  assert.deepEqual(missing, [], 'unlocalized form labels: ' + missing.join(' | '));
});

test('every form control accessible name follows the selected locale', () => {
  const missing = [];
  for (const file of SURFACES) {
    const html = read('web/' + file);
    for (const match of html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
      if (/aria-label=/.test(match[2]) && !/data-i18n-aria-label=/.test(match[2])) {
        missing.push(file + ': ' + match[0].slice(0, 100));
      }
    }
  }
  assert.deepEqual(missing, [], 'form controls with hard-coded accessible names: ' + missing.join(' | '));
});

test('dynamic surface messages reference existing English and Arabic keys', () => {
  const en = JSON.parse(read('web/i18n/locales/en.json'));
  const ar = JSON.parse(read('web/i18n/locales/ar.json'));
  const missing = [];
  for (const file of ['store.js', 'portal.js', 'supply-chain.js', 'order-fulfillment.js']) {
    const source = read('web/' + file);
    assert.match(source, /await window\.OpsCoreI18n\?\.ready/, file + ' must wait for the locale dictionary before rendering');
    for (const match of source.matchAll(/surfaces\.([A-Za-z][A-Za-z0-9]*)/g)) {
      const key = match[1];
      if (typeof en.surfaces[key] !== 'string' || typeof ar.surfaces[key] !== 'string') missing.push(file + ': ' + key);
    }
  }
  assert.deepEqual([...new Set(missing)], [], 'missing dynamic translation keys: ' + [...new Set(missing)].join(' | '));
});


test('all static explanatory paragraphs and navigation links are localized', () => {
  const missing = [];
  for (const file of SURFACES) {
    const html = read('web/' + file);
    for (const match of html.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/g)) {
      const text = stripMarkup(match[2]);
      if (text && !/data-i18n=/.test(match[1]) && !/data-i18n=/.test(match[2])) missing.push(file + ': paragraph ' + text.slice(0, 80));
    }
    for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
      const text = stripMarkup(match[2]);
      if (text && !/data-i18n=/.test(match[1]) && !/data-i18n=/.test(match[2])) missing.push(file + ': link ' + text.slice(0, 80));
    }
  }
  assert.deepEqual(missing, [], 'unlocalized copy: ' + missing.join(' | '));
});


test('human-readable select options are localized while currency codes remain canonical', () => {
  const missing = [];
  const currencyCodes = new Set(['USD', 'EUR', 'EGP', 'GBP', 'SAR', 'AED']);
  for (const file of SURFACES) {
    const html = read('web/' + file);
    for (const match of html.matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)) {
      const text = match[2].replace(/<[^>]*>/g, ' ').trim();
      if (text && !currencyCodes.has(text) && !/data-i18n=/.test(match[1]) && !/data-i18n=/.test(match[2])) {
        missing.push(file + ': ' + text);
      }
    }
  }
  assert.deepEqual(missing, [], 'unlocalized select options: ' + missing.join(' | '));
});


test('all static table headers across the four surfaces are localized', () => {
  const missing = [];
  for (const file of SURFACES) {
    const html = read('web/' + file);
    for (const match of html.matchAll(/<th\b([^>]*)>([\s\S]*?)<\/th>/g)) {
      const text = match[2].replace(/<[^>]*>/g, ' ').trim();
      if (text && !/data-i18n=/.test(match[1]) && !/data-i18n=/.test(match[2])) missing.push(file + ': ' + text);
    }
  }
  assert.deepEqual(missing, [], 'unlocalized table headers: ' + missing.join(' | '));
});


test('translated text nodes do not wrap child controls or navigation elements', () => {
  const unsafe = [];
  for (const file of SURFACES) {
    const html = read('web/' + file);
    for (const match of html.matchAll(/<([A-Za-z][\w-]*)\b([^>]*\bdata-i18n="[^"]+"[^>]*)>([\s\S]*?)<\/\1>/g)) {
      if (/<[A-Za-z][\w-]*\b/.test(match[3])) unsafe.push(file + ': ' + match[1] + ' contains nested markup');
    }
  }
  assert.deepEqual(unsafe, [], 'data-i18n must not replace nested interactive markup: ' + unsafe.join(' | '));
});
