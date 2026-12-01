#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const sbomRelative = 'docs/sbom/opscore-v0.11.62.cyclonedx.json';
const inventoryRelative = 'docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json';
const sbomPath = path.join(root, sbomRelative);
const inventoryPath = path.join(root, inventoryRelative);

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function sourceCommit() {
  try {
    // The commit identifies the exact source tree whose lockfiles produced this
    // inventory. The SBOM itself may be regenerated in the CI worktree, so its
    // content-addressed blob is recorded separately below.
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    throw new Error('SBOM_SOURCE_COMMIT_UNAVAILABLE');
  }
}

function sourceBlobSha() {
  try {
    // Hash the actual generated SBOM in the working tree, not the older blob
    // that may still be committed at HEAD before a PR inventory refresh.
    return execFileSync('git', ['hash-object', sbomPath], {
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
  if (!fs.existsSync(sbomPath) || !fs.existsSync(inventoryPath)) {
    throw new Error('SBOM_OR_LICENSE_INVENTORY_MISSING');
  }
  const bom = readJson(sbomPath);
  const previous = readJson(inventoryPath);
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
  const blobSha = sourceBlobSha();
  const generated = {
    schemaVersion: 'opscore.third-party-license-inventory.v1',
    generatedAt: new Date().toISOString().slice(0, 10),
    status: 'INVENTORY_ONLY_NOT_LEGAL_CLEARANCE',
    source: {
      commit: source,
      path: sbomRelative,
      gitBlobSha: blobSha,
      format: bom.bomFormat,
      specVersion: bom.specVersion,
      components: components.length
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
