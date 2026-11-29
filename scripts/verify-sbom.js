#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
function readJson(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }
function purl(name, version) { return `pkg:npm/${name.split('/').map(encodeURIComponent).join('/')}@${encodeURIComponent(version)}`; }
const pkgFiles = [path.join(root,'backend','package.json'), path.join(root,'mobile','package.json')];
const lockFiles = [path.join(root,'backend','package-lock.json'), path.join(root,'mobile','package-lock.json')];
const bomPath = path.join(root,'docs','sbom',`opscore-v${readJson(pkgFiles[0]).version}.cyclonedx.json`);
let fail = 0;
function check(name, ok, detail='') { console.log(`${ok?'PASS':'FAIL'} ${name}${detail?` — ${detail}`:''}`); if(!ok) fail++; }
check('SBOM exists', fs.existsSync(bomPath));
if (!fs.existsSync(bomPath)) process.exit(1);
const bom = readJson(bomPath);
check('CycloneDX 1.6', bom.bomFormat === 'CycloneDX' && bom.specVersion === '1.6');
check('SBOM serial present', /^urn:uuid:[0-9a-f-]{36}$/.test(bom.serialNumber));
const refs = new Set((bom.components||[]).map(c=>c['bom-ref']));
check('SBOM component refs unique', refs.size === (bom.components||[]).length);
for (const pf of pkgFiles) {
  const pkg = readJson(pf);
  const ref = purl(pkg.name, pkg.version);
  check(`manifest represented: ${pkg.name}`, refs.has(ref), ref);
  const lock = readJson(lockFiles[pkg.name === 'opscore-mobile' ? 1 : 0]);
  for (const [name, range] of Object.entries(pkg.dependencies||{})) {
    const entry = lock.packages?.[`node_modules/${name}`];
    check(`locked direct dependency: ${pkg.name}/${name}`, !!entry?.version, `range=${range}`);
    if (entry?.version) check(`SBOM direct dependency: ${pkg.name}/${name}`, refs.has(purl(entry.name||name, entry.version)), purl(entry.name||name, entry.version));
  }
}
// Recompute the deterministic SBOM serial derivation source to prevent a stale SBOM from passing.
const lockDigest = crypto.createHash('sha256').update(lockFiles.map(f=>fs.readFileSync(f)).join('\n')).digest('hex');
const serial = `urn:uuid:${lockDigest.slice(0,8)}-${lockDigest.slice(8,12)}-4${lockDigest.slice(13,16)}-${((parseInt(lockDigest.slice(16,18),16)&0x3f)|0x80).toString(16).padStart(2,'0')}${lockDigest.slice(18,20)}-${lockDigest.slice(20,32)}`;
check('SBOM deterministic serial matches lockfiles', bom.serialNumber === serial);

