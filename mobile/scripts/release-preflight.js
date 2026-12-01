#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { androidVersionCodeFor } = require('./android-versioning');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const eas = JSON.parse(fs.readFileSync(path.join(root, 'eas.json'), 'utf8'));
const api = fs.readFileSync(path.join(root, 'src', 'api.js'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
const serverConfig = fs.readFileSync(path.join(root, 'src', 'server-config.js'), 'utf8');
const expectedPermissions = ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'CAMERA'];
const blockedPermissions = [
  'android.permission.READ_MEDIA_IMAGES',
  'android.permission.READ_MEDIA_VIDEO',
  'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.RECORD_AUDIO',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.ACCESS_BACKGROUND_LOCATION',
];
let derivedVersionCode = null;
try { derivedVersionCode = androidVersionCodeFor(pkg.version); } catch {}
const apiVersion = [...api.matchAll(/export const MOBILE_VERSION\s*=\s*['"]([^'"]+)['"]/g)];
const hasConfigUi =
  /setServerBaseUrl\(serverAddress\)/.test(appSource) &&
  /loadServerBaseUrl\(\)/.test(appSource) &&
  /Linking\.getInitialURL\(\)/.test(appSource) &&
  /Linking\.addEventListener\('url'/.test(appSource) &&
  /parseServerInviteLink\(url\)/.test(appSource);
const checks = [
  ['package version matches app.json', pkg.version === app.version],
  ['API MOBILE_VERSION matches package version', apiVersion.length === 1 && apiVersion[0][1] === pkg.version],
  ['package-lock top-level version matches package.json', lock.version === pkg.version],
  ['package-lock root package version matches package.json', lock.packages?.['']?.version === pkg.version],
  ['Android versionCode follows the SemVer mapping', Number.isInteger(derivedVersionCode) && app.android?.versionCode === derivedVersionCode],
  ['Android package ID is fixed to com.opscore.mobile', app.android?.package === 'com.opscore.mobile'],
  ['iOS bundle identifier configured', Boolean(app.ios?.bundleIdentifier)],
  ['Android cleartext traffic explicitly disabled', app.android?.usesCleartextTraffic === false],
  ['Android OS backup explicitly disabled', app.android?.allowBackup === false],
  ['Android permissions are least privilege', JSON.stringify([...app.android?.permissions || []].sort()) === JSON.stringify([...expectedPermissions].sort())],
  ['unneeded Android permissions are blocked', blockedPermissions.every((permission) => app.android?.blockedPermissions?.includes(permission))],
  ['HTTPS origin validation present', /https:/.test(serverConfig) && /SERVER_URL_MUST_BE_ORIGIN_ONLY/.test(serverConfig)],
  ['OpsCore deep-link scheme configured', app.scheme === 'opscore'],
  ['development EAS profile exists', Boolean(eas.build?.development)],
  ['preview EAS profile exists', Boolean(eas.build?.preview)],
  ['production EAS profile exists', Boolean(eas.build?.production)],
  ['submit production profile exists', Boolean(eas.submit?.production)],
  ['source entry exists', fs.existsSync(path.join(root, 'App.js'))],
  ['self-hosted server onboarding is wired into login and app bootstrap', hasConfigUi],
];
for (const [label, ok] of checks) console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
const blockers = [
  'commercial Android signing has not been verified on this source run',
  'physical-device install, upgrade, rollback and runtime acceptance have not been performed',
  'self-hosted server onboarding requires runtime deep-link and physical-device acceptance',
];
const summary = {
  version: pkg.version,
  androidVersionCode: app.android?.versionCode ?? null,
  derivedAndroidVersionCode: derivedVersionCode,
  androidPackage: app.android?.package,
  iosBundleIdentifier: app.ios?.bundleIdentifier,
  permissions: app.android?.permissions || [],
  scheme: app.scheme,
  lockfile: fs.existsSync(path.join(root, 'package-lock.json')) ? 'PRESENT' : 'NOT_INCLUDED',
  serverConfigUi: hasConfigUi ? 'SOURCE_WIRED_RUNTIME_UNVERIFIED' : 'UNWIRED',
  signedAndroid: 'UNVERIFIED',
  signedIOS: 'UNVERIFIED',
  physicalDevice: 'UNVERIFIED',
  releaseQualification: 'BLOCKED',
  blockers,
  truthBoundary: 'Passing source checks are not signing, artifact, physical-device, self-hosted-server or end-to-end acceptance evidence.',
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = checks.some(([, ok]) => !ok) ? 1 : 0;
