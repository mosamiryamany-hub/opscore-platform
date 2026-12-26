'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const { isInternalCommercialPath } = require('./commercial-package-scope');

const root = path.resolve(__dirname, '..');
const FIXED_TOOL_DIRS = ['/usr/local/sbin', '/usr/local/bin', '/usr/sbin', '/usr/bin', '/sbin', '/bin'];
const FIXED_TOOL_ENV = { ...process.env, PATH: FIXED_TOOL_DIRS.join(':') };
function resolveTool(name) {
  for (const dir of FIXED_TOOL_DIRS) {
    const candidate = path.join(dir, name);
    if (fs.existsSync(candidate)) return candidate;
  }
  return name;
}
const OUTPUT_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.zip$/;
// Never widen the allow-list to a world-writable root such as os.tmpdir() (Sonar javascript:S5443).
// Callers opt in explicitly: GitHub runners export RUNNER_TEMP; local runs export
// OPSC_CLIENT_ZIP_OUTPUT_DIR pointing at a directory they created with mktemp -d.
const ALLOWED_OUTPUT_BASES = [process.env.OPSC_CLIENT_ZIP_OUTPUT_DIR, process.env.RUNNER_TEMP]
  .filter(value => typeof value === 'string' && value.length > 0)
  .map(dir => path.resolve(dir));
function resolveOutputPath(requested) {
  if (typeof requested !== 'string' || requested.length === 0) throw new Error('CLIENT_ZIP_OUTPUT_REQUIRED');
  const name = path.basename(requested);
  if (!OUTPUT_NAME_PATTERN.test(name) || name.includes('..')) throw new Error('CLIENT_ZIP_OUTPUT_PATH_INVALID');
  const resolved = path.resolve(requested);
  const base = ALLOWED_OUTPUT_BASES.find(candidate => resolved.startsWith(candidate + path.sep));
  if (!base) throw new Error('CLIENT_ZIP_OUTPUT_OUTSIDE_TEMPORARY_DIRECTORY');
  if (resolved === root || resolved.startsWith(root + path.sep)) {
    throw new Error('CLIENT_ZIP_OUTPUT_MUST_BE_OUTSIDE_SOURCE_TREE');
  }
  return resolved;
}
const output = resolveOutputPath(process.argv[2]);
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.rmSync(output, { force: true });

const files = [];
function walk(dir, relative = '') {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const rel = relative ? relative + '/' + entry.name : entry.name;
    const absolute = path.join(dir, entry.name);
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
      const rel = relative ? relative + '/' + entry.name : entry.name;
      const absolute = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (['.git', 'node_modules', 'data', 'backups', 'dist', 'evidence-pack'].includes(entry.name)) continue;
        collectStaged(absolute, rel);
      } else if (entry.isFile()) stagedFiles.push(rel);
    }
  }
  collectStaged(staging);
  cp.execFileSync(resolveTool('zip'), ['-q', '-r', output, '-@'], {
    cwd: staging,
    input: stagedFiles.join('\n') + '\n',
    stdio: ['pipe', 'inherit', 'inherit'],
    env: FIXED_TOOL_ENV
  });
  cp.execFileSync(resolveTool('unzip'), ['-tq', output], { stdio: 'inherit', env: FIXED_TOOL_ENV });
} finally {
  fs.rmSync(staging, { recursive: true, force: true });
}
console.log('CLIENT_COMMERCIAL_ZIP_SCOPE_PASS files=' + files.length + ' bytes=' + fs.statSync(output).size);
