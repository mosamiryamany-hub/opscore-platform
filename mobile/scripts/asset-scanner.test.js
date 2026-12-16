'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {normalizeOperationalScanCode}=require('../src/asset-scan');
const root=path.resolve(__dirname,'..');
const scanner=()=>fs.readFileSync(path.join(root,'src/components/AssetScanner.js'),'utf8');
const mission=()=>fs.readFileSync(path.join(root,'src/components/MissionRoom.js'),'utf8');

test('operational scanner trims and preserves opaque asset and material identifiers',()=>{
 assert.equal(normalizeOperationalScanCode('  OPS-PUMP-001  '),'OPS-PUMP-001');
 assert.equal(normalizeOperationalScanCode(' FILTER-001 '),'FILTER-001');
});
test('operational scanner rejects empty, oversized and control-character payloads',()=>{
 assert.equal(normalizeOperationalScanCode('   '),null);
 assert.equal(normalizeOperationalScanCode('x'.repeat(129)),null);
 assert.equal(normalizeOperationalScanCode('ASSET\n001'),null);
});
test('operational scanner refuses server setup URLs and structured invitation payloads',()=>{
 assert.equal(normalizeOperationalScanCode('https://ops.example.com'),null);
 assert.equal(normalizeOperationalScanCode('opscore://server/https%3A%2F%2Fops.example.com'),null);
 assert.equal(normalizeOperationalScanCode('{"invite":"secret"}'),null);
});
test('scanner resolves both asset and material SKU records through the read-only operational lookup',()=>{
 const source=scanner();
 assert.match(source,/api\.operationalCodeLookup\(code\)/);
 assert.doesNotMatch(source,/invitations\/accept|mobile-start|mobile-exchange|server-enroll/i);
 assert.match(source,/entityType==='asset'/);
 assert.match(source,/entityType==='part'/);
 assert.match(source,/stock_by_location/);
 assert.match(source,/never creates, reserves or modifies inventory/i);
});
test('operational scanner controls have accessible names and 48-point targets',()=>{
 const source=scanner();
 const missionSource=mission();
 assert.match(source,/accessibilityLabel="Close asset scanner"/);
 assert.match(source,/accessibilityLabel="Cancel asset scan"/);
 assert.match(source,/accessibilityLabel=\{result \?/);
 assert.match(source,/minWidth:48,minHeight:48/);
 assert.match(missionSource,/scanButton:\{minWidth:48,minHeight:48/);
});


test('camera and gallery request the same barcode formats; gallery failures never guess a code',()=>{
 const s=scanner();
 assert.match(s,/Camera\.scanFromURLAsync\(uri,BARCODE_TYPES\)/);
 assert.match(s,/barcodeScannerSettings=\{\{barcodeTypes:BARCODE_TYPES\}\}/);
 assert.doesNotMatch(s,/Platform\.OS==='ios'\?\['qr'\]/);
 assert.match(s,/matches\.length!==1/);
 assert.match(s,/selection\.canceled/);
 assert.match(s,/if\(!uri\)/);
 assert.match(s,/mime&&!mime\.startsWith\('image\/'\)/);
 assert.match(s,/finally\{setBusy\(false\);locked\.current=false;/);
 assert.match(s,/if\(!granted\.granted\)/);
 const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
 assert.match(pkg.scripts.postinstall,/patch-expo-camera-gallery\.js/);
});
