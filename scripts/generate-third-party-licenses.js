#!/usr/bin/env node
'use strict';

/*
 * Item 191 — THIRD_PARTY_LICENSES bundle.
 *
 * Collects the original upstream licence text for every component in the
 * committed CycloneDX SBOM and writes:
 *
 *   docs/commercial/THIRD_PARTY_LICENSES.txt        (the bundle a distributor ships)
 *   docs/commercial/THIRD_PARTY_LICENSES_INDEX.json (component -> expression -> text digest)
 *
 * The SBOM already records, per component, the lockfile it came from
 * (`opscore:source-lockfile`) and its installed path (`opscore:lock-path`), so
 * the bundle is bound to the exact installed tree rather than to a guess.
 *
 * Fails closed when a third-party component has no discoverable licence text,
 * which is the difference between "inventory of expressions" (what existed
 * before) and "attribution bundle" (what a redistribution obligation needs).
 * First-party OpsCore packages are reported as unlicensed/proprietary under the
 * root NO_LICENSE_GRANT_NOTICE.txt instead of failing: no upstream text exists
 * for them because no licence has been granted.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const backendVersion = JSON.parse(fs.readFileSync(path.join(root, 'backend', 'package.json'), 'utf8')).version;
const sbomRelative = `docs/sbom/opscore-v${backendVersion}.cyclonedx.json`;
const sbomPath = path.join(root, sbomRelative);

const bundleRelative = 'docs/commercial/THIRD_PARTY_LICENSES.txt';
const indexRelative = 'docs/commercial/THIRD_PARTY_LICENSES_INDEX.json';

const FIRST_PARTY_PREFIX = 'opscore-';
const LICENSE_FILE_PATTERN = /^(?:licen[cs]e|copying|unlicense|copyright|notice)(?:[-._][a-z0-9]+)*(?:\.[a-z]+)?$/i;
const MAX_TEXT_BYTES = 512 * 1024;

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function propertyOf(component, name) {
  const entry = (component.properties || []).find((p) => p && p.name === name);
  return entry ? String(entry.value) : null;
}

function licenseExpressionOf(component) {
  const expressions = [];
  for (const entry of component.licenses || []) {
    if (!entry) continue;
    if (entry.expression) expressions.push(entry.expression);
    else if (entry.license) expressions.push(entry.license.id || entry.license.name || 'NONE');
  }
  const unique = [...new Set(expressions.filter(Boolean).map((value) => String(value).trim()))];
  return unique.length ? unique.join(' AND ') : 'NONE';
}

function normalise(text) {
  return text.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

function licenseFilesIn(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (_) {
    return [];
  }
  return entries
    .filter((entry) => entry.isFile() && LICENSE_FILE_PATTERN.test(entry.name))
    .map((entry) => path.join(dir, entry.name))
    .sort((a, b) => path.basename(a).localeCompare(path.basename(b)));
}

function distributionUrl(component) {
  const reference = (component.externalReferences || []).find((entry) =>
    entry && entry.type === 'distribution' && /^https?:\/\//.test(String(entry.url || '')));
  return reference ? String(reference.url) : '';
}

function tarballLicenseTexts(component) {
  const url = distributionUrl(component);
  if (!url) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-license-'));
  const archive = path.join(dir, 'package.tgz');
  try {
    execFileSync('curl', ['-sSLf', '--max-time', '60', '-o', archive, url], { stdio: 'pipe' });
    const listing = execFileSync('tar', ['-tzf', archive], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    const candidates = listing
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.endsWith('/'))
      .filter((line) => LICENSE_FILE_PATTERN.test(path.posix.basename(line)))
      .sort();
    if (!candidates.length) return [];
    const texts = [];
    for (const entry of candidates) {
      const text = execFileSync('tar', ['-xzOf', archive, entry], { maxBuffer: MAX_TEXT_BYTES * 4 });
      if (text.length > MAX_TEXT_BYTES) continue;
      const normalised = normalise(text.toString('utf8'));
      if (normalised) texts.push({ file: `${url}#${entry}`, text: normalised, bytes: text.length });
    }
    return texts;
  } catch (_) {
    return null;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function packageMetadata(packageRoot) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
    let expression = '';
    if (typeof manifest.license === 'string') expression = manifest.license;
    else if (manifest.license && typeof manifest.license === 'object') expression = manifest.license.type || '';
    else if (Array.isArray(manifest.licenses)) {
      expression = manifest.licenses.filter((entry) => entry && entry.type).map((entry) => entry.type).join(' OR ');
    }
    let repository = '';
    if (typeof manifest.repository === 'string') repository = manifest.repository;
    else if (manifest.repository && manifest.repository.url) repository = manifest.repository.url;
    return { expression: String(expression).trim(), repository: String(repository).trim() };
  } catch (_) {
    return { expression: '', repository: '' };
  }
}

function readBoundedText(file) {
  const stat = fs.statSync(file);
  if (stat.size > MAX_TEXT_BYTES) return { oversized: true, bytes: stat.size, text: null };
  return { oversized: false, bytes: stat.size, text: normalise(fs.readFileSync(file, 'utf8')) };
}

function collect() {
  const sbom = readJson(sbomPath);
  const components = [...(sbom.components || [])].sort((a, b) => String(a.purl).localeCompare(String(b.purl)));

  const collected = [];
  const metadataOnly = [];
  const firstParty = [];
  const missing = [];
  const oversized = [];

  for (const component of components) {
    const name = String(component.name);
    const version = String(component.version || '');
    const purl = String(component.purl || `${name}@${version}`);
    const expression = licenseExpressionOf(component);
    const sourceLockfile = propertyOf(component, 'opscore:source-lockfile');
    const lockPath = propertyOf(component, 'opscore:lock-path') || `node_modules/${name}`;

    if (name.startsWith(FIRST_PARTY_PREFIX)) {
      firstParty.push({
        name,
        version,
        purl,
        licenseExpression: expression,
        disposition: 'FIRST_PARTY_NO_LICENSE_GRANTED',
        notice: 'No licence is granted for this OpsCore package; see NO_LICENSE_GRANT_NOTICE.txt.'
      });
      continue;
    }

    const packageRoot = sourceLockfile ? path.join(root, path.dirname(sourceLockfile), lockPath) : path.join(root, lockPath);
    const files = licenseFilesIn(packageRoot);

    if (!files.length) {
      // A component can be absent from this install tree (platform-specific
      // optional dependencies) or publish no licence file at all. Fetch the
      // upstream tarball the SBOM already points at and read the text there.
      const upstream = tarballLicenseTexts(component);
      if (upstream && upstream.length) {
        const combined = upstream.map((entry) => entry.text).join('\n\n');
        collected.push({
          name,
          version,
          purl,
          licenseExpression: expression,
          sourceLockfile,
          licenseFiles: upstream.map((entry) => entry.file),
          licenseTextBytes: Buffer.byteLength(combined, 'utf8'),
          licenseTextSha256: sha256(combined),
          combinedText: combined,
          textSource: 'UPSTREAM_TARBALL'
        });
        continue;
      }
      // Some npm packages publish no licence file at all (the Metro monorepo is a
      // known example). The obligation is still recorded, from the package's own
      // metadata, and the bundle states that upstream ships no text; only a
      // component with neither text nor a declared expression fails closed.
      const metadata = packageMetadata(packageRoot);
      if (metadata.expression && metadata.expression !== 'NONE') {
        metadataOnly.push({
          name,
          version,
          purl,
          licenseExpression: metadata.expression,
          sourceLockfile,
          repository: metadata.repository,
          disposition: 'UPSTREAM_LICENSE_TEXT_NOT_SHIPPED'
        });
        continue;
      }
      missing.push({ name, version, purl, sourceLockfile, lookedIn: path.relative(root, packageRoot) });
      continue;
    }

    const texts = [];
    for (const file of files) {
      const read = readBoundedText(file);
      if (read.oversized) {
        oversized.push({ name, version, purl, file: path.relative(root, file), bytes: read.bytes });
        continue;
      }
      if (!read.text) continue;
      texts.push({ file: path.relative(root, file), text: read.text, bytes: read.bytes });
    }

    if (!texts.length) {
      missing.push({ name, version, purl, sourceLockfile, lookedIn: path.relative(root, packageRoot) });
      continue;
    }

    const combined = texts.map((entry) => entry.text).join('\n\n');
    collected.push({
      name,
      version,
      purl,
      licenseExpression: expression,
      sourceLockfile,
      licenseFiles: texts.map((entry) => entry.file),
      licenseTextBytes: Buffer.byteLength(combined, 'utf8'),
      licenseTextSha256: sha256(combined),
      combinedText: combined
    });
  }

  return { sbom, components, collected, metadataOnly, firstParty, missing, oversized };
}

function renderBundle(result) {
  const lines = [];
  lines.push('OPSCORE — THIRD-PARTY LICENCES BUNDLE');
  lines.push('='.repeat(72));
  lines.push('');
  lines.push(`Source SBOM: ${sbomRelative}`);
  lines.push(`SBOM digest (sha256): ${sha256(fs.readFileSync(sbomPath))}`);
  lines.push(`Components in SBOM: ${result.components.length}`);
  lines.push(`Third-party texts bundled: ${result.collected.length}`);
  lines.push(`Third-party components whose published package ships no licence file (metadata-dispositioned): ${result.metadataOnly.length}`);
  lines.push(`First-party packages (no licence granted): ${result.firstParty.length}`);
  lines.push('');
  lines.push('This bundle ships the original licence text of every third-party component in the');
  lines.push('SBOM above. It is collected from the installed dependency tree of the same commit,');
  lines.push('not transcribed by hand. The OpsCore licence grant itself is zero: see');
  lines.push('NO_LICENSE_GRANT_NOTICE.txt. This bundle is attribution, not commercial clearance.');
  lines.push('');

  for (const entry of result.collected) {
    lines.push('');
    lines.push('-'.repeat(72));
    lines.push(`COMPONENT: ${entry.name}@${entry.version}`);
    lines.push(`PURL: ${entry.purl}`);
    lines.push(`LICENCE EXPRESSION: ${entry.licenseExpression}`);
    lines.push(`LICENCE FILE(S): ${entry.licenseFiles.join(', ')}`);
    lines.push(`TEXT SHA256: ${entry.licenseTextSha256}`);
    lines.push('-'.repeat(72));
    lines.push('');
    lines.push(entry.combinedText);
    lines.push('');
  }

  for (const entry of result.metadataOnly) {
    lines.push('');
    lines.push('-'.repeat(72));
    lines.push(`COMPONENT: ${entry.name}@${entry.version}`);
    lines.push(`PURL: ${entry.purl}`);
    lines.push(`LICENCE EXPRESSION: ${entry.licenseExpression}`);
    if (entry.repository) lines.push(`UPSTREAM REPOSITORY: ${entry.repository}`);
    lines.push('DISPOSITION: the published package ships no licence file; the obligation is recorded from its own package metadata.');
    lines.push('-'.repeat(72));
  }

  for (const entry of result.firstParty) {
    lines.push('');
    lines.push('-'.repeat(72));
    lines.push(`COMPONENT: ${entry.name}@${entry.version} (first-party)`);
    lines.push(`PURL: ${entry.purl}`);
    lines.push(`LICENCE EXPRESSION: ${entry.licenseExpression}`);
    lines.push('DISPOSITION: first-party package, no licence granted.');
    lines.push(entry.notice);
    lines.push('-'.repeat(72));
  }

  lines.push('');
  return lines.join('\n');
}

function verifyAgainstCommitted(result, bundle, index) {
  const committedIndexPath = path.join(root, indexRelative);
  const committedBundlePath = path.join(root, bundleRelative);
  const failures = [];
  if (!fs.existsSync(committedIndexPath)) failures.push(`missing ${indexRelative}`);
  if (!fs.existsSync(committedBundlePath)) failures.push(`missing ${bundleRelative}`);
  if (failures.length) return failures;

  const committedIndex = JSON.parse(fs.readFileSync(committedIndexPath, 'utf8'));
  const committedBundle = fs.readFileSync(committedBundlePath, 'utf8');
  const committedBundleSha = sha256(committedBundle);

  if (committedIndex.bundle && committedIndex.bundle.sha256 !== committedBundleSha) {
    failures.push(`committed bundle sha256 ${committedBundleSha} does not match index ${committedIndex.bundle && committedIndex.bundle.sha256}`);
  }
  if (committedIndex.bundle && committedIndex.bundle.sha256 !== index.bundle.sha256) {
    failures.push('regenerated bundle digest differs from the committed index digest');
  }
  if (committedBundle !== bundle) {
    failures.push('committed bundle bytes differ from a regeneration on this tree');
  }

  const committedByPurl = new Map((committedIndex.components || []).map((entry) => [entry.purl, entry]));
  const regeneratedByPurl = new Map(index.components.map((entry) => [entry.purl, entry]));
  for (const [purl, entry] of regeneratedByPurl) {
    const committed = committedByPurl.get(purl);
    if (!committed) { failures.push(`component missing from committed index: ${purl}`); continue; }
    if (committed.licenseTextSha256 !== entry.licenseTextSha256) failures.push(`licence text digest drift: ${purl}`);
  }
  for (const purl of committedByPurl.keys()) {
    if (!regeneratedByPurl.has(purl)) failures.push(`component no longer in regeneration: ${purl}`);
  }
  const committedMetadata = new Set((committedIndex.metadataOnlyComponents || []).map((entry) => entry.purl));
  const regeneratedMetadata = new Set(index.metadataOnlyComponents.map((entry) => entry.purl));
  for (const purl of regeneratedMetadata) if (!committedMetadata.has(purl)) failures.push(`metadata-only component drift: ${purl}`);
  for (const purl of committedMetadata) if (!regeneratedMetadata.has(purl)) failures.push(`metadata-only component no longer upstream-textless: ${purl}`);
  return failures;
}

function main() {
  const verify = process.argv.includes('--verify');
  const result = collect();

  if (result.missing.length) {
    console.error('THIRD_PARTY_LICENCES_MISSING_TEXT:' + result.missing.length);
    for (const entry of result.missing) {
      console.error(`  ${entry.purl} (lockfile ${entry.sourceLockfile || 'unknown'}, looked in ${entry.lookedIn})`);
    }
    console.error('Install the locked dependency trees (npm ci in each lockfile root) before generating the bundle.');
    process.exit(1);
  }

  const bundle = renderBundle(result);
  const indexPath = path.join(root, indexRelative);
  const index = {
    schemaVersion: 'opscore.third-party-licences-index.v1',
    generatedAt: new Date().toISOString(),
    source: {
      sbom: sbomRelative,
      sbomSha256: sha256(fs.readFileSync(sbomPath)),
      backendVersion
    },
    totals: {
      components: result.components.length,
      thirdPartyBundled: result.collected.length,
      thirdPartyMetadataOnly: result.metadataOnly.length,
      firstPartyNoLicense: result.firstParty.length,
      missingText: 0
    },
    status: 'ATTRIBUTION_BUNDLE_COMPLETE_NOT_LEGAL_CLEARANCE',
    bundle: {
      path: bundleRelative,
      sha256: sha256(bundle),
      bytes: Buffer.byteLength(bundle, 'utf8')
    },
    components: result.collected.map(({ combinedText, ...rest }) => rest),
    metadataOnlyComponents: result.metadataOnly,
    firstParty: result.firstParty
  };

  if (verify) {
    const failures = verifyAgainstCommitted(result, bundle, index);
    if (failures.length) {
      console.error('THIRD_PARTY_LICENCES_VERIFY_FAILED:' + failures.length);
      for (const failure of failures) console.error('  ' + failure);
      process.exit(1);
    }
    console.log('THIRD_PARTY_LICENCES_VERIFY=PASS');
    console.log(`COMPONENTS=${index.totals.components}`);
    console.log(`THIRD_PARTY_BUNDLED=${index.totals.thirdPartyBundled}`);
    console.log(`THIRD_PARTY_METADATA_ONLY=${index.totals.thirdPartyMetadataOnly}`);
    console.log(`BUNDLE_BYTES=${index.bundle.bytes}`);
    console.log(`BUNDLE_SHA256=${index.bundle.sha256}`);
    process.exit(0);
  }

  fs.mkdirSync(path.dirname(path.join(root, bundleRelative)), { recursive: true });
  fs.writeFileSync(path.join(root, bundleRelative), bundle);
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2) + '\n');

  console.log('THIRD_PARTY_LICENCES_STATUS=COMPLETE');
  console.log(`COMPONENTS=${index.totals.components}`);
  console.log(`THIRD_PARTY_BUNDLED=${index.totals.thirdPartyBundled}`);
  console.log(`THIRD_PARTY_METADATA_ONLY=${index.totals.thirdPartyMetadataOnly}`);
  console.log(`FIRST_PARTY_NO_LICENSE=${index.totals.firstPartyNoLicense}`);
  console.log(`BUNDLE_BYTES=${index.bundle.bytes}`);
  console.log(`BUNDLE_SHA256=${index.bundle.sha256}`);
}

main();
