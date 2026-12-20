'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const SURFACES = ['store.html', 'portal.html', 'order-fulfillment.html', 'supply-chain.html'];
const read = (f) => fs.readFileSync(path.join(root, 'web', f), 'utf8');

test('the shared surface-state module is served as a real asset', () => {
  assert.equal(fs.existsSync(path.join(root, 'web', 'surface-state.js')), true);
  const m = read('surface-state.js');
  assert.match(m, /setState/);
  for (const s of ['loading', 'empty', 'error']) assert.match(m, new RegExp("'" + s + "'"));
});

for (const f of SURFACES) {
  test(f + ' loads the shared state module and degrades without JavaScript', () => {
    const html = read(f);
    assert.match(html, /<script src="\/surface-state\.js"/, f + ' must load surface-state.js');
    assert.match(html, /<noscript>/, f + ' must carry a <noscript> fallback');
    assert.match(html, /role="alert"/, f + ' noscript fallback must be assertive');
  });
}

test('every surface is language- and direction-tagged for i18n/RTL', () => {
  for (const f of SURFACES) {
    const html = read(f);
    assert.match(html, /<html[^>]+lang="[a-z-]+"/i, f + ' missing lang');
    assert.match(html, /<html[^>]+dir="(auto|ltr|rtl)"/i, f + ' missing dir');
  }
});
