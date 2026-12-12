#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REQUIRED_ITEMS = [118, 119, 125, 126, 127, 128, 129, 130];
const PASS = 'PASS';
const BLOCKED = 'BLOCKED';
const PARTIAL = 'PARTIAL';
const VALID_STATUSES = new Set([PASS, BLOCKED, PARTIAL]);

function usage() {
  console.error('Usage: node scripts/validate-device-acceptance.mjs --input <packet.json> [--out <result.json>]');
}

function args(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === '--input') out.input = argv[++i];
    else if (argv[i] === '--out') out.out = argv[++i];
    else throw new Error(`UNKNOWN_ARGUMENT:${argv[i]}`);
  }
  if (!out.input) throw new Error('INPUT_REQUIRED');
  return out;
}

function sha256(value, label) {
  if (!/^[a-f0-9]{64}$/i.test(String(value || ''))) throw new Error(`${label}_SHA256_INVALID`);
}

function requireString(value, label) {
  if (!String(value || '').trim()) throw new Error(`${label}_REQUIRED`);
}

function validateEntry(entry) {
  const item = Number(entry?.item);
  if (!REQUIRED_ITEMS.includes(item)) throw new Error(`ITEM_NOT_IN_PRIORITY_SCOPE:${entry?.item}`);
  if (!VALID_STATUSES.has(entry.status)) throw new Error(`STATUS_INVALID:${item}`);
  if (entry.status !== PASS) return;

  requireString(entry.platform, `ITEM_${item}_PLATFORM`);
  requireString(entry.deviceModel, `ITEM_${item}_DEVICE_MODEL`);
  requireString(entry.osVersion, `ITEM_${item}_OS_VERSION`);
  requireString(entry.buildSha, `ITEM_${item}_BUILD_SHA`);
  sha256(entry.artifactSha256, `ITEM_${item}_ARTIFACT`);
  requireString(entry.testRunAt, `ITEM_${item}_TEST_RUN_AT`);
  requireString(entry.logs, `ITEM_${item}_LOGS`);
  if (entry.physicalDevice !== true) throw new Error(`ITEM_${item}_PHYSICAL_DEVICE_REQUIRED`);
  if (entry.debugBuild === true) throw new Error(`ITEM_${item}_DEBUG_BUILD_FORBIDDEN`);
  if (entry.testCertificate === true) throw new Error(`ITEM_${item}_TEST_CERTIFICATE_FORBIDDEN`);

  if ([126, 127].includes(item)) {
    if (entry.commercialSigning !== true) throw new Error(`ITEM_${item}_COMMERCIAL_SIGNING_REQUIRED`);
    sha256(entry.certificateSha256, `ITEM_${item}_CERTIFICATE`);
    if (entry.artifactKind !== 'commercial') throw new Error(`ITEM_${item}_COMMERCIAL_ARTIFACT_REQUIRED`);
  }
  if (item === 128 && entry.platform !== 'ios') throw new Error('ITEM_128_IOS_REQUIRED');
  if (item === 127 && entry.platform !== 'android') throw new Error('ITEM_127_ANDROID_REQUIRED');
  if (item === 125 && !['android', 'ios'].includes(entry.platform)) throw new Error('ITEM_125_NATIVE_PLATFORM_REQUIRED');
  if (item === 130) {
    requireString(entry.networkProfile, 'ITEM_130_NETWORK_PROFILE');
    if (!Number.isFinite(Number(entry.p95FrameMs)) || Number(entry.p95FrameMs) <= 0) throw new Error('ITEM_130_P95_FRAME_MS_REQUIRED');
    if (!Number.isFinite(Number(entry.syncDurationMs)) || Number(entry.syncDurationMs) <= 0) throw new Error('ITEM_130_SYNC_DURATION_REQUIRED');
  }
}

export function validatePacket(packet) {
  if (packet?.schemaVersion !== 'opscore.device-acceptance.v1') throw new Error('SCHEMA_VERSION_INVALID');
  if (!Array.isArray(packet.entries)) throw new Error('ENTRIES_REQUIRED');
  const ids = packet.entries.map(entry => Number(entry.item));
  if (new Set(ids).size !== ids.length) throw new Error('DUPLICATE_ITEM');
  for (const item of REQUIRED_ITEMS) {
    if (!ids.includes(item)) throw new Error(`ITEM_MISSING:${item}`);
  }
  for (const entry of packet.entries) validateEntry(entry);
  return {
    schemaVersion: 'opscore.device-acceptance-result.v1',
    sourcePacket: packet.sourcePacket || null,
    validatedAt: packet.validatedAt || null,
    entries: packet.entries.map(entry => ({ item: Number(entry.item), status: entry.status, platform: entry.platform || null })),
    summary: {
      total: packet.entries.length,
      pass: packet.entries.filter(entry => entry.status === PASS).length,
      partial: packet.entries.filter(entry => entry.status === PARTIAL).length,
      blocked: packet.entries.filter(entry => entry.status === BLOCKED).length
    },
    truthBoundary: 'PASS requires physical-device evidence and commercial signing evidence where applicable; source or test-certificate evidence cannot pass these items.'
  };
}

if (import.meta.url === pathToFileURL(path.resolve(process.argv[1] || '')).href) {
  try {
    const options = args(process.argv);
    const packet = JSON.parse(fs.readFileSync(path.resolve(options.input), 'utf8'));
    const result = validatePacket(packet);
    const serialized = JSON.stringify(result, null, 2) + '\n';
    if (options.out) {
      fs.mkdirSync(path.dirname(path.resolve(options.out)), { recursive: true });
      fs.writeFileSync(path.resolve(options.out), serialized);
    }
    process.stdout.write(serialized);
  } catch (error) {
    usage();
    console.error(error?.message || String(error));
    process.exitCode = 1;
  }
}
