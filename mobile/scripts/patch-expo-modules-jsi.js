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

const EXPECTED_EXPO_NETWORK_VERSION = '58.0.6';
const NETWORK_PACKAGE_PATH = path.join('node_modules', 'expo-network', 'package.json');
const NETWORK_MODULE_PATH = path.join('node_modules', 'expo-network', 'ios', 'NetworkModule.swift');
const NETWORK_TYPE_PATH = path.join('node_modules', 'expo-network', 'ios', 'NetworkType.swift');

const NETWORK_ORIGINAL_HANDLER = `monitor.pathUpdateHandler = { [weak self] path in
      guard let self else {
        return
      }
      self.emitNetworkStateChange(path: path)
    }`;
const NETWORK_PATCHED_HANDLER = `let moduleReference = WeakNetworkModuleReference(self)
    monitor.pathUpdateHandler = { path in
      moduleReference.value?.emitNetworkStateChange(path: path)
    }`;
const NETWORK_ORIGINAL_TEMP_PATH = '    var tempPath: NWPath?';
const NETWORK_PATCHED_TEMP_PATH = '    let tempPath = LockedNetworkPath()';
const NETWORK_ORIGINAL_TEMP_ASSIGNMENT = '      tempPath = updatedPath';
const NETWORK_PATCHED_TEMP_ASSIGNMENT = '      tempPath.set(updatedPath)';
const NETWORK_ORIGINAL_TEMP_RETURN = '    return tempPath\n';
const NETWORK_PATCHED_TEMP_RETURN = '    return tempPath.get()';
const NETWORK_ORIGINAL_ALL_CASES = '  public static var allCases: [NWInterface.InterfaceType] = [';
const NETWORK_PATCHED_ALL_CASES = '  public static let allCases: [NWInterface.InterfaceType] = [';

const NETWORK_HELPERS = `import Foundation

private final class WeakNetworkModuleReference: @unchecked Sendable {
  private let lock = NSLock()
  private weak var storage: NetworkModule?

  init(_ module: NetworkModule) {
    storage = module
  }

  var value: NetworkModule? {
    lock.lock()
    defer { lock.unlock() }
    return storage
  }
}

private final class LockedNetworkPath: @unchecked Sendable {
  private let lock = NSLock()
  private var storage: NWPath?

  func set(_ path: NWPath) {
    lock.lock()
    defer { lock.unlock() }
    storage = path
  }

  func get() -> NWPath? {
    lock.lock()
    defer { lock.unlock() }
    return storage
  }
}

`;

