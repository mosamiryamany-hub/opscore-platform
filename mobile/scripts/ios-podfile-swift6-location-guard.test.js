'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { applyIosPodfileLocationGuard, MARKER_BEGIN, MARKER_END } = require('./ios-podfile-swift6-location-guard');

function makeRoot(podfileBody) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-podfile-'));
  fs.mkdirSync(path.join(root, 'ios'));
  fs.writeFileSync(path.join(root, 'ios', 'Podfile'), podfileBody, 'utf8');
  return root;
}

test('injects ExpoLocation-scoped concurrency minimal into existing post_install', () => {
  const root = makeRoot(`platform :ios, '15.1'\ntarget 'App' do\nend\npost_install do |installer|\n  installer.pods_project.targets.each do |t|\n  end\nend\n`);
  assert.equal(applyIosPodfileLocationGuard(root), 'applied');
  assert.equal(applyIosPodfileLocationGuard(root), 'already-applied');
  const body = fs.readFileSync(path.join(root, 'ios', 'Podfile'), 'utf8');
  assert.match(body, /SWIFT_STRICT_CONCURRENCY.*=.*minimal/);
  assert.match(body, /target\.name == 'ExpoLocation'/);
  assert.ok(body.includes(MARKER_BEGIN) && body.includes(MARKER_END));
});

test('appends post_install when missing', () => {
  const root = makeRoot(`platform :ios, '15.1'\ntarget 'App' do\nend\n`);
  assert.equal(applyIosPodfileLocationGuard(root), 'applied');
  const body = fs.readFileSync(path.join(root, 'ios', 'Podfile'), 'utf8');
  assert.match(body, /post_install do \|installer\|/);
  assert.match(body, /ExpoLocation/);
});

test('fails closed when Podfile is absent', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-nopod-'));
  assert.throws(() => applyIosPodfileLocationGuard(root), /IOS_PODFILE_NOT_FOUND/);
});