const inventoryPath = path.join(root, 'docs', 'commercial', 'THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json');
check('third-party license inventory exists', fs.existsSync(inventoryPath));
if (fs.existsSync(inventoryPath)) {
  const inventory = readJson(inventoryPath);
  const sbomRelative = 'docs/sbom/' + path.basename(bomPath);
  let headBlob = '';
  let sourceBlob = '';
  try {
    headBlob = execFileSync('git', ['rev-parse', 'HEAD:' + sbomRelative], { cwd: root, encoding: 'utf8' }).trim();
    sourceBlob = execFileSync('git', ['rev-parse', String(inventory.source?.commit || '') + ':' + sbomRelative], { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    headBlob = '';
    sourceBlob = '';
  }
  check('license inventory binds to current SBOM Git blob', Boolean(headBlob) && headBlob === inventory.source?.gitBlobSha, inventory.source?.gitBlobSha || 'missing');
  check('license inventory source commit contains same SBOM blob', Boolean(sourceBlob) && sourceBlob === inventory.source?.gitBlobSha, inventory.source?.commit || 'missing');
  check('license inventory is explicitly not legal clearance', inventory.status === 'INVENTORY_ONLY_NOT_LEGAL_CLEARANCE');
  check('license inventory component totals match SBOM', inventory.components?.length === (bom.components || []).length && inventory.totals?.components === (bom.components || []).length);

  function licenseDetails(component) {
    const values = [];
    for (const item of component.licenses || []) {
      if (item.expression) {
        const name = String(item.expression).trim();
        if (name) values.push({ id: null, name, url: null });
        continue;
      }
      const license = item.license || {};
      const name = String(license.name || license.id || '').trim();
      if (name) values.push({ id: license.id || null, name, url: license.url || null });
    }
    const unique = new Map(values.map(item => [
      String(item.id || '') + '|' + item.name + '|' + String(item.url || ''),
      item
    ]));
    const licenses = [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
    return {
      licenses,
      expression: licenses.length === 0 ? 'NONE' : licenses.length === 1 ? licenses[0].name : '(' + licenses.map(item => item.name).join(' OR ') + ')'
    };
  }

  const expected = new Map((bom.components || []).map(component => [component.purl || component['bom-ref'], component]));
  const actual = new Map((inventory.components || []).map(component => [component.purl, component]));
  check('license inventory has unique component purls', actual.size === (inventory.components || []).length);
  check('license inventory covers every SBOM component', actual.size === expected.size);
  const expressionCounts = {};
  for (const [purlValue, component] of expected) {
    const record = actual.get(purlValue);
    const details = licenseDetails(component);
    expressionCounts[details.expression] = (expressionCounts[details.expression] || 0) + 1;
    check('license inventory exact package identity: ' + purlValue,
      Boolean(record) && record.name === component.name && record.version === component.version,
      record ? record.version : 'missing');
    if (record) {
      check('license inventory exact license expression: ' + purlValue, record.licenseExpression === details.expression, record.licenseExpression || 'missing');
      check('license inventory exact license facts: ' + purlValue, JSON.stringify(record.licenses || []) === JSON.stringify(details.licenses));
    }
  }
  const sortedCounts = Object.fromEntries(Object.entries(expressionCounts).sort((a, b) => a[0].localeCompare(b[0])));
  check('license expression totals match SBOM', JSON.stringify(inventory.totals?.licenseExpressionCounts || {}) === JSON.stringify(sortedCounts));
  check('license unclassified count matches SBOM', inventory.totals?.unclassifiedCount === (expressionCounts.NONE || 0));
  check('license distinct-expression count matches SBOM', inventory.totals?.distinctLicenseExpressions === Object.keys(expressionCounts).length);
}


const inventoryPath = path.join(root, 'docs', 'commercial', 'THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json');
check('third-party license inventory exists', fs.existsSync(inventoryPath));
if (fs.existsSync(inventoryPath)) {
  const inventory = readJson(inventoryPath);
  const sbomRelative = 'docs/sbom/' + path.basename(bomPath);
  let headBlob = '';
  let sourceBlob = '';
  try {
    headBlob = execFileSync('git', ['rev-parse', 'HEAD:' + sbomRelative], { cwd: root, encoding: 'utf8' }).trim();
    sourceBlob = execFileSync('git', ['rev-parse', String(inventory.source?.commit || '') + ':' + sbomRelative], { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    headBlob = '';
    sourceBlob = '';
  }
  check('license inventory binds to current SBOM Git blob', Boolean(headBlob) && headBlob === inventory.source?.gitBlobSha, inventory.source?.gitBlobSha || 'missing');
  check('license inventory source commit contains same SBOM blob', Boolean(sourceBlob) && sourceBlob === inventory.source?.gitBlobSha, inventory.source?.commit || 'missing');
  check('license inventory is explicitly not legal clearance', inventory.status === 'INVENTORY_ONLY_NOT_LEGAL_CLEARANCE');
  check('license inventory component totals match SBOM', inventory.components?.length === (bom.components || []).length && inventory.totals?.components === (bom.components || []).length);

  function licenseDetails(component) {
    const values = [];
    for (const item of component.licenses || []) {
      if (item.expression) {
        const name = String(item.expression).trim();
        if (name) values.push({ id: null, name, url: null });
        continue;
      }
      const license = item.license || {};
      const name = String(license.name || license.id || '').trim();
      if (name) values.push({ id: license.id || null, name, url: license.url || null });
    }
    const unique = new Map(values.map(item => [
      String(item.id || '') + '|' + item.name + '|' + String(item.url || ''),
      item
    ]));
    const licenses = [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
    return {
      licenses,
      expression: licenses.length === 0 ? 'NONE' : licenses.length === 1 ? licenses[0].name : '(' + licenses.map(item => item.name).join(' OR ') + ')'
    };
  }

  const expected = new Map((bom.components || []).map(component => [component.purl || component['bom-ref'], component]));
  const actual = new Map((inventory.components || []).map(component => [component.purl, component]));
  check('license inventory has unique component purls', actual.size === (inventory.components || []).length);
  check('license inventory covers every SBOM component', actual.size === expected.size);
  const expressionCounts = {};
  for (const [purlValue, component] of expected) {
    const record = actual.get(purlValue);
    const details = licenseDetails(component);
    expressionCounts[details.expression] = (expressionCounts[details.expression] || 0) + 1;
    check('license inventory exact package identity: ' + purlValue,
      Boolean(record) && record.name === component.name && record.version === component.version,
      record ? record.version : 'missing');
    if (record) {
      check('license inventory exact license expression: ' + purlValue, record.licenseExpression === details.expression, record.licenseExpression || 'missing');
      check('license inventory exact license facts: ' + purlValue, JSON.stringify(record.licenses || []) === JSON.stringify(details.licenses));
    }
  }
  const sortedCounts = Object.fromEntries(Object.entries(expressionCounts).sort((a, b) => a[0].localeCompare(b[0])));
  check('license expression totals match SBOM', JSON.stringify(inventory.totals?.licenseExpressionCounts || {}) === JSON.stringify(sortedCounts));
  check('license unclassified count matches SBOM', inventory.totals?.unclassifiedCount === (expressionCounts.NONE || 0));
  check('license distinct-expression count matches SBOM', inventory.totals?.distinctLicenseExpressions === Object.keys(expressionCounts).length);
}
process.exitCode = fail ? 1 : 0;
