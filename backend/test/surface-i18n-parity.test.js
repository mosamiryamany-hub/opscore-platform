'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const SURFACES = ['supply-chain.html', 'order-fulfillment.html', 'store.html', 'portal.html'];
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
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
    for (const match of html.matchAll(/<(h1|h2|h3|button|legend)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
      const attrs = match[2];
      const inner = match[3];
      if (!/data-i18n=/.test(attrs) && !/data-i18n=/.test(inner)) {
        const text = inner.replace(/<[^>]*>/g, '').trim();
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
    for (const match of html.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/g)) {
      if (!/data-i18n=/.test(match[1]) && !/data-i18n=/.test(match[2])) {
        const text = match[2].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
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
    for (const match of html.matchAll(/<(input|select|textarea)\\b([^>]*)>/g)) {
      if (/aria-label=/.test(match[2]) && !/data-i18n-aria-label=/.test(match[2])) {
        missing.push(file + ': ' + match[0].slice(0, 100));
      }
    }
  }
  assert.deepEqual(missing, [], 'form controls with hard-coded accessible names: ' + missing.join(' | '));
});
