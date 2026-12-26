#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { repoRoot, committedBlobSha, workingTreeBlobSha } = require('./lib/sbom-determinism');

const root = repoRoot();
const inventoryRelative = 'docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json';
// The SBOM path is derived from the backend release version, never pinned by hand.
const backendVersion = JSON.parse(fs.readFileSync(path.join(root, 'backend', 'package.json'), 'utf8')).version;
const sbomRelative = `docs/sbom/opscore-v${backendVersion}.cyclonedx.json`;
const sbomPath = path.join(root, sbomRelative);
const inventoryPath = process.env.OPSC_INVENTORY_OUT
  ? path.resolve(process.env.OPSC_INVENTORY_OUT)
  : path.join(root, inventoryRelative);

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function assertFullHistory() {
  let shallow = 'false';
  try {
    shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    shallow = 'unknown';
  }
  if (shallow === 'true') throw new Error('SBOM_SOURCE_HISTORY_REQUIRES_FULL_CLONE');
}

function lastCommitForPaths(paths, unavailableCode) {
  assertFullHistory();
  try {
    const commit = execFileSync('git', ['log', '-1', '--format=%H', '--', ...paths], {
      cwd: root,
      encoding: 'utf8'
    }).trim();
    if (!commit) throw new Error('empty');
    return commit;
  } catch {
    throw new Error(unavailableCode);
  }
}

// Keep dependency provenance and SBOM content provenance distinct:
// source.commit tracks lockfile inputs; source.sbomCommit tracks the commit
// that introduced the exact SBOM blob referenced by gitBlobSha.
function sourceCommit() {
  return lastCommitForPaths(['backend/package-lock.json', 'mobile/package-lock.json'], 'SBOM_LOCKFILE_SOURCE_COMMIT_UNAVAILABLE');
}

function sbomContentCommit() {
  return lastCommitForPaths([sbomRelative], 'SBOM_CONTENT_COMMIT_UNAVAILABLE');
}

function sourceBlobSha(commit) {
  try {
    return execFileSync('git', ['rev-parse', commit + ':' + sbomRelative], {
      cwd: root,
      encoding: 'utf8'
    }).trim();
  } catch {
    throw new Error('SBOM_SOURCE_BLOB_UNAVAILABLE');
  }
}

function componentLicenses(component) {
  const entries = [];
  for (const item of component.licenses || []) {
    if (item.expression) {
      const expression = String(item.expression).trim();
      if (expression) entries.push({ id: null, name: expression, url: null });
      continue;
    }
    const license = item.license || {};
    const name = String(license.name || license.id || '').trim();
    if (name) entries.push({ id: license.id || null, name, url: license.url || null });
  }
  const distinct = new Map(entries.map(entry => [
    String(entry.id || '') + '|' + entry.name + '|' + String(entry.url || ''),
    entry
  ]));
  return [...distinct.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function main() {
  if (!fs.existsSync(sbomPath)) {
    throw new Error('SBOM_MISSING');
  }
  const bom = readJson(sbomPath);
  const committedSbomBlobSha = committedBlobSha(root, sbomRelative);
  const workingTreeSbomBlobSha = workingTreeBlobSha(root, sbomRelative);
  if (!committedSbomBlobSha) throw new Error('SBOM_COMMITTED_BLOB_UNAVAILABLE');
  const uncommittedSbom = committedSbomBlobSha !== workingTreeSbomBlobSha;
  if (uncommittedSbom) throw new Error('SBOM_WORKING_TREE_DIFFERS_FROM_COMMIT');
  const committedInventoryPath = path.join(root, inventoryRelative);
  const previous = fs.existsSync(committedInventoryPath) ? readJson(committedInventoryPath) : {};
  if (bom.bomFormat !== 'CycloneDX' || bom.specVersion !== '1.6' || !Array.isArray(bom.components)) {
    throw new Error('SBOM_FORMAT_INVALID');
  }

  const counts = {};
  const components = bom.components.map(component => {
    const licenses = componentLicenses(component);
    const licenseExpression = licenses.length === 0
      ? 'NONE'
      : licenses.length === 1
        ? licenses[0].name
        : '(' + licenses.map(item => item.name).join(' OR ') + ')';
    counts[licenseExpression] = (counts[licenseExpression] || 0) + 1;
    return {
      name: component.name,
      version: component.version,
      purl: component.purl || component['bom-ref'],
      licenses,
      licenseExpression
    };
  }).sort((a, b) => a.purl.localeCompare(b.purl));

  const source = sourceCommit();
  const sbomCommit = sbomContentCommit();
  const blobSha = sourceBlobSha(sbomCommit);
  const generated = {
    schemaVersion: 'opscore.third-party-license-inventory.v1',
    generatedAt: String(bom.metadata?.timestamp || '').slice(0, 10),
    status: 'INVENTORY_ONLY_NOT_LEGAL_CLEARANCE',
    source: {
      commit: source,
      path: sbomRelative,
      gitBlobSha: blobSha,
      committedSbomBlobSha,
      workingTreeBlobSha: workingTreeSbomBlobSha,
      uncommittedSbom,
      format: bom.bomFormat,
      specVersion: bom.specVersion,
      components: components.length,
      sbomCommit
    },
    totals: {
      components: components.length,
      distinctLicenseExpressions: Object.keys(counts).length,
      licenseExpressionCounts: Object.fromEntries(Object.entries(counts).sort((a, b) => a[0].localeCompare(b[0]))),
      unclassifiedCount: counts.NONE || 0
    },
    interpretations: previous.interpretations,
    releaseRestrictions: previous.releaseRestrictions,
    components
  };

  fs.mkdirSync(path.dirname(inventoryPath), { recursive: true });
  fs.writeFileSync(inventoryPath, JSON.stringify(generated, null, 2) + '\n', 'utf8');
  process.stdout.write(JSON.stringify({
    status: 'GENERATED',
    output: inventoryRelative,
    sourceCommit: source,
    sourceBlobSha: blobSha,
    components: components.length,
    unclassifiedCount: generated.totals.unclassifiedCount
  }) + '\n');
}

try {
  main();
} catch (error) {
  process.stderr.write(String(error?.message || error) + '\n');
  process.exitCode = 1;
}
