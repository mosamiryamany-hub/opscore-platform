'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeAssetScanCode}=require('../src/asset-scan');
test('asset scanner trims and preserves opaque printed identifiers',()=>{assert.equal(normalizeAssetScanCode('  OPS-PUMP-001  '),'OPS-PUMP-001')});
test('asset scanner rejects empty, oversized and control-character payloads',()=>{assert.equal(normalizeAssetScanCode('   '),null);assert.equal(normalizeAssetScanCode('x'.repeat(129)),null);assert.equal(normalizeAssetScanCode('ASSET\n001'),null)});
test('asset scanner refuses server setup URLs and structured invitation payloads',()=>{assert.equal(normalizeAssetScanCode('https://ops.example.com'),null);assert.equal(normalizeAssetScanCode('{"invite":"secret"}'),null)});

test('operational scanner describes asset lookup only and does not claim material resolution', () => {
 const fs = require('node:fs');
 const path = require('node:path');
 const root = path.resolve(__dirname, '..');
 const scanner = fs.readFileSync(path.join(root, 'src/components/AssetScanner.js'), 'utf8');
 assert.match(scanner, /Camera permission is required to scan an asset label/);
 assert.doesNotMatch(scanner, /asset or material label/i);
});

test('operational scanner controls have accessible names and 48-point targets',()=>{
 const fs=require('node:fs');
 const path=require('node:path');
 const root=path.resolve(__dirname,'..');
 const scanner=fs.readFileSync(path.join(root,'src/components/AssetScanner.js'),'utf8');
 const mission=fs.readFileSync(path.join(root,'src/components/MissionRoom.js'),'utf8');
 assert.match(scanner,/accessibilityLabel="Close asset scanner"/);
 assert.match(scanner,/accessibilityLabel="Cancel asset scan"/);
 assert.match(scanner,/accessibilityLabel=\{result \?/);
 assert.match(scanner,/minWidth:48,minHeight:48/);
 assert.match(mission,/scanButton:\{minWidth:48,minHeight:48/);
});
