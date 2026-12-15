'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { androidVersionCodeFor } = require('./android-versioning');
const { execFileSync } = require('node:child_process');

const sourceRoot = path.resolve(__dirname, '..');

test('bump-version updates package, lockfile, Android/iOS, API and README metadata in a temporary copy', (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-version-bump-'));
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));
  const scriptsDir = path.join(tempRoot, 'scripts');
  const srcDir = path.join(tempRoot, 'src');
  fs.mkdirSync(scriptsDir, { recursive: true });
  fs.mkdirSync(srcDir, { recursive: true });
  for (const file of ['package.json', 'package-lock.json', 'app.json', 'README.md']) {
    fs.copyFileSync(path.join(sourceRoot, file), path.join(tempRoot, file));
  }
  for (const file of ['bump-version.js', 'android-versioning.js']) {
    fs.copyFileSync(path.join(sourceRoot, 'scripts', file), path.join(scriptsDir, file));
  }
  fs.copyFileSync(path.join(sourceRoot, 'src', 'api.js'), path.join(srcDir, 'api.js'));

  const currentVersion = JSON.parse(fs.readFileSync(path.join(sourceRoot, 'package.json'), 'utf8')).version;
  const [major, minor, patch] = currentVersion.split('.').map(Number);
  const nextVersion = [major, minor, patch + 1].join('.');

  execFileSync(process.execPath, [path.join(scriptsDir, 'bump-version.js'), nextVersion], {
    cwd: tempRoot,
    stdio: 'pipe',
  });

  const pkg = JSON.parse(fs.readFileSync(path.join(tempRoot, 'package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(tempRoot, 'package-lock.json'), 'utf8'));
  const app = JSON.parse(fs.readFileSync(path.join(tempRoot, 'app.json'), 'utf8')).expo;
  const api = fs.readFileSync(path.join(srcDir, 'api.js'), 'utf8');
  const readme = fs.readFileSync(path.join(tempRoot, 'README.md'), 'utf8');
  assert.equal(pkg.version, nextVersion);
  assert.equal(lock.version, nextVersion);
  assert.equal(lock.packages[''].version, nextVersion);
  assert.equal(app.version, nextVersion);
  assert.equal(app.android.versionCode, androidVersionCodeFor(nextVersion));
  assert.equal(app.ios.buildNumber, nextVersion);
  assert.ok(readme.includes(`# OpsCore Mobile v${nextVersion}`));
  assert.ok(readme.includes(`- Mobile source version: **${nextVersion}**`));
  assert.ok(readme.includes(`- Android version code: **${androidVersionCodeFor(nextVersion)}**`));
  assert.match(api, new RegExp("MOBILE_VERSION\\s*=\\s*'" + nextVersion.replaceAll('.', '\\.') + "'"));
});
