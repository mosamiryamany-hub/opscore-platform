#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const installed = name => lock.packages?.[`node_modules/${name}`]?.version || null;
const allVersions = name => Object.entries(lock.packages || {})
  .filter(([p]) => p === `node_modules/${name}` || p.endsWith(`/node_modules/${name}`))
  .map(([, v]) => v.version);
const everyVersionIs = (name, expected) => {
  const versions = allVersions(name);
  return versions.length > 0 && versions.every(version => version === expected);
};
const major = value => Number(String(value || '').split('.')[0]);
const minor = value => Number(String(value || '').split('.')[1]);
const wsPatched = version => {
  const [majorVersion, minorVersion, patchVersion] = String(version || '').split('.').map(Number);
  return majorVersion > 8 ||
    (majorVersion === 8 && (minorVersion > 23 || (minorVersion === 23 && patchVersion >= 4))) ||
    (majorVersion === 7 && (minorVersion > 5 || (minorVersion === 5 && patchVersion >= 16))) ||
    (majorVersion === 6 && (minorVersion > 2 || (minorVersion === 2 && patchVersion >= 9))) ||
    (majorVersion === 5 && (minorVersion > 2 || (minorVersion === 2 && patchVersion >= 10)));
};
const appConfig = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const checks = [
  ['legacy newArchEnabled flag removed for SDK 58 schema', !Object.prototype.hasOwnProperty.call(appConfig.expo || {}, 'newArchEnabled')],
  ['Expo SDK 58 requested', /^\^?~?58\./.test(pkg.dependencies.expo)],
  ['lockfile resolves Expo SDK 58', major(installed('expo')) === 58],
  ['React Native 0.88 line', major(installed('react-native')) === 0 && minor(installed('react-native')) === 88],
  ['React 19.3 line', major(installed('react')) === 19 && minor(installed('react')) === 3],
  ['React DOM 19.3 line', major(installed('react-dom')) === 19 && minor(installed('react-dom')) === 3],
  ['Expo ImagePicker SDK 58 line', major(installed('expo-image-picker')) === 58],
  ['Expo Location SDK 58 line', major(installed('expo-location')) === 58],
  ['Expo Network SDK 58 line', major(installed('expo-network')) === 58],
  ['Expo SecureStore SDK 58 line', major(installed('expo-secure-store')) === 58],
  ['Expo SQLite SDK 58 line', major(installed('expo-sqlite')) === 58],
  ['node-forge patched version pinned', (pkg.overrides?.['node-forge'] || '').replace(/^\^/, '') === '1.6.0' && everyVersionIs('node-forge', '1.6.0')],
  ['plist binary parser patched version pinned', pkg.overrides?.plist === '5.1.2' && everyVersionIs('plist', '5.1.2')],
  ['glob absent or fixed line pinned everywhere', allVersions('glob').length === 0 || (pkg.overrides?.glob === '14.0.4' && everyVersionIs('glob', '14.0.4'))],
  ['minimatch patched line pinned everywhere', pkg.overrides?.minimatch === '11.0.31' && everyVersionIs('minimatch', '11.0.31')],
  ['nonrecursive glob matcher patched line pinned everywhere', pkg.overrides?.['@isaacs/nonrecursive-glob-match'] === '1.1.14' && everyVersionIs('@isaacs/nonrecursive-glob-match', '1.1.14')],
  ['ua-parser-js patched line pinned everywhere', pkg.overrides?.['ua-parser-js'] === '1.0.42' && everyVersionIs('ua-parser-js', '1.0.42')],
  ['brace expansion dependency line pinned', everyVersionIs('brace-expansion', '5.1.6')],
  ['all ws dependency copies patched for current advisories', allVersions('ws').length > 0 && allVersions('ws').every(wsPatched)]
];
const result = {
  schemaVersion: 'opscore.mobile-dependency-gate.v3',
  status: checks.every(([, ok]) => ok) ? 'PASS' : 'FAIL',
  releaseVersion: pkg.version,
  current: {
    expo: installed('expo'),
    reactNative: installed('react-native'),
    react: installed('react'),
    reactDom: installed('react-dom'),
    expoImagePicker: installed('expo-image-picker'),
    expoLocation: installed('expo-location'),
    expoNetwork: installed('expo-network'),
    expoSecureStore: installed('expo-secure-store'),
    expoSqlite: installed('expo-sqlite'),
    nodeForge: allVersions('node-forge'),
    plist: allVersions('plist'),
    glob: allVersions('glob'),
    minimatch: allVersions('minimatch'),
    nonrecursiveGlobMatch: allVersions('@isaacs/nonrecursive-glob-match'),
    uaParserJs: allVersions('ua-parser-js'),
    braceExpansion: allVersions('brace-expansion')
  },
  checks: checks.map(([name, ok]) => ({ name, status: ok ? 'PASS' : 'FAIL' })),
  truthBoundary: 'Dependency alignment only; signed native binaries and physical-device validation are separate acceptance gates.'
};
console.log(JSON.stringify(result, null, 2));
if (result.status !== 'PASS') process.exitCode = 1;
