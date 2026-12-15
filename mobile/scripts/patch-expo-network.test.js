'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
  applyExpoNetworkPatch,
  EXPECTED_EXPO_NETWORK_VERSION
} = require('./patch-expo-modules-jsi');

const MODULE_RELATIVE_PATH = path.join(
  'node_modules', 'expo-network', 'ios', 'NetworkModule.swift'
);
const TYPE_RELATIVE_PATH = path.join(
  'node_modules', 'expo-network', 'ios', 'NetworkType.swift'
);

function moduleFixture() {
  return [
    'import ExpoModulesCore',
    'import Network',
    '',
    'public final class NetworkModule: Module {',
    '  private var monitor: NWPathMonitor?',
    '  private let monitorQueue = DispatchQueue.global(qos: .default)',
    '  private func setupNetworkMonitoring() {',
    '    stopNetworkMonitoring()',
    '    let monitor = NWPathMonitor()',
    '    monitor.pathUpdateHandler = { [weak self] path in',
    '      guard let self else {',
    '        return',
    '      }',
    '      self.emitNetworkStateChange(path: path)',
    '    }',
    '    monitor.start(queue: monitorQueue)',
    '    self.monitor = monitor',
    '  }',
    '  private func getNetworkPathAsync() -> NWPath? {',
    '    let tempMonitor = NWPathMonitor()',
    '    var tempPath: NWPath?',
    '    let semaphore = DispatchSemaphore(value: 0)',
    '    tempMonitor.pathUpdateHandler = { updatedPath in',
    '      tempPath = updatedPath',
    '      semaphore.signal()',
    '    }',
    '    tempMonitor.start(queue: monitorQueue)',
    '    let result = semaphore.wait(timeout: .now() + 5)',
    '    tempMonitor.cancel()',
    '    if result == .timedOut { return nil }',
    '    return tempPath',
    '  }',
    '  private func emitNetworkStateChange(path: NWPath) {}',
    '}',
    ''
  ].join('\n');
}

function typeFixture() {
  return [
    'import Network',
    '',
    'extension NWInterface.InterfaceType: CaseIterable {',
    '  public static var allCases: [NWInterface.InterfaceType] = [',
    '    .other, .wifi, .cellular, .loopback, .wiredEthernet,',
    '  ]',
    '}',
    ''
  ].join('\n');
}

function makeFixture(t, version = EXPECTED_EXPO_NETWORK_VERSION, module = moduleFixture(), type = typeFixture()) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-expo-network-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const packagePath = path.join(root, 'node_modules', 'expo-network', 'package.json');
  const modulePath = path.join(root, MODULE_RELATIVE_PATH);
  const typePath = path.join(root, TYPE_RELATIVE_PATH);

  fs.mkdirSync(path.dirname(packagePath), { recursive: true });
  fs.mkdirSync(path.dirname(modulePath), { recursive: true });
  fs.writeFileSync(packagePath, JSON.stringify({ name: 'expo-network', version }), 'utf8');
  fs.writeFileSync(modulePath, module, 'utf8');
  fs.writeFileSync(typePath, type, 'utf8');

  return { root, modulePath, typePath };
}

test('patches the pinned Expo Network Sendable, captured-path and CaseIterable issues', (t) => {
  const f = makeFixture(t);
  assert.equal(applyExpoNetworkPatch(f.root), 'patched');

  const module = fs.readFileSync(f.modulePath, 'utf8');
  const type = fs.readFileSync(f.typePath, 'utf8');

  assert.match(module, /WeakNetworkModuleReference: @unchecked Sendable/);
  assert.match(module, /private let lock = NSLock\(\)[\s\S]*?private weak var storage: NetworkModule\?/);
  assert.match(module, /var value: NetworkModule\? \{\s*lock\.lock\(\)\s*defer \{ lock\.unlock\(\) \}\s*return storage\s*\}/);
  assert.match(module, /LockedNetworkPath: @unchecked Sendable/);
  assert.match(module, /let moduleReference = WeakNetworkModuleReference\(self\)/);
  assert.doesNotMatch(module, /\[weak self\] path in/);
  assert.match(module, /let tempPath = LockedNetworkPath\(\)/);
  assert.match(module, /tempPath\.set\(updatedPath\)/);
  assert.match(module, /return tempPath\.get\(\)/);
  assert.doesNotMatch(module, /var tempPath: NWPath\?/);
  assert.match(type, /public static let allCases:/);
  assert.doesNotMatch(type, /public static var allCases:/);
});

test('is idempotent and preserves the patched Expo Network sources', (t) => {
  const f = makeFixture(t);
  assert.equal(applyExpoNetworkPatch(f.root), 'patched');
  const moduleOnce = fs.readFileSync(f.modulePath, 'utf8');
  const typeOnce = fs.readFileSync(f.typePath, 'utf8');

  assert.equal(applyExpoNetworkPatch(f.root), 'already-patched');
  assert.equal(fs.readFileSync(f.modulePath, 'utf8'), moduleOnce);
  assert.equal(fs.readFileSync(f.typePath, 'utf8'), typeOnce);
});

test('fails closed when the expo-network version is not the pinned release', (t) => {
  const f = makeFixture(t, '58.0.7');
  assert.throws(() => applyExpoNetworkPatch(f.root), /EXPO_NETWORK_VERSION_UNSUPPORTED/);
  assert.equal(fs.readFileSync(f.modulePath, 'utf8'), moduleFixture());
  assert.equal(fs.readFileSync(f.typePath, 'utf8'), typeFixture());
});

test('fails closed when the upstream module callback shape changes', (t) => {
  const unexpected = moduleFixture().replace(
    '      self.emitNetworkStateChange(path: path)',
    '      self.emitNetworkStateChange(path: path, source: .monitor)'
  );
  const f = makeFixture(t, EXPECTED_EXPO_NETWORK_VERSION, unexpected);
  assert.throws(() => applyExpoNetworkPatch(f.root), /EXPO_NETWORK_SOURCE_SHAPE_UNSUPPORTED/);
  assert.equal(fs.readFileSync(f.modulePath, 'utf8'), unexpected);
  assert.equal(fs.readFileSync(f.typePath, 'utf8'), typeFixture());
});

test('fails closed when only part of the Expo Network patch is present', (t) => {
  const partial = moduleFixture().replace(
    '    var tempPath: NWPath?',
    '    let tempPath = LockedNetworkPath()'
  );
  const f = makeFixture(t, EXPECTED_EXPO_NETWORK_VERSION, partial);
  assert.throws(() => applyExpoNetworkPatch(f.root), /EXPO_NETWORK_PARTIAL_PATCH/);
  assert.equal(fs.readFileSync(f.modulePath, 'utf8'), partial);
  assert.equal(fs.readFileSync(f.typePath, 'utf8'), typeFixture());
});
