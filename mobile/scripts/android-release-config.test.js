'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { androidVersionCodeFor } = require('./android-versioning');

const root = path.resolve(__dirname, '..');
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const api = fs.readFileSync(path.join(root, 'src', 'api.js'), 'utf8');
const application = fs.readFileSync(path.join(root, 'App.js'), 'utf8');

test('Android package, version and code follow the central version scheme', () => {
  assert.equal(app.android.package, 'com.opscore.mobile');
  assert.equal(app.version, pkg.version);
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[''].version, pkg.version);
  assert.equal(app.android.versionCode, androidVersionCodeFor(pkg.version));
  assert.match(api, new RegExp(`MOBILE_VERSION\\s*=\\s*['"]${pkg.version.replaceAll('.', '\\.')}['"]`));
});

test('Android release config denies cleartext through the native manifest plugin and disables OS cloud backup', () => {
  assert.equal(app.android.usesCleartextTraffic, undefined, 'Expo app.json schema must not receive unsupported native manifest keys');
  assert.equal(app.android.allowBackup, false);
  assert.equal(app.plugins.find(x => Array.isArray(x) && x[0] === 'expo-secure-store')?.[1]?.configureAndroidBackup, true);
  assert.ok(app.plugins.includes('./plugins/with-android-network-policy'));
  const networkPlugin = fs.readFileSync(path.join(root, 'plugins', 'with-android-network-policy.js'), 'utf8');
  assert.match(networkPlugin, /android:usesCleartextTraffic/);
  assert.match(networkPlugin, /tools:node/);
});

test('permissions are limited to foreground location and camera', () => {
  assert.deepEqual([...app.android.permissions].sort(), ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'CAMERA'].sort());
  assert.ok(app.android.blockedPermissions.includes('android.permission.READ_EXTERNAL_STORAGE'));
  assert.ok(app.android.blockedPermissions.includes('android.permission.WRITE_EXTERNAL_STORAGE'));
  assert.ok(app.android.blockedPermissions.includes('android.permission.RECORD_AUDIO'));
  assert.ok(app.android.blockedPermissions.includes('android.permission.SYSTEM_ALERT_WINDOW'));
  assert.ok(app.android.blockedPermissions.includes('android.permission.ACCESS_BACKGROUND_LOCATION'));
  assert.doesNotMatch(application, /requestBackgroundPermissionsAsync|ACCESS_BACKGROUND_LOCATION/);
  assert.match(application, /launchImageLibraryAsync/);
  assert.doesNotMatch(application, /requestMediaLibraryPermissionsAsync/);
});

test('HTTPS-only origin validation and the OpsCore custom scheme are defined', () => {
  assert.equal(app.scheme, 'opscore');
  const serverConfig = fs.readFileSync(path.join(root, 'src', 'server-config.js'), 'utf8');
  assert.match(serverConfig, /ALLOWED_PROTOCOLS\s*=\s*\[['"]https:["']\]/);
  assert.match(serverConfig, /parseServerInviteLink/);
  assert.match(api, /API_BASE_URL_MUST_USE_HTTPS/);
});

test('operational QR scanner, manual HTTPS origin and invite deep links are wired into the app', () => {
  const login = fs.readFileSync(path.join(root, 'src', 'components', 'LoginGate.js'), 'utf8');
  const scanner = fs.readFileSync(path.join(root, 'src', 'components', 'AssetScanner.js'), 'utf8');
  assert.match(scanner, /CameraView/);
  assert.match(scanner, /barcodeTypes/);
  assert.doesNotMatch(login, /CameraView|barcodeTypes|setServerBaseUrl\(data\)/);
  assert.match(login, /api\.login\(email\.trim\(\), password, organizationId\)/);
  assert.match(login, /placeholder=["']https:/);
  assert.match(login, /setServerBaseUrl\(serverUrl\.trim\(\)\)/);
  assert.match(login, /loadServerBaseUrl\(\)/);
  assert.match(application, /Linking\.getInitialURL\(\)\.then\(handleServerLink\)/);
  assert.match(application, /Linking\.addEventListener\(['"]url['"],event=>handleServerLink\(event\?\.url\)\)/);
});
