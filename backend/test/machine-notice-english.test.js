'use strict';
/* The machine-translation provenance notice beside the language selector must
 * always render the fixed English statement, for every UI locale. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const LOADER = path.join(__dirname, '..', 'web', 'i18n', 'i18n-loader.js');
const source = fs.readFileSync(LOADER, 'utf8');

function loadNoticeModule() {
  const map = source.match(/const MACHINE_NOTICE = \{[\s\S]*?\n  \};/);
  const fn = source.match(/function machineNotice\([^)]*\) \{[\s\S]*?\n  \}/);
  assert.ok(map, 'MACHINE_NOTICE map must exist in the loader');
  assert.ok(fn, 'machineNotice function must exist in the loader');
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(map[0].replace(/^const /, 'var ') + '\n' + fn[0].replace(/^  function /, 'function ') + '\nthis.__notice = machineNotice; this.__map = MACHINE_NOTICE;', sandbox);
  return sandbox;
}

test('machine-translation notice renders English for Arabic and English locales alike', () => {
  const mod = loadNoticeModule();
  const english = mod.__map.en;
  assert.ok(typeof english === 'string' && english.length > 10, 'English notice must be present');
  assert.match(english, /machine-generated/i);
  for (const code of ['en', 'ar', 'ar-EG', 'fa', 'ur', 'zh', undefined]) {
    assert.equal(mod.__notice(code), english, `notice for ${String(code)} must be the English statement`);
  }
});

test('the notice function no longer dispatches on the active locale', () => {
  const fn = source.match(/function machineNotice\([^)]*\) \{[\s\S]*?\n  \}/)[0];
  assert.doesNotMatch(fn, /MACHINE_NOTICE\[selected\]/);
  assert.doesNotMatch(fn, /MACHINE_NOTICE\[base\]/);
  assert.match(fn, /return MACHINE_NOTICE\.en \|\|/);
});

test('loader keeps the audit-required hooks (map, applyNotice textContent rendering)', () => {
  assert.match(source, /element\.textContent = machineNotice\(locale\)/);
  assert.match(source, /const MACHINE_NOTICE =/);
  assert.match(source, /data-i18n-machine-notice/);
});
