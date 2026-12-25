'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const { isInternalCommercialPath } = require('./commercial-package-scope');

const root = path.resolve(__dirname, '..');
const requested = process.argv[2];
if (!requested) throw new Error('CLIENT_ZIP_OUTPUT_REQUIRED');
const output = path.resolve(requested);
if (output === root || output.startsWith(root + path.sep)) {
  throw new Error('CLIENT_ZIP_OUTPUT_MUST_BE_OUTSIDE_SOURCE_TREE');
}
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
cp.execFileSync('zip', ['-q', '-r', output, '-@'], {
  cwd: root,
  input: files.join('\n') + '\n',
  stdio: ['pipe', 'inherit', 'inherit']
});
cp.execFileSync('unzip', ['-tq', output], { stdio: 'inherit' });
console.log('CLIENT_COMMERCIAL_ZIP_SCOPE_PASS files=' + files.length + ' bytes=' + fs.statSync(output).size);
