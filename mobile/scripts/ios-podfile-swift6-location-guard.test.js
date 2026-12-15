'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { applyIosPodfileLocationGuard, MARKER_BEGIN, MARKER_END } = require('./ios-podfile-swift6-location-guard');

function makeRoot(body) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-podfile-'));
  fs.mkdirSync(path.join(root, 'ios'));
  fs.writeFileSync(path.join(root, 'ios', 'Podfile'), body, 'utf8');
  return root;
}
const base = "platform :ios, '16.4'\ntarget 'App' do\nend\npost_install do |installer|\n  installer.pods_project.targets.each do |t|\n  end\nend\n";
test('injects ExpoLocation-only compatibility and is byte-idempotent', () => {
  const root = makeRoot(base);
  try {
    assert.equal(applyIosPodfileLocationGuard(root), 'applied');
    const file = path.join(root, 'ios', 'Podfile');
    const first = fs.readFileSync(file, 'utf8');
    assert.match(first, /SWIFT_STRICT_CONCURRENCY.*=.*minimal/);
    assert.match(first, /target\.name == 'ExpoLocation'/);
    assert.match(first, /build_settings\['SWIFT_VERSION'\] = '5\.0'/);
    assert.equal(applyIosPodfileLocationGuard(root), 'already-applied');
    assert.equal(fs.readFileSync(file, 'utf8'), first);
    assert.equal(first.split(MARKER_BEGIN).length, 2);
    assert.equal(first.split(MARKER_END).length, 2);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('appends one post_install when missing', () => {
  const root = makeRoot("platform :ios, '16.4'\ntarget 'App' do\nend\n");
  try {
    assert.equal(applyIosPodfileLocationGuard(root), 'applied');
    assert.match(fs.readFileSync(path.join(root, 'ios', 'Podfile'), 'utf8'), /post_install do \|installer\|/);
    assert.equal(applyIosPodfileLocationGuard(root), 'already-applied');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('fails closed when Podfile is absent', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-nopod-'));
  try { assert.throws(() => applyIosPodfileLocationGuard(root), /IOS_PODFILE_NOT_FOUND/); }
  finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('partial marker cannot be silently accepted', () => {
  for (const marker of [MARKER_BEGIN, MARKER_END]) {
    const root = makeRoot(base + '\n' + marker + '\n');
    try {
      const file = path.join(root, 'ios', 'Podfile');
      const before = fs.readFileSync(file, 'utf8');
      assert.throws(() => applyIosPodfileLocationGuard(root), /IOS_PODFILE_PARTIAL_GUARD/);
      assert.equal(fs.readFileSync(file, 'utf8'), before);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  }
});
test('altered target condition fails closed on repeated injection', () => {
  const root = makeRoot(base);
  try {
    applyIosPodfileLocationGuard(root);
    const file = path.join(root, 'ios', 'Podfile');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace("target.name == 'ExpoLocation'", "target.name != 'App'"));
    assert.throws(() => applyIosPodfileLocationGuard(root), /IOS_PODFILE_GUARD_CONTENT_MISMATCH/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('duplicate guard markers fail closed', () => {
  const root = makeRoot(base);
  try {
    applyIosPodfileLocationGuard(root);
    const file = path.join(root, 'ios', 'Podfile');
    fs.appendFileSync(file, '\n' + MARKER_BEGIN + '\n' + MARKER_END + '\n');
    assert.throws(() => applyIosPodfileLocationGuard(root), /IOS_PODFILE_GUARD_CONTENT_MISMATCH/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('actual Ruby hook evaluation changes ExpoLocation configurations only', () => {
  const root = makeRoot('post_install do |installer|\nend\n');
  try {
    applyIosPodfileLocationGuard(root);
    const ruby = `require 'json'
      Cfg = Struct.new(:build_settings)
      Target = Struct.new(:name, :build_configurations)
      Project = Struct.new(:targets)
      Installer = Struct.new(:pods_project)
      original = {'SWIFT_VERSION' => '6.0', 'SWIFT_STRICT_CONCURRENCY' => 'complete', 'CUSTOM_SETTING' => 'unchanged'}
      names = ['ExpoLocation', 'ExpoModulesCore', 'App', 'ExpoLocationTests', 'ExpoLocationExtra']
      targets = names.map { |n| Target.new(n, [Cfg.new(original.dup), Cfg.new(original.dup)]) }
      $installer = Installer.new(Project.new(targets))
      def post_install; yield $installer; end
      load ARGV.fetch(0)
      puts JSON.generate(targets.map { |t| {'name' => t.name, 'configs' => t.build_configurations.map(&:build_settings)} })`;
    const r = spawnSync('ruby', ['-e', ruby, path.join(root, 'ios', 'Podfile')], { encoding: 'utf8' });
    assert.equal(r.status, 0, String(r.error || r.stderr));
    const result = JSON.parse(r.stdout);
    for (const target of result) {
      for (const config of target.configs) {
        assert.equal(config.CUSTOM_SETTING, 'unchanged');
        assert.equal(config.SWIFT_VERSION, target.name === 'ExpoLocation' ? '5.0' : '6.0');
        assert.equal(config.SWIFT_STRICT_CONCURRENCY, target.name === 'ExpoLocation' ? 'minimal' : 'complete');
      }
    }
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('workflow preserves compiler identity without global Swift language override', () => {
  const workflow = fs.readFileSync(path.resolve(__dirname, '../../.github/workflows/mobile-ios-archive-validation.yml'), 'utf8');
  assert.match(workflow, /Xcode_26\.4\.1/);
  assert.equal((workflow.match(/Xcode_26\.4\.1\.app/g) || []).length, 2);
  assert.ok(workflow.includes(String.raw`grep -Eq '^6\.3(\.|$)'`));
  assert.match(workflow, /SWIFT_COMPILER_VERSION/);
  assert.doesNotMatch(workflow, /echo\s+"SWIFT_VERSION=|^\s+SWIFT_VERSION:\s/m);
  assert.match(workflow, /swiftVersion: process\.env\.SWIFT_COMPILER_VERSION/);
  assert.ok(workflow.indexOf('node scripts/ios-podfile-swift6-location-guard.js') < workflow.indexOf('pod install --project-directory=ios'));
  assert.doesNotMatch(workflow, /SWIFT_STRICT_CONCURRENCY=|SWIFT_VERSION=5|@unchecked\s+Sendable/);
});
test('archive evidence binds the exact checked out PR head, not an implicit merge ref', () => {
  const workflow = fs.readFileSync(path.resolve(__dirname, '../../.github/workflows/mobile-ios-archive-validation.yml'), 'utf8');
  assert.match(workflow, /ref: \$\{\{ github\.event\.pull_request\.head\.sha \|\| github\.sha \}\}/);
  assert.match(workflow, /checkoutSha !== process\.env\.OPSC_IOS_SOURCE_SHA/);
  assert.match(workflow, /sourceSha: checkoutSha/);
  assert.match(workflow, /workflowSha: process\.env\.GITHUB_SHA/);
  assert.match(workflow, /workflowRunAttempt: process\.env\.GITHUB_RUN_ATTEMPT/);
  assert.match(workflow, /IOS_ARCHIVE_SOURCE_SHA_MISMATCH/);
});
