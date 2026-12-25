'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const { isInternalCommercialPath } = require('./commercial-package-scope');

const root = path.resolve(__dirname, '..');
const requested = process.argv[2];
if (!requested || typeof requested !== 'string') throw new Error('CLIENT_ZIP_OUTPUT_REQUIRED');
// Reject null bytes and require a concrete output path outside the source tree.
if (requested.includes('\0')) throw new Error('CLIENT_ZIP_OUTPUT_INVALID');
const output = path.resolve(process.cwd(), requested);
const rootWithSep = root.endsWith(path.sep) ? root : root + path.sep;
if (output === root || output.startsWith(rootWithSep)) {
  throw new Error('CLIENT_ZIP_OUTPUT_MUST_BE_OUTSIDE_SOURCE_TREE');
}
// Ensure parent directory stays outside the source tree as well.
const outDir = path.dirname(output);
if (outDir === root || outDir.startsWith(rootWithSep)) {
  throw new Error('CLIENT_ZIP_OUTPUT_DIR_MUST_BE_OUTSIDE_SOURCE_TREE');
}
fs.mkdirSync(outDir, { recursive: true });
fs.rmSync(output, { force: true });

const files = [];
function walk(dir, relative = '') {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const rel = relative ? relative + '/' + entry.name : entry.name;
    if (entry.name === '.' || entry.name === '..' || entry.name.includes('/') || entry.name.includes('\\') || entry.name.includes('\0')) continue;
      const absolute = path.join(dir, entry.name);
      if (!absolute.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep) && absolute !== dir) continue;
    if (entry.isSymbolicLink()) throw new Error('CLIENT_ZIP_SYMLINK_FORBIDDEN:' + rel);
    if (entry.isDirectory()) {
      if (['.git', 'node_modules', 'data', 'backups', 'dist', 'evidence-pack'].includes(entry.name) ||
          rel === 'backend/data' || rel.startsWith('backend/data/')) continue;
      walk(absolute, rel);
    } else if (entry.isFile() && !isInternalCommercialPath(rel)) {
      files.push(rel);
    }
  }
}
walk(root);
if (!files.includes('mobile/BUILD.md')) throw new Error('MOBILE_BUILD_HANDOFF_MISSING');
if (!files.includes('docs/env.self-hosted.example')) throw new Error('SELF_HOSTED_ENV_TEMPLATE_MISSING');
if (!files.includes('docs/self-hosted/RUNTIME_COMPOSE.md')) throw new Error('SELF_HOSTED_RUNTIME_GUIDE_MISSING');

const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-client-package-'));
try {
  for (const rel of files) {
    const source = path.join(root, rel);
    const target = path.join(staging, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
    fs.chmodSync(target, fs.statSync(source).mode & 0o777);
  }

  // Regenerate the backend manifest and both SHA-256 lists against the actual
  // buyer ZIP contents, after internal-only files have been excluded.
  cp.execFileSync(process.execPath, ['scripts/generate-provenance.js'], {
    cwd: path.join(staging, 'backend'),
    stdio: 'inherit'
  });

  const stagedFiles = [];
  function collectStaged(dir, relative = '') {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name === '.' || entry.name === '..' || entry.name.includes('/') || entry.name.includes('\\') || entry.name.includes('\0')) continue;
      const rel = relative ? relative + '/' + entry.name : entry.name;
      if (entry.name === '.' || entry.name === '..' || entry.name.includes('/') || entry.name.includes('\\') || entry.name.includes('\0')) continue;
      const absolute = path.join(dir, entry.name);
      if (!absolute.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep) && absolute !== dir) continue;
      if (entry.isDirectory()) {
        if (['.git', 'node_modules', 'data', 'backups', 'dist', 'evidence-pack'].includes(entry.name)) continue;
        collectStaged(absolute, rel);
      } else if (entry.isFile()) stagedFiles.push(rel);
    }
  }
  collectStaged(staging);
  cp.execFileSync('zip', ['-q', '-r', output, '-@'], {
    cwd: staging,
    input: stagedFiles.join('\n') + '\n',
    stdio: ['pipe', 'inherit', 'inherit']
  });
  cp.execFileSync('unzip', ['-tq', output], { stdio: 'inherit' });
} finally {
  fs.rmSync(staging, { recursive: true, force: true });
}
console.log('CLIENT_COMMERCIAL_ZIP_SCOPE_PASS files=' + files.length + ' bytes=' + fs.statSync(output).size);
