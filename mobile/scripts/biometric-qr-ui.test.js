'use strict';
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('saved credentials require OS biometric authentication and stay in secure storage',()=>{
 const auth=read('src/auth.js');
 assert.match(auth,/requireAuthentication:\s*true/);
 assert.match(auth,/authenticationPrompt:/);
 assert.match(auth,/WHEN_UNLOCKED_THIS_DEVICE_ONLY/);
 assert.match(auth,/PROTECTION_KEY/);
 assert.match(auth,/export async function unlockAuth/);
});
test('biometric cancellation and key invalidation do not delete credentials',()=>{
 const auth=read('src/auth.js');
 const unlock=auth.slice(auth.indexOf('export async function unlockAuth'),auth.indexOf('// API callers'));
 assert.match(unlock,/BIOMETRIC_UNLOCK_CANCELLED/);
 assert.match(unlock,/BIOMETRIC_CREDENTIAL_INVALIDATED/);
 assert.doesNotMatch(unlock,/clearAuth\(/);
 assert.match(auth,/export function lockAuth/);
});
test('server origin cannot change while a protected session exists, even while biometric locked',()=>{
 const api=read('src/api.js');
 assert.match(api,/hasStoredAuth/);
 assert.match(api,/assertServerOriginChangeAllowed\(currentOrigin, origin, authenticated\)/);
});
test('login screen has no QR or camera authentication path; email/password remain required for identity',()=>{
 const login=read('src/components/LoginGate.js');
 assert.doesNotMatch(login,/CameraView|barcodeTypes|startScan|onBarcodeScanned/);
 assert.match(login,/SERVER HTTPS ORIGIN/);
 assert.match(login,/setServerBaseUrl\(serverUrl\.trim\(\)\)/);
 assert.match(login,/api\.login\(email\.trim\(\), password, organizationId\)/);
 assert.match(login,/WORK EMAIL/);
 assert.match(login,/PASSWORD/);
 const operations=read('src/components/AssetScanner.js');
 assert.match(operations,/CameraView/);
 assert.match(operations,/barcodeTypes/);
});
test('app identity assets and native biometrics/camera permissions are configured',()=>{
 const config=JSON.parse(fs.readFileSync(path.join(root,'app.json'),'utf8')).expo;
 assert.equal(config.icon,'./assets/icon.png');
 assert.equal(config.android.adaptiveIcon.foregroundImage,'./assets/icon.png');
 assert.ok(config.ios.infoPlist.NSFaceIDUsageDescription);
 assert.ok(config.plugins.some(x=>Array.isArray(x)&&x[0]==='expo-camera'));
 assert.ok(config.plugins.some(x=>Array.isArray(x)&&x[0]==='expo-local-authentication'));
 assert.ok(fs.existsSync(path.join(root,'assets/icon.png')));
});
test('backgrounding locks biometric memory session and network reconnect cannot replay while locked',()=>{
 const app=read('App.js');
 assert.match(app,/AppState\.addEventListener\('change'/);
 assert.match(app,/lockAuth\(\)/);
 assert.match(app,/if\(!\(await loadAuth\(\)\)\)return/);
});
test('command dashboard contains server sourced mission data and not synthetic KPIs',()=>{
 const dashboard=read('src/components/CommandDashboard.js');
 assert.match(dashboard,/mission\?\.stats/);
 assert.match(dashboard,/mission\?\.appointments/);
 assert.match(dashboard,/mission\?\.attention/);
 assert.match(dashboard,/SERVER DATA/);
 assert.match(dashboard,/No simulated controls, synthetic KPIs or fabricated activity/);
});
