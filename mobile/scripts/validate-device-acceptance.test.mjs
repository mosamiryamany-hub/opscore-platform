import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePacket } from './validate-device-acceptance.mjs';

const hash = 'a'.repeat(64);
const base = (item, overrides = {}) => ({
  item,
  status: 'BLOCKED',
  ...overrides
});

function completeEntries(overrides = {}) {
  return [118, 119, 125, 126, 127, 128, 129, 130].map(item => base(item, {
    status: 'PASS',
    platform: item === 128 ? 'ios' : 'android',
    deviceModel: 'named-device',
    osVersion: 'named-os',
    buildSha: hash,
    artifactSha256: hash,
    testRunAt: '2026-12-12T10:00:00Z',
    logs: 'artifacts/device.log',
    physicalDevice: true,
    debugBuild: false,
    testCertificate: false,
    ...(item === 126 || item === 127 ? {
      commercialSigning: true,
      certificateSha256: 'b'.repeat(64),
      artifactKind: 'commercial'
    } : {}),
    ...(item === 130 ? { networkProfile: 'LTE-100ms-1Mbps', p95FrameMs: 42, syncDurationMs: 1200 } : {}),
    ...overrides[item]
  }));
}

test('validates a complete physical-device packet without closing the central ledger', () => {
  const result = validatePacket({
    schemaVersion: 'opscore.device-acceptance.v1',
    sourcePacket: 'device-run-001',
    validatedAt: '2026-12-12T10:30:00Z',
    entries: completeEntries()
  });
  assert.equal(result.summary.pass, 8);
  assert.equal(result.summary.blocked, 0);
  assert.match(result.truthBoundary, /physical-device evidence/);
});

test('source-only and missing-device entries remain allowed only as BLOCKED or PARTIAL', () => {
  const result = validatePacket({
    schemaVersion: 'opscore.device-acceptance.v1',
    entries: completeEntries(Object.fromEntries([118, 119, 125, 126, 127, 128, 129, 130].map(item => [item, { status: 'BLOCKED' }])))
  });
  assert.equal(result.summary.pass, 0);
  assert.equal(result.summary.blocked, 8);
});

test('rejects a PASS backed by a debug build or test certificate', () => {
  for (const field of ['debugBuild', 'testCertificate']) {
    assert.throws(() => validatePacket({
      schemaVersion: 'opscore.device-acceptance.v1',
      entries: completeEntries({ 126: { [field]: true } })
    }), new RegExp(`ITEM_126_${field === 'debugBuild' ? 'DEBUG_BUILD_FORBIDDEN' : 'TEST_CERTIFICATE_FORBIDDEN'}`));
  }
});

test('rejects Android signing PASS without commercial certificate evidence', () => {
  assert.throws(() => validatePacket({
    schemaVersion: 'opscore.device-acceptance.v1',
    entries: completeEntries({ 127: { commercialSigning: false } })
  }), /ITEM_127_COMMERCIAL_SIGNING_REQUIRED/);
});

test('rejects incomplete physical evidence and invalid measured performance', () => {
  assert.throws(() => validatePacket({
    schemaVersion: 'opscore.device-acceptance.v1',
    entries: completeEntries({ 130: { p95FrameMs: 0 } })
  }), /ITEM_130_P95_FRAME_MS_REQUIRED/);
  assert.throws(() => validatePacket({
    schemaVersion: 'opscore.device-acceptance.v1',
    entries: completeEntries({ 125: { physicalDevice: false } })
  }), /ITEM_125_PHYSICAL_DEVICE_REQUIRED/);
});
