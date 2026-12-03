'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const sourceRoot = path.resolve(__dirname, '..');

test('bump-version updates package, both lockfile versions, app and API in a temporary copy', (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-version-bump-'));
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));
  const scriptsDir = path.join(tempRoot, 'scripts');
  const srcDir = path.join(tempRoot, 'src');
  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.mkdirSync(srcDir, { recursive: true });
  for (const file of ['package.json', 'package-lock.json', 'app.json']) {
    fs.copyFileSync(path.join(sourceRoot, file), path.join(tempRoot, file));
  }
  for (const file of ['bump-version.js', 'android-versioning.js']) {
    fs.copyFileSync(path.join(sourceRoot, 'scripts', file), path.join(scriptsDir, file));
  }
  fs.copyFileSync(path.join(sourceRoot, 'src', 'api.js'), path.join(srcDir, 'api.js'));

  execFileSync(process.execPath, [path.join(scriptsDir, 'bump-version.js'), '0.1.17'], {
    cwd: tempRoot,
    stdio: 'pipe',
  });

  const pkg = JSON.parse(fs.readFileSync(path.join(tempRoot, 'package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(tempRoot, 'package-lock.json'), 'utf8'));
  const app = JSON.parse(fs.readFileSync(path.join(tempRoot, 'app.json'), 'utf8')).expo;
  const api = fs.readFileSync(path.join(srcDir, 'api.js'), 'utf8');
  assert.equal(pkg.version, '0.1.17');
  assert.equal(lock.version, '0.1.17');
  assert.equal(lock.packages[''].version, '0.1.17');
  assert.equal(app.version, '0.1.17');
  assert.equal(app.android.versionCode, 10_017);
  assert.match(api, /MOBILE_VERSION\s*=\s*'0\.1\.17'/);
});