function applyExpoNetworkPatch(root = MOBILE_ROOT) {
  const packageFile = path.join(root, NETWORK_PACKAGE_PATH);
  const moduleFile = path.join(root, NETWORK_MODULE_PATH);
  const typeFile = path.join(root, NETWORK_TYPE_PATH);

  for (const [label, file] of [
    ['EXPO_NETWORK_PACKAGE_NOT_FOUND', packageFile],
    ['EXPO_NETWORK_MODULE_NOT_FOUND', moduleFile],
    ['EXPO_NETWORK_TYPE_NOT_FOUND', typeFile]
  ]) {
    if (!fs.existsSync(file)) throw new Error(label + ': expected installed dependency file at ' + file);
  }

  let packageJson;
  try {
    packageJson = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
  } catch (error) {
    throw new Error('EXPO_NETWORK_PACKAGE_JSON_INVALID: ' + error.message);
  }

  if (packageJson.version !== EXPECTED_EXPO_NETWORK_VERSION) {
    throw new Error(
      'EXPO_NETWORK_VERSION_UNSUPPORTED: expected ' + EXPECTED_EXPO_NETWORK_VERSION +
      ', found ' + String(packageJson.version)
    );
  }

  let moduleSource = fs.readFileSync(moduleFile, 'utf8');
  let typeSource = fs.readFileSync(typeFile, 'utf8');
  const helperMarkers = [
    'private final class WeakNetworkModuleReference: @unchecked Sendable',
    'private final class LockedNetworkPath: @unchecked Sendable'
  ];
  const helperPresent = helperMarkers.every(marker => moduleSource.includes(marker));
  const helperPartiallyPatched = helperMarkers.some(marker => moduleSource.includes(marker));
  const handlerPatched = moduleSource.includes(NETWORK_PATCHED_HANDLER);
  const tempPathMarkers = [
    NETWORK_PATCHED_TEMP_PATH,
    NETWORK_PATCHED_TEMP_ASSIGNMENT,
    NETWORK_PATCHED_TEMP_RETURN
  ];
  const tempPathPatched = tempPathMarkers.every(marker => moduleSource.includes(marker));
  const tempPathPartiallyPatched = tempPathMarkers.some(marker => moduleSource.includes(marker));
  const allCasesPatched = typeSource.includes(NETWORK_PATCHED_ALL_CASES);

  if (helperPresent && handlerPatched && tempPathPatched && allCasesPatched) {
    if (moduleSource.includes(NETWORK_ORIGINAL_HANDLER)
      || moduleSource.includes(NETWORK_ORIGINAL_TEMP_PATH)
      || moduleSource.includes(NETWORK_ORIGINAL_TEMP_ASSIGNMENT)
      || moduleSource.includes(NETWORK_ORIGINAL_TEMP_RETURN)
      || typeSource.includes(NETWORK_ORIGINAL_ALL_CASES)) {
      throw new Error('EXPO_NETWORK_PARTIAL_PATCH: original and patched concurrency paths coexist');
    }
    return 'already-patched';
  }

  if (helperPartiallyPatched || handlerPatched || tempPathPartiallyPatched || allCasesPatched) {
    throw new Error('EXPO_NETWORK_PARTIAL_PATCH: refusing to modify a partially patched dependency');
  }

  for (const [label, source, needle] of [
    ['handler', moduleSource, NETWORK_ORIGINAL_HANDLER],
    ['temp path declaration', moduleSource, NETWORK_ORIGINAL_TEMP_PATH],
    ['temp path assignment', moduleSource, NETWORK_ORIGINAL_TEMP_ASSIGNMENT],
    ['temp path return', moduleSource, NETWORK_ORIGINAL_TEMP_RETURN],
    ['NetworkType.allCases', typeSource, NETWORK_ORIGINAL_ALL_CASES]
  ]) {
    if (countOccurrences(source, needle) !== 1) {
      throw new Error('EXPO_NETWORK_SOURCE_SHAPE_UNSUPPORTED: expected exactly one ' + label);
    }
  }

  const importAnchor = 'import Network\n';
  if (countOccurrences(moduleSource, importAnchor) !== 1) {
    throw new Error('EXPO_NETWORK_IMPORT_SHAPE_UNSUPPORTED: expected one Network import');
  }

  moduleSource = moduleSource
    .replace(importAnchor, importAnchor + NETWORK_HELPERS)
    .replace(NETWORK_ORIGINAL_HANDLER, NETWORK_PATCHED_HANDLER)
    .replace(NETWORK_ORIGINAL_TEMP_PATH, NETWORK_PATCHED_TEMP_PATH)
    .replace(NETWORK_ORIGINAL_TEMP_ASSIGNMENT, NETWORK_PATCHED_TEMP_ASSIGNMENT)
    .replace(NETWORK_ORIGINAL_TEMP_RETURN, NETWORK_PATCHED_TEMP_RETURN);
  typeSource = typeSource.replace(NETWORK_ORIGINAL_ALL_CASES, NETWORK_PATCHED_ALL_CASES);

  if (!moduleSource.includes(NETWORK_HELPERS.trim())
    || !moduleSource.includes(NETWORK_PATCHED_HANDLER)
    || !moduleSource.includes(NETWORK_PATCHED_TEMP_ASSIGNMENT)
    || !moduleSource.includes(NETWORK_PATCHED_TEMP_RETURN)
    || !typeSource.includes(NETWORK_PATCHED_ALL_CASES)
    || moduleSource.includes(NETWORK_ORIGINAL_HANDLER)
    || moduleSource.includes(NETWORK_ORIGINAL_TEMP_PATH)
    || moduleSource.includes(NETWORK_ORIGINAL_TEMP_ASSIGNMENT)
    || moduleSource.includes(NETWORK_ORIGINAL_TEMP_RETURN)
    || typeSource.includes(NETWORK_ORIGINAL_ALL_CASES)) {
    throw new Error('EXPO_NETWORK_PATCH_VALIDATION_FAILED: generated source did not match the expected transformation');
  }

  fs.writeFileSync(moduleFile, moduleSource, 'utf8');
  fs.writeFileSync(typeFile, typeSource, 'utf8');
  return 'patched';
}

module.exports = { applyPatch, applyExpoNetworkPatch, EXPECTED_VERSION, EXPECTED_EXPO_NETWORK_VERSION };

if (require.main === module) {
  try {
    const jsiResult = applyPatch();
    process.stdout.write('[opscore] expo-modules-jsi ' + EXPECTED_VERSION + ': ' + jsiResult + '\n');
    const networkResult = applyExpoNetworkPatch();
    process.stdout.write('[opscore] expo-network ' + EXPECTED_EXPO_NETWORK_VERSION + ': ' + networkResult + '\n');
  } catch (error) {
    process.stderr.write('[opscore] ' + error.message + '\n');
    process.exitCode = 1;
  }
}
