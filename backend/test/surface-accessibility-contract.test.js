'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const SURFACES = ['supply-chain.html', 'order-fulfillment.html', 'store.html', 'portal.html'];
const read = (f) => fs.readFileSync(path.join(root, 'web', f), 'utf8');

function controls(html) {
  return [...html.matchAll(/<(input|select|textarea)\b[^>]*>/g)].map((m) => m[0]);
}
function hasName(tag, labelled) {
  if (/aria-label="[^"]+"/.test(tag) || /aria-labelledby="[^"]+"/.test(tag)) return true;
  const id = (tag.match(/\sid="([^"]+)"/) || [])[1];
  return Boolean(id && labelled.has(id));
}

for (const f of SURFACES) {
  test(f + ': every form control carries an accessible name', () => {
    const html = read(f);
    const labelled = new Set([...html.matchAll(/<label[^>]*for="([^"]+)"/g)].map((m) => m[1]));
    const unnamed = controls(html).filter((tag) => !hasName(tag, labelled));
    assert.deepEqual(unnamed, [], f + ' unnamed controls: ' + unnamed.slice(0, 3).join(' | '));
    assert.ok(controls(html).length >= 1, f + ' has no controls at all');
  });

  test(f + ': every section is a named landmark', () => {
    const html = read(f);
    const sections = [...html.matchAll(/<section[^>]*>/g)].map((m) => m[0]);
    const unnamed = sections.filter((s) => !/aria-label="[^"]+"|aria-labelledby="[^"]+"/.test(s));
    assert.deepEqual(unnamed, [], f + ' unnamed sections: ' + unnamed.join(' | '));
  });

  test(f + ': declares language and direction', () => {
    const html = read(f);
    assert.match(html, /<html[^>]+lang="/);
    assert.match(html, /<html[^>]+dir="/);
  });
}

test('warehouse console tabs are a real ARIA tablist', () => {
  const html = read('supply-chain.html');
  const tabs = [...html.matchAll(/<button[^>]*data-tab="[^"]+"[^>]*>/g)].map((m) => m[0]);
  assert.ok(tabs.length >= 4, 'expected the console tab set, found ' + tabs.length);
  for (const t of tabs) {
    assert.match(t, /role="tab"/);
    assert.match(t, /aria-selected="/);
    assert.match(t, /aria-label="[^"]+"/);
  }
});

test('the previously thinnest surfaces now exceed the measured a11y floor', () => {
  const wms = read('supply-chain.html');
  const desk = read('order-fulfillment.html');
  assert.ok((wms.match(/aria-/g) || []).length >= 15, 'WMS aria count regressed below 15');
  assert.ok((desk.match(/aria-/g) || []).length >= 8, 'desk aria count regressed below 8');
});
