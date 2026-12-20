'use strict';

// Vendor browser runtimes during install/build; browser sessions load same-origin files only.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const WEB = path.join(ROOT, 'web');
const PACKAGES = [
  { name: 'maplibre-gl', version: '6.20.0', source: 'dist', target: 'vendor/maplibre-gl/6.20.0', license: ['LICENSE.txt', 'LICENSE'] },
  { name: 'h3-js', version: '4.2.1', source: 'dist', target: 'vendor/h3-js/4.2.1/dist', license: ['LICENSE'] },
  { name: 'cesium', version: '1.127.0', source: 'Build/Cesium', target: 'vendor/cesium/1.127.0/Build/Cesium', license: ['LICENSE.md', 'LICENSE'] }
];
function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', stdio: 'inherit' });
  if (result.status !== 0) throw new Error('VENDOR_COMMAND_FAILED:' + command);
}
function walk(dir, base = dir, output = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file, base, output);
    else if (entry.isFile()) {
      const bytes = fs.readFileSync(file);
      output.push({ path: path.relative(base, file).split(path.sep).join('/'), sha256: crypto.createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length });
    }
  }
  return output;
}
// Keep upstream license bytes intact, with an explicitly third-party filename.
// A root LICENSE would falsely imply a first-party license grant in release gates.
function copyThirdPartyLicense(pkgRoot, vendorRoot, candidates) {
  const name = candidates.find(candidate => fs.existsSync(path.join(pkgRoot, candidate)));
  if (!name) throw new Error('VENDOR_LICENSE_MISSING:' + path.basename(vendorRoot));
  const filename = 'THIRD_PARTY_' + path.basename(name);
  fs.mkdirSync(vendorRoot, { recursive: true });
  const bytes = fs.readFileSync(path.join(pkgRoot, name));
  fs.writeFileSync(path.join(vendorRoot, filename), bytes);
  // Remove only the legacy copy from this exact package/version directory.
  fs.rmSync(path.join(vendorRoot, path.basename(name)), { force: true });
  return { path: filename, upstreamPath: name, bytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex') };
}
function main() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-map-vendor-'));
  const manifest = { schemaVersion: 'opscore.map-vendor-manifest.v1', packages: [] };
  try {
    for (const item of PACKAGES) {
      const packed = spawnSync('npm', ['pack', item.name + '@' + item.version, '--silent'], { cwd: work, encoding: 'utf8' });
      if (packed.status !== 0) throw new Error('VENDOR_NPM_PACK_FAILED:' + item.name);
      const archive = packed.stdout.trim().split(/\r?\n/).filter(Boolean).at(-1);
      if (!archive || !fs.existsSync(path.join(work, archive))) throw new Error('VENDOR_ARCHIVE_MISSING:' + item.name);
      const unpack = path.join(work, item.name);
      fs.mkdirSync(unpack, { recursive: true });
      run('tar', ['-xzf', path.join(work, archive), '-C', unpack], work);
      const pkgRoot = path.join(unpack, 'package');
      const pkg = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
      if (pkg.name !== item.name || pkg.version !== item.version) throw new Error('VENDOR_PACKAGE_IDENTITY_MISMATCH:' + item.name);
      const source = path.join(pkgRoot, item.source);
      if (!fs.existsSync(source)) throw new Error('VENDOR_PACKAGE_DIST_MISSING:' + item.name);
      const destination = path.join(WEB, item.target);
      fs.rmSync(destination, { recursive: true, force: true });
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.cpSync(source, destination, { recursive: true });
      if (item.name === 'h3-js') {
        const esm = path.join(destination, 'h3-js.es.js');
        if (!fs.existsSync(esm)) throw new Error('VENDOR_H3_ESM_MISSING');
        fs.copyFileSync(esm, path.join(destination, 'h3-js.es.mjs'));
      }
      const licenseFile = copyThirdPartyLicense(pkgRoot, path.join(WEB, 'vendor', item.name, item.version), item.license);
      manifest.packages.push({ name: item.name, version: item.version, license: pkg.license || 'SEE_LICENSE_FILE', licenseFile, files: walk(destination) });
    }
    const manifestPath = path.join(WEB, 'vendor', 'MANIFEST.json');
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    process.stdout.write('OpsCore local map engines vendored: ' + manifest.packages.map(x => x.name + '@' + x.version).join(', ') + '\n');
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
}
if (require.main === module) main();
module.exports = { PACKAGES, walk, copyThirdPartyLicense };
