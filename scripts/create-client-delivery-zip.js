'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const { isInternalCommercialPath } = require('./commercial-package-scope');

const root = path.resolve(__dirname, '..');
const rootPrefix = root.endsWith(path.sep) ? root : root + path.sep;

function assertSafeRelSegment(name) {
  if (
    name === '.' ||
    name === '..' ||
    name.includes('/') ||
    name.includes('\\') ||
    name.includes('\0')
  ) {
    throw new Error('CLIENT_ZIP_UNSAFE_PATH_SEGMENT');
  }
}

function resolveOutputPath(requested) {
  if (!requested || typeof requested !== 'string' || requested.includes('\0')) {
    throw new Error('CLIENT_ZIP_OUTPUT_REQUIRED');
  }
  // Resolve the CLI path, then force it under an allowlisted temp root. This removes
  // path-traversal risk while preserving CI paths like $RUNNER_TEMP/file.zip.
  const resolved = path.resolve(requested);
  const baseName = path.basename(resolved);
  if (!baseName || baseName === '.' || baseName === '..') {
    throw new Error('CLIENT_ZIP_OUTPUT_BASENAME_INVALID');
  }
  const allowRoots = [path.resolve(os.tmpdir())];
  if (process.env.RUNNER_TEMP) allowRoots.push(path.resolve(process.env.RUNNER_TEMP));
  if (process.env.TMPDIR) allowRoots.push(path.resolve(process.env.TMPDIR));
  const parent = path.dirname(resolved);
  const allowed = allowRoots.some((rootDir) => {
    const prefix = rootDir.endsWith(path.sep) ? rootDir : rootDir + path.sep;
    return parent === rootDir || parent.startsWith(prefix);
  });
  if (!allowed) throw new Error('CLIENT_ZIP_OUTPUT_OUTSIDE_TMP');
  if (resolved === root || resolved.startsWith(rootPrefix)) {
    throw new Error('CLIENT_ZIP_OUTPUT_MUST_BE_OUTSIDE_SOURCE_TREE');
  }
  return resolved;
}

function listPackageFiles(dir, relative = '', acc = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    assertSafeRelSegment(entry.name);
    const rel = relative ? relative + '/' + entry.name : entry.name;
    const absolute = path.resolve(dir, entry.name);
    if (!absolute.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep) && absolute !== dir) {
      throw new Error('CLIENT_ZIP_PATH_ESCAPE:' + rel);
    }
    if (entry.isSymbolicLink()) throw new Error('CLIENT_ZIP_SYMLINK_FORBIDDEN:' + rel);
    if (entry.isDirectory()) {
      if (['.git', 'node_modules', 'data', 'backups', 'dist', 'evidence-pack'].includes(entry.name) ||
          rel === 'backend/data' || rel.startsWith('backend/data/')) {
        continue;
      }
      listPackageFiles(absolute, rel, acc);
    } else if (entry.isFile() && !isInternalCommercialPath(rel)) {
      acc.push(rel);
    }
  }
  return acc;
}

function listStagedFiles(dir, relative = '', acc = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    assertSafeRelSegment(entry.name);
    const rel = relative ? relative + '/' + entry.name : entry.name;
    const absolute = path.resolve(dir, entry.name);
    if (!absolute.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep) && absolute !== dir) {
      throw new Error('CLIENT_ZIP_PATH_ESCAPE:' + rel);
    }
    if (entry.isDirectory()) {
      if (['.git', 'node_modules', 'data', 'backups', 'dist', 'evidence-pack'].includes(entry.name)) continue;
      listStagedFiles(absolute, rel, acc);
    } else if (entry.isFile()) {
      acc.push(rel);
    }
  }
  return acc;
}

const output = resolveOutputPath(process.argv[2]);
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.rmSync(output, { force: true });

const files = listPackageFiles(root);
if (!files.includes('mobile/BUILD.md')) throw new Error('MOBILE_BUILD_HANDOFF_MISSING');
if (!files.includes('docs/env.self-hosted.example')) throw new Error('SELF_HOSTED_ENV_TEMPLATE_MISSING');
if (!files.includes('docs/self-hosted/RUNTIME_COMPOSE.md')) throw new Error('SELF_HOSTED_RUNTIME_GUIDE_MISSING');

const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-client-package-'));
try {
  for (const rel of files) {
    assertSafeRelSegment(path.basename(rel));
    const source = path.resolve(root, rel);
    if (!source.startsWith(rootPrefix) && source !== root) throw new Error('CLIENT_ZIP_SOURCE_ESCAPE:' + rel);
    const target = path.resolve(staging, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
    fs.chmodSync(target, fs.statSync(source).mode & 0o777);
  }

  // Regenerate the backend manifest against the actual buyer ZIP contents.
  cp.execFileSync(process.execPath, ['scripts/generate-provenance.js'], {
    cwd: path.join(staging, 'backend'),
    stdio: 'inherit',
    env: process.env
  });

  const stagedFiles = listStagedFiles(staging);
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
