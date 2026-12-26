'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const SAFE_PATH = ['/usr/bin', '/bin'].join(path.delimiter);
const childEnv = { ...process.env, PATH: SAFE_PATH };
const { isInternalCommercialPath } = require('./commercial-package-scope');

const root = path.resolve(__dirname, '..');
const requested = process.argv[2];
if (!requested) throw new Error('CLIENT_ZIP_OUTPUT_REQUIRED');
const output = path.resolve(requested);
if (!output.toLowerCase().endsWith('.zip') || output === root || output.startsWith(root + path.sep)) {
  throw new Error('CLIENT_ZIP_OUTPUT_PATH_INVALID');
}
const outputParent = fs.realpathSync(path.dirname(output));
const allowedOutputRoots = [os.tmpdir(), process.env.RUNNER_TEMP].filter(Boolean)
  .map(value => fs.realpathSync(value));
const outputAllowed = allowedOutputRoots.some(base => {
  const relative = path.relative(base, outputParent);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
});
if (!outputAllowed) throw new Error('CLIENT_ZIP_OUTPUT_MUST_BE_IN_TEMP_DIRECTORY');
if (fs.existsSync(output)) throw new Error('CLIENT_ZIP_OUTPUT_ALREADY_EXISTS');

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
    env: childEnv,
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
  cp.execFileSync('zip', ['-q', '-r', output, '-@'], {
    cwd: staging,
    input: stagedFiles.join('\n') + '\n',
    env: childEnv,
    stdio: ['pipe', 'inherit', 'inherit']
  });
  cp.execFileSync('unzip', ['-tq', output], { env: childEnv, stdio: 'inherit' });
} finally {
  fs.rmSync(staging, { recursive: true, force: true });
}
console.log('CLIENT_COMMERCIAL_ZIP_SCOPE_PASS files=' + files.length + ' bytes=' + fs.statSync(output).size);
