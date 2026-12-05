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
const loginSource = fs.readFileSync(path.join(root, 'src', 'components', 'LoginGate.js'), 'utf8');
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

// Verify the actual user-facing and startup paths, not merely imported helper names.
// Device acceptance remains a separate gate; these checks establish source wiring only.
const hasServerOriginField =
  /SERVER HTTPS ORIGIN/.test(loginSource) &&
  /onChangeText=\{setServerUrl\}/.test(loginSource) &&
  /setServerBaseUrl\(serverUrl\.trim\(\)\)/.test(loginSource);
const hasInviteDeepLinkBootstrap =
  /Linking\.getInitialURL\(\)\.then\(handleServerLink\)/.test(appSource) &&
  /Linking\.addEventListener\(['"]url['"],event=>handleServerLink\(event\?\.url\)\)/.test(appSource);
const hasPersistedOriginBootstrap =
  /await loadServerBaseUrl\(\)/.test(appSource) &&
  /loadServerBaseUrl\(\)\.then\(setServerUrl\)/.test(loginSource);
const hasServerConfigUi = hasServerOriginField && hasInviteDeepLinkBootstrap && hasPersistedOriginBootstrap;

const apiVersion = [...api.matchAll(/export const MOBILE_VERSION\s*=\s*['"]([^'"]+)['"]/g)];
const checks = [
  ['package version matches app.json', pkg.version === app.version],
  ['API MOBILE_VERSION matches package version', apiVersion.length === 1 && apiVersion[0][1] === pkg.version],
  ['package-lock top-level version matches package.json', lock.version === pkg.version],
  ['package-lock root package version matches package.json', lock.packages?.['']?.version === pkg.version],
  ['Android versionCode follows the SemVer mapping', Number.isInteger(derivedVersionCode) && app.android?.versionCode === derivedVersionCode],
  ['Android package ID is fixed to com.opscore.mobile', app.android?.package === 'com.opscore.mobile'],
  ['iOS bundle identifier configured', Boolean(app.ios?.bundleIdentifier)],
  ['Android cleartext traffic explicitly disabled by native manifest plugin', /android:usesCleartextTraffic/.test(fs.readFileSync(path.join(root, 'plugins', 'with-android-network-policy.js'), 'utf8')) && /android:usesCleartextTraffic.*false/.test(fs.readFileSync(path.join(root, 'plugins', 'with-android-network-policy.js'), 'utf8'))],
  ['Android OS backup explicitly disabled', app.android?.allowBackup === false],
  ['Android permissions are least privilege', JSON.stringify([...app.android?.permissions || []].sort()) === JSON.stringify([...expectedPermissions].sort())],
  ['unneeded Android permissions are blocked', blockedPermissions.every((permission) => app.android?.blockedPermissions?.includes(permission))],
  ['HTTPS origin validation present', /https:/.test(serverConfig) && /SERVER_URL_MUST_BE_ORIGIN_ONLY/.test(serverConfig)],
  ['OpsCore deep-link scheme configured', app.scheme === 'opscore'],
  ['server-origin entry, invite deep-link and persisted bootstrap are wired in app source', hasServerConfigUi],
  ['development EAS profile exists', Boolean(eas.build?.development)],
  ['preview EAS profile exists', Boolean(eas.build?.preview)],
  ['production EAS profile exists', Boolean(eas.build?.production)],
  ['submit production profile exists', Boolean(eas.submit?.production)],
  ['source entry exists', fs.existsSync(path.join(root, 'App.js'))],
];
for (const [label, ok] of checks) console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
const blockers = [
  'commercial Android signing has not been verified on this source run',
  'physical-device install, upgrade, rollback and runtime acceptance have not been performed',
];
if (!hasServerConfigUi) {
  blockers.push('server-origin entry, invite deep-link and persisted bootstrap are not fully wired in the application');
}
const summary = {
  version: pkg.version,
  androidVersionCode: app.android?.versionCode ?? null,
  derivedAndroidVersionCode: derivedVersionCode,
  androidPackage: app.android?.package,
  iosBundleIdentifier: app.ios?.bundleIdentifier,
  permissions: app.android?.permissions || [],
  scheme: app.scheme,
  lockfile: fs.existsSync(path.join(root, 'package-lock.json')) ? 'PRESENT' : 'NOT_INCLUDED',
  serverConfigUi: hasServerConfigUi ? 'WIRED_IN_SOURCE_DEVICE_ACCEPTANCE_PENDING' : 'UNWIRED',
  serverConfigWiring: {
    manualOriginEntry: hasServerOriginField,
    inviteDeepLinkHandling: hasInviteDeepLinkBootstrap,
    persistedOriginBootstrap: hasPersistedOriginBootstrap,
  },
  signedAndroid: 'UNVERIFIED',
  signedIOS: 'UNVERIFIED',
  physicalDevice: 'UNVERIFIED',
  releaseQualification: 'BLOCKED',
  blockers,
  truthBoundary: 'Passing source checks are not signing, artifact, physical-device, self-hosted-server or end-to-end acceptance evidence.',
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = checks.some(([, ok]) => !ok) ? 1 : 0;
