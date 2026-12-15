'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { applyPatch, EXPECTED_VERSION } = require('./patch-expo-modules-jsi');

const SOURCE_RELATIVE_PATH = path.join(
  'node_modules',
  'expo-modules-jsi',
  'apple',
  'Sources',
  'ExpoModulesJSI',
  'Runtime',
  'Values',
  'JavaScriptObject.swift'
);

function fixtureSource() {
  return [
    'private func withEncodedValue() {',
    '  try withUnsafeTemporaryAllocation(of: facebook.jsi.Value.self, capacity: 1) { buffer in',
    '    // The isolated closure below runs synchronously on this thread.',
    '    nonisolated(unsafe) let slot = buffer.baseAddress!',
    '    expo.emplaceUndefined(slot)',
    '    defer { expo.destroyValues(slot, 1) }',
    '    try runtime._withUnsafeGuaranteedRef { runtime in',
    '      try JavaScriptActor.assumeIsolated {',
    '        try encode(JavaScriptValue.Slot(slot), runtime)',
    '      }',
    '    }',
    '    body(slot.pointee)',
    '  }',
    '}',
    ''
  ].join('\n');
}

function makeFixture(t, version = EXPECTED_VERSION, source = fixtureSource()) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-expo-jsi-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const packagePath = path.join(root, 'node_modules', 'expo-modules-jsi', 'package.json');
  const sourcePath = path.join(root, SOURCE_RELATIVE_PATH);
  fs.mkdirSync(path.dirname(packagePath), { recursive: true });
  fs.mkdirSync(path.dirname(sourcePath), { recursive: true });
  fs.writeFileSync(packagePath, JSON.stringify({ name: 'expo-modules-jsi', version }), 'utf8');
  fs.writeFileSync(sourcePath, source, 'utf8');
  return { root, sourcePath };
}

test('patches the pinned ExpoModulesJSI pointer capture without changing runtime flow', (t) => {
  const f = makeFixture(t);
  assert.equal(applyPatch(f.root), 'patched');

  const updated = fs.readFileSync(f.sourcePath, 'utf8');
  assert.match(updated, /let slot = buffer\.baseAddress!/);
  assert.match(updated, /let slotPointer = UncheckedSendable\(slot\)/);
  assert.match(updated, /JavaScriptValue\.Slot\(slotPointer\.value\)/);
  assert.match(updated, /body\(slot\.pointee\)/);
  assert.doesNotMatch(updated, /nonisolated\(unsafe\) let slot/);
});

test('is idempotent and leaves an already-patched source byte-for-byte unchanged', (t) => {
  const f = makeFixture(t);
  assert.equal(applyPatch(f.root), 'patched');
  const once = fs.readFileSync(f.sourcePath, 'utf8');

  assert.equal(applyPatch(f.root), 'already-patched');
  assert.equal(fs.readFileSync(f.sourcePath, 'utf8'), once);
});

test('fails closed when the installed ExpoModulesJSI version differs from the lockfile pin', (t) => {
  const f = makeFixture(t, '58.0.25');
  assert.throws(() => applyPatch(f.root), /EXPO_MODULES_JSI_VERSION_UNSUPPORTED/);
  assert.equal(fs.readFileSync(f.sourcePath, 'utf8'), fixtureSource());
});

test('fails closed when upstream changes the Swift source shape', (t) => {
  const unexpected = fixtureSource().replace(
    'nonisolated(unsafe) let slot = buffer.baseAddress!',
    'let changedSlot = buffer.baseAddress!'
  );
  const f = makeFixture(t, EXPECTED_VERSION, unexpected);
  assert.throws(() => applyPatch(f.root), /EXPO_MODULES_JSI_SOURCE_SHAPE_UNSUPPORTED/);
  assert.equal(fs.readFileSync(f.sourcePath, 'utf8'), unexpected);
});

test('fails closed rather than accepting a partially applied pointer patch', (t) => {
  const partial = fixtureSource().replace(
    'nonisolated(unsafe) let slot = buffer.baseAddress!',
    'let slot = buffer.baseAddress!\n    let slotPointer = UncheckedSendable(slot)'
  );
  const f = makeFixture(t, EXPECTED_VERSION, partial);
  assert.throws(() => applyPatch(f.root), /EXPO_MODULES_JSI_PARTIAL_PATCH/);
  assert.equal(fs.readFileSync(f.sourcePath, 'utf8'), partial);
});
