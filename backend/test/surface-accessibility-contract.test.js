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
    assert.match(t, /data-i18n="surfaces\.[A-Za-z]+"/, 'tab accessible name must come from its translated visible label');
  }
});

test('the previously thinnest surfaces now exceed the measured a11y floor', () => {
  const wms = read('supply-chain.html');
  const desk = read('order-fulfillment.html');
  assert.ok((wms.match(/aria-/g) || []).length >= 15, 'WMS aria count regressed below 15');
  assert.ok((desk.match(/aria-/g) || []).length >= 8, 'desk aria count regressed below 8');
});

test('warehouse tabs implement roving tabindex, one selected tab, and focusable panels', () => {
  const html = read('supply-chain.html');
  const tabs = [...html.matchAll(/<button[^>]*role="tab"[^>]*>/g)].map(match => match[0]);
  const selected = tabs.filter(tag => /aria-selected="true"/.test(tag));
  const tabbable = tabs.filter(tag => /tabindex="0"/.test(tag));
  assert.equal(tabs.length, 5);
  assert.equal(selected.length, 1, 'exactly one warehouse tab must be selected initially');
  assert.equal(tabbable.length, 1, 'exactly one warehouse tab belongs in the tab sequence');
  for (const tag of tabs) assert.match(tag, /aria-controls="tab-[^"]+"/);
  const panels = [...html.matchAll(/<section[^>]*role="tabpanel"[^>]*>/g)].map(match => match[0]);
  assert.equal(panels.length, 5);
  for (const panel of panels) assert.match(panel, /tabindex="0"/);
  const visiblePanels = panels.filter(panel => !/\shidden(?:\s|>)/.test(panel));
  assert.equal(visiblePanels.length, 1, 'exactly one tab panel must be visible initially');
  assert.match(visiblePanels[0], /id="tab-inventory"/);
  for (const panel of panels.filter(panel => panel !== visiblePanels[0])) assert.match(panel, /\shidden(?:\s|>)/);
});

test('shared warehouse tab controller supports ArrowLeft, ArrowRight, Home and End without synthetic clicks', () => {
  const controller = read('surface-state.js');
  assert.match(controller, /event\.key === 'ArrowRight'/);
  assert.match(controller, /event\.key === 'ArrowLeft'/);
  assert.match(controller, /event\.key === 'Home'/);
  assert.match(controller, /event\.key === 'End'/);
  assert.match(controller, /event\.preventDefault\(\)/);
  assert.match(controller, /setAttribute\('aria-selected', selected \? 'true' : 'false'\)/);
  assert.match(controller, /tab\.tabIndex = selected \? 0 : -1/);
  assert.match(controller, /tabs\[i\]\.classList\.toggle\('active', selected\)/);
  assert.match(controller, /var panelScope = list\.parentElement \|\| list/);
  assert.match(controller, /panels\[p\]\.hidden = panels\[p\]\.id !== panelId/);
  assert.match(controller, /tab\.focus\(\)/);
  assert.match(controller, /document\.documentElement\.dir === 'rtl'/);
  assert.match(controller, /typeof document === 'undefined'/);
  assert.doesNotMatch(controller, /tab\.click\(\)/, 'keyboard activation must not re-enter synthetic click handlers');
});

test('browser audit waits for warehouse session bootstrap and verifies RTL keyboard direction', () => {
  const audit = fs.readFileSync(path.join(root, 'scripts', 'ui-browser-audit.js'), 'utf8');
  assert.match(audit, /loginMessage/);
  assert.match(audit, /warehouse-tab-rtl-arrow-right/);
  assert.match(audit, /rtlRight\.focused !== 'cycle-counts-tab'/);
});
