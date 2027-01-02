'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const modulePath = path.resolve(__dirname, '..', 'web', 'surface-state.js');

test('shared surface-state module loads in Node without a DOM global', () => {
  const result = spawnSync(process.execPath, ['-e', 'require(' + JSON.stringify(modulePath) + ')'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test('warehouse keyboard controller keeps focus, selection, roving tabindex and panels synchronized in LTR and RTL', () => {
  const previousDocument = global.document;
  const previousModule = require.cache[require.resolve(modulePath)];
  try {
    const panels = Array.from({ length: 5 }, (_, index) => ({
      id: ['tab-inventory', 'tab-warehouses', 'tab-suppliers', 'tab-transfers', 'tab-cycle-counts'][index],
      hidden: index !== 0
    }));
    let tabs = [];
    let keydown;
    let syntheticClicks = 0;
    const parent = { querySelectorAll: selector => selector === '[role="tabpanel"]' ? panels : [] };
    const list = {
      parentElement: parent,
      querySelectorAll: selector => selector === '[role="tab"]' ? tabs : []
    };
    global.document = {
      documentElement: { dir: 'ltr' },
      activeElement: null,
      addEventListener(type, handler, capture) {
        assert.equal(type, 'keydown');
        assert.equal(capture, true);
        keydown = handler;
      }
    };
    const ids = ['inventory-tab', 'warehouses-tab', 'suppliers-tab', 'transfers-tab', 'cycle-counts-tab'];
    tabs = ids.map((id, index) => {
      const attrs = new Map([
        ['aria-controls', panels[index].id],
        ['aria-selected', index === 0 ? 'true' : 'false']
      ]);
      const classes = new Set(index === 0 ? ['active'] : []);
      return {
        id,
        tabIndex: index === 0 ? 0 : -1,
        classList: {
          toggle(name, force) {
            if (force) classes.add(name);
            else classes.delete(name);
          },
          contains(name) { return classes.has(name); }
        },
        getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
        setAttribute(name, value) { attrs.set(name, String(value)); },
        closest(selector) {
          if (selector === '[role="tab"]') return this;
          if (selector === '[role="tablist"]') return list;
          return null;
        },
        focus() { global.document.activeElement = this; },
        click() { syntheticClicks += 1; }
      };
    });
    delete require.cache[require.resolve(modulePath)];
    require(modulePath);
    assert.equal(typeof keydown, 'function', 'browser controller must register its capture-phase key handler');

    function press(index, key) {
      let prevented = false;
      let stopped = false;
      keydown({
        key,
        target: tabs[index],
        preventDefault() { prevented = true; },
        stopImmediatePropagation() { stopped = true; }
      });
      return { prevented, stopped };
    }
    function assertSelected(index) {
      assert.equal(global.document.activeElement, tabs[index]);
      assert.equal(tabs[index].getAttribute('aria-selected'), 'true');
      assert.equal(tabs[index].tabIndex, 0);
      assert.equal(tabs[index].classList.contains('active'), true);
      assert.equal(panels[index].hidden, false);
      for (let i = 0; i < tabs.length; i++) {
        if (i === index) continue;
        assert.equal(tabs[i].getAttribute('aria-selected'), 'false');
        assert.equal(tabs[i].tabIndex, -1);
        assert.equal(tabs[i].classList.contains('active'), false);
        assert.equal(panels[i].hidden, true);
      }
    }

    assert.deepEqual(press(0, 'ArrowRight'), { prevented: true, stopped: true });
    assertSelected(1);
    press(1, 'ArrowLeft');
    assertSelected(0);
    press(0, 'End');
    assertSelected(4);
    press(4, 'Home');
    assertSelected(0);

    global.document.documentElement.dir = 'rtl';
    press(0, 'ArrowRight');
    assertSelected(4);
    press(4, 'ArrowLeft');
    assertSelected(0);
    assert.equal(syntheticClicks, 0, 'keyboard navigation must not dispatch synthetic click events');
  } finally {
    if (previousDocument === undefined) delete global.document;
    else global.document = previousDocument;
    delete require.cache[require.resolve(modulePath)];
    if (previousModule) require.cache[require.resolve(modulePath)] = previousModule;
  }
});
