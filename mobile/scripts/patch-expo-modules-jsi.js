'use strict';

const fs = require('node:fs');
const path = require('node:path');

const EXPECTED_VERSION = '58.0.24';
const MOBILE_ROOT = path.resolve(__dirname, '..');
const PACKAGE_PATH = path.join('node_modules', 'expo-modules-jsi', 'package.json');
const SOURCE_PATH = path.join(
  'node_modules',
  'expo-modules-jsi',
  'apple',
  'Sources',
  'ExpoModulesJSI',
  'Runtime',
  'Values',
  'JavaScriptObject.swift'
);

const ORIGINAL_SLOT = 'nonisolated(unsafe) let slot = buffer.baseAddress!';
const PATCHED_SLOT = 'let slotPointer = UncheckedSendable(slot)';
const ORIGINAL_CAPTURE = 'try encode(JavaScriptValue.Slot(slot), runtime)';
const PATCHED_CAPTURE = 'try encode(JavaScriptValue.Slot(slotPointer.value), runtime)';

function countOccurrences(source, needle) {
  return source.split(needle).length - 1;
}

function applyPatch(root = MOBILE_ROOT) {
  const packageFile = path.join(root, PACKAGE_PATH);
  const sourceFile = path.join(root, SOURCE_PATH);

  if (!fs.existsSync(packageFile)) {
    throw new Error('EXPO_MODULES_JSI_PACKAGE_NOT_FOUND: expected installed dependency at ' + packageFile);
  }

  let packageJson;
  try {
    packageJson = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
  } catch (error) {
    throw new Error('EXPO_MODULES_JSI_PACKAGE_JSON_INVALID: ' + error.message);
  }

  if (packageJson.version !== EXPECTED_VERSION) {
    throw new Error(
      'EXPO_MODULES_JSI_VERSION_UNSUPPORTED: expected ' + EXPECTED_VERSION +
      ', found ' + String(packageJson.version)
    );
  }

  if (!fs.existsSync(sourceFile)) {
    throw new Error('EXPO_MODULES_JSI_SOURCE_NOT_FOUND: expected source at ' + sourceFile);
  }

  const source = fs.readFileSync(sourceFile, 'utf8');
  const alreadyPatched = source.includes(PATCHED_SLOT) && source.includes(PATCHED_CAPTURE);
  if (alreadyPatched) {
    if (source.includes(ORIGINAL_SLOT) || source.includes(ORIGINAL_CAPTURE)) {
      throw new Error('EXPO_MODULES_JSI_PARTIAL_PATCH: both original and patched pointer paths are present');
    }
    return 'already-patched';
  }

  if (source.includes(PATCHED_SLOT) || source.includes(PATCHED_CAPTURE)) {
    throw new Error('EXPO_MODULES_JSI_PARTIAL_PATCH: refusing to modify a partially patched source');
  }

  if (countOccurrences(source, ORIGINAL_SLOT) !== 1 || countOccurrences(source, ORIGINAL_CAPTURE) !== 1) {
    throw new Error(
      'EXPO_MODULES_JSI_SOURCE_SHAPE_UNSUPPORTED: expected exactly one known Swift pointer declaration and capture'
    );
  }

  const updated = source
    .replace(
      ORIGINAL_SLOT,
      [
        'let slot = buffer.baseAddress!',
        '    // Keep the pointer Sendable across the guaranteed-reference closure boundary.',
        '    // assumeIsolated executes synchronously on the JavaScript thread.',
        '    let slotPointer = UncheckedSendable(slot)'
      ].join('\n')
    )
    .replace(ORIGINAL_CAPTURE, PATCHED_CAPTURE);

  if (updated === source || updated.includes(ORIGINAL_SLOT) || !updated.includes(PATCHED_CAPTURE)) {
    throw new Error('EXPO_MODULES_JSI_PATCH_VALIDATION_FAILED: generated source did not match the expected transformation');
  }

  fs.writeFileSync(sourceFile, updated, 'utf8');
  return 'patched';
}

if (require.main === module) {
  try {
    const result = applyPatch();
    process.stdout.write('[opscore] expo-modules-jsi ' + EXPECTED_VERSION + ': ' + result + '\n');
  } catch (error) {
    process.stderr.write('[opscore] ' + error.message + '\n');
    process.exitCode = 1;
  }
}

module.exports = { applyPatch, EXPECTED_VERSION };
