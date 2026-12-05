#!/usr/bin/env node
'use strict';

// Builds the credential expiry inventory consumed by the textfile exporter
// (OPSC_CREDENTIAL_INVENTORY_FILE -> opscore_credential_expiry_timestamp_seconds).
//
// An expiry is only reported when it can be derived from a real source: a declared
// expiresAt, a rotation policy with a lastRotatedAt, or a certificate notAfter.
// Everything else lands in coverage.unresolved with its exact reason. Nothing is invented,
// so a missing rotation date can never look like a healthy credential.

const fs = require('node:fs');
const path = require('node:path');
const { X509Certificate } = require('node:crypto');

const REPO_ROOT = path.join(__dirname, '..', '..');
const DEFAULT_REGISTRY = path.join(REPO_ROOT, 'ops', 'credential-registry.json');

function parseInstant(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) return Math.floor(value);
  const text = String(value).trim();
  if (/^\d{9,13}$/.test(text)) {
    const numeric = Number(text);
    return numeric > 1e12 ? Math.floor(numeric / 1000) : Math.floor(numeric);
  }
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : null;
}

function deriveExpiry(entry) {
  const explicit = parseInstant(entry.expiresAt);
  if (explicit) return { expiresAt: explicit, source: 'declared_expires_at' };
  const rotated = parseInstant(entry.lastRotatedAt);
  const rotationDays = Number(entry.rotationDays);
  if (rotated && Number.isFinite(rotationDays) && rotationDays > 0) {
    return { expiresAt: rotated + Math.floor(rotationDays * 86400), source: 'rotation_policy' };
  }
  return { expiresAt: null, source: null };
}

function readCertificateExpiry(file) {
  const stat = fs.lstatSync(file);
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error('CERTIFICATE_NOT_A_REGULAR_FILE');
  const certificate = new X509Certificate(fs.readFileSync(file));
  const expiry = Math.floor(new Date(certificate.validTo).getTime() / 1000);
  if (!Number.isFinite(expiry)) throw new Error('CERTIFICATE_NOT_AFTER_UNPARSEABLE');
  return expiry;
}

function buildInventory(registry, options) {
  const settings = options || {};
  const root = settings.root || REPO_ROOT;
  const at = Number.isFinite(settings.nowSeconds) ? settings.nowSeconds : Math.floor(Date.now() / 1000);
  const credentials = [];
  const unresolved = [];
  for (const entry of registry.credentials || []) {
    const derived = deriveExpiry(entry);
    if (!derived.expiresAt) {
      const reason = Number(entry.rotationDays) > 0 ? 'MISSING_LAST_ROTATED_AT' : 'MISSING_EXPIRY_METADATA';
      unresolved.push({ name: entry.name, kind: entry.kind || 'unknown', reason: reason });
      continue;
    }
    credentials.push({
      name: entry.name,
      owner: entry.owner || 'unassigned',
      kind: entry.kind || 'unknown',
      expiresAt: derived.expiresAt,
      source: derived.source,
    });
  }
  for (const entry of registry.tlsCertificates || []) {
    try {
      const expiresAt = readCertificateExpiry(path.resolve(root, entry.path));
      credentials.push({ name: entry.name, owner: entry.owner || 'unassigned', kind: 'tls_certificate', expiresAt: expiresAt, source: 'certificate_not_after' });
    } catch (error) {
      unresolved.push({ name: entry.name, kind: 'tls_certificate', reason: String(error.code || error.message).slice(0, 120) });
    }
  }
  credentials.sort(function (a, b) { return a.name.localeCompare(b.name); });
  unresolved.sort(function (a, b) { return a.name.localeCompare(b.name); });
  return {
    schemaVersion: 'opscore.credential-inventory.v1',
    generatedAt: new Date(at * 1000).toISOString(),
    credentials: credentials,
    coverage: {
      resolved: credentials.length,
      unresolved: unresolved.length,
      unresolvedEntries: unresolved,
    },
  };
}

function writeInventory(file, inventoryDoc) {
  const target = path.resolve(file);
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  const temp = target + '.' + process.pid + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(inventoryDoc, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(temp, target);
  return target;
}

function main() {
  const argv = process.argv.slice(2);
  const registryPath = argv.includes('--registry') ? argv[argv.indexOf('--registry') + 1] : (process.env.OPSC_CREDENTIAL_REGISTRY || DEFAULT_REGISTRY);
  const outPath = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : process.env.OPSC_CREDENTIAL_INVENTORY_FILE;
  const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  const built = buildInventory(registry, {});
  if (!outPath) {
    process.stdout.write(JSON.stringify(built, null, 2) + '\n');
  } else {
    const target = writeInventory(outPath, built);
    process.stdout.write('credential-inventory: wrote ' + target + ' resolved=' + built.coverage.resolved + ' unresolved=' + built.coverage.unresolved + '\n');
  }
  if (argv.includes('--require-complete') && built.coverage.unresolved > 0) {
    process.stderr.write('credential-inventory: ' + built.coverage.unresolved + ' credential(s) have no derivable expiry\n');
    process.exitCode = 2;
  }
}

if (require.main === module) main();

module.exports = { parseInstant, deriveExpiry, readCertificateExpiry, buildInventory, writeInventory };
