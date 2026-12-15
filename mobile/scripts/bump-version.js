#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { androidVersionCodeFor, compareReleaseVersions } = require('./android-versioning');

const root = path.resolve(__dirname, '..');
const nextVersion = process.argv[2];
if (!nextVersion) {
  console.error('Usage: node scripts/bump-version.js <MAJOR.MINOR.PATCH>');
  process.exit(2);
}

const packagePath = path.join(root, 'package.json');
const lockPath = path.join(root, 'package-lock.json');
const appPath = path.join(root, 'app.json');
const apiPath = path.join(root, 'src', 'api.js');
const readmePath = path.join(root, 'README.md');
const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
const currentVersion = pkg.version;
const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
const app = JSON.parse(fs.readFileSync(appPath, 'utf8'));
const currentAndroidVersionCode = app.expo.android?.versionCode;
const api = fs.readFileSync(apiPath, 'utf8');
let readme = fs.readFileSync(readmePath, 'utf8');

if (compareReleaseVersions(nextVersion, pkg.version) <= 0) {
  throw new Error('NEXT_MOBILE_VERSION_MUST_INCREASE');
}
if (app.expo.version !== pkg.version) throw new Error('CURRENT_APP_PACKAGE_VERSION_DRIFT');
if (app.expo.android?.versionCode !== androidVersionCodeFor(pkg.version)) throw new Error('CURRENT_ANDROID_VERSION_CODE_DRIFT');
if (app.expo.ios?.buildNumber !== pkg.version) throw new Error('CURRENT_IOS_BUILD_NUMBER_DRIFT');
if (lock.version !== pkg.version || lock.packages?.['']?.version !== pkg.version) {
  throw new Error('CURRENT_LOCKFILE_PACKAGE_VERSION_DRIFT');
}
const currentMobileVersion = [...api.matchAll(/export const MOBILE_VERSION\s*=\s*['"]([^'"]+)['"]/g)];
if (currentMobileVersion.length !== 1 || currentMobileVersion[0][1] !== pkg.version) {
  throw new Error('CURRENT_API_MOBILE_VERSION_DRIFT');
}

const versionCode = androidVersionCodeFor(nextVersion);
pkg.version = nextVersion;
lock.version = nextVersion;
if (lock.packages?.['']) lock.packages[''].version = nextVersion;
app.expo.version = nextVersion;
app.expo.android = app.expo.android || {};
app.expo.android.versionCode = versionCode;
app.expo.ios = app.expo.ios || {};
app.expo.ios.buildNumber = nextVersion;
const updatedApi = api.replace(/(export const MOBILE_VERSION\s*=\s*['"])[^'"]+(['"])/, `$1${nextVersion}$2`);
const readmeReplacements = [
  [`# OpsCore Mobile v${currentVersion}`, `# OpsCore Mobile v${nextVersion}`],
  [`- Mobile source version: **${currentVersion}**`, `- Mobile source version: **${nextVersion}**`],
  [`- Android version code: **${currentAndroidVersionCode}**`, `- Android version code: **${versionCode}**`]
];
for (const [before, after] of readmeReplacements) {
  if (readme.split(before).length - 1 !== 1) throw new Error('MOBILE_README_VERSION_METADATA_MISMATCH');
  readme = readme.replace(before, after);
}


const updates = [
  [packagePath, `${JSON.stringify(pkg, null, 2)}\n`],
  [lockPath, `${JSON.stringify(lock, null, 2)}\n`],
  [appPath, `${JSON.stringify(app, null, 2)}\n`],
  [apiPath, updatedApi],
  [readmePath, readme],
];
const staged = [];
try {
  for (const [file, contents] of updates) {
    const temp = `${file}.version-bump-${process.pid}.tmp`;
    fs.writeFileSync(temp, contents, { mode: 0o600 });
    staged.push([temp, file]);
  }
  for (const [temp, file] of staged) fs.renameSync(temp, file);
} catch (error) {
  for (const [temp] of staged) {
    try { fs.unlinkSync(temp); } catch {}
  }
  throw error;
}

console.log(JSON.stringify({
  version: nextVersion,
  androidVersionCode: versionCode,
  changed: ['package.json', 'package-lock.json', 'app.json', 'src/api.js', 'README.md'],
}, null, 2));
