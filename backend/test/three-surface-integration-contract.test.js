'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const web = path.join(__dirname, '..', 'web');
const read = (name) => fs.readFileSync(path.join(web, name), 'utf8');
const surfaces = [
  { name: 'store', html: 'store.html', marker: 'store', own: 'store.js', other: ['/portal.html', '/supply-chain.html'] },
  { name: 'warehouse', html: 'supply-chain.html', marker: 'warehouse', own: 'supply-chain.js', other: ['/store.html', '/portal.html'] },
  { name: 'customer portal', html: 'portal.html', marker: 'customer-portal', own: 'portal.js', other: ['/store.html', '/supply-chain.html'] }
];

test('store, warehouse and customer portal remain three separately identified web surfaces', () => {
  const markers = surfaces.map((s) => {
    const html = read(s.html);
    const match = html.match(/data-opscore-surface="([^"]+)"/);
    assert.ok(match, s.name + ' must declare its surface identity');
    assert.equal(match[1], s.marker);
    assert.match(html, new RegExp('<script src="/' + s.own.replace('.', '\\.') + '"'));
    return match[1];
  });
  assert.equal(new Set(markers).size, 3, 'surface identities must never collapse into one application');
});

for (const surface of surfaces) {
  test(surface.name + ' links to the other two independent modules', () => {
    const html = read(surface.html);
    for (const href of surface.other) assert.ok(html.includes('href="' + href + '"'), surface.name + ' is missing module link ' + href);
    assert.ok(html.includes('href="/"'), surface.name + ' must retain navigation to the OpsCore home');
    assert.ok(html.includes('/branding.js'), surface.name + ' must retain shared OpsCore branding');
    assert.ok(html.includes('/styles.css'), surface.name + ' must retain shared design system');
  });
}

test('the OpsCore home remains the shared entry point to all three independent modules', () => {
  const home = read('index.html');
  for (const href of ['/store.html', '/supply-chain.html', '/portal.html']) {
    assert.ok(home.includes('href="' + href + '"'), 'home is missing ' + href);
  }
});

test('each module keeps its own client controller rather than loading another module controller', () => {
  const pages = surfaces.map((s) => [s.html, s.own]);
  for (const [htmlPath, ownScript] of pages) {
    const html = read(htmlPath);
    for (const other of surfaces.map((s) => s.own).filter((name) => name !== ownScript)) {
      assert.equal(html.includes('src="/' + other + '"'), false, htmlPath + ' must not load ' + other);
    }
  }
});

test('warehouse navigation exposes complete accessible tab and panel relationships', () => {
  const html = read('supply-chain.html');
  assert.match(html, /<nav class="sc-tabs" role="tablist"/);
  for (const key of ['inventory', 'warehouses', 'suppliers', 'procurement', 'cycle-counts']) {
    const panel = 'tab-' + key;
    assert.match(html, new RegExp('<button(?=[^>]*id="' + key + '-tab")(?=[^>]*role="tab")(?=[^>]*aria-controls="' + panel + '")[^>]*>'));
    assert.match(html, new RegExp('<section[^>]*id="' + panel + '"[^>]*role="tabpanel"[^>]*aria-labelledby="' + key + '-tab"'));
  }
});
