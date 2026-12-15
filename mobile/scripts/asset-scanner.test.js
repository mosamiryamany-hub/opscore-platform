'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeAssetScanCode}=require('../src/asset-scan');
test('asset scanner trims and preserves opaque printed identifiers',()=>{assert.equal(normalizeAssetScanCode('  OPS-PUMP-001  '),'OPS-PUMP-001')});
test('asset scanner rejects empty, oversized and control-character payloads',()=>{assert.equal(normalizeAssetScanCode('   '),null);assert.equal(normalizeAssetScanCode('x'.repeat(129)),null);assert.equal(normalizeAssetScanCode('ASSET\n001'),null)});
test('asset scanner refuses server setup URLs and structured invitation payloads',()=>{assert.equal(normalizeAssetScanCode('https://ops.example.com'),null);assert.equal(normalizeAssetScanCode('{"invite":"secret"}'),null)});
