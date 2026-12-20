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
