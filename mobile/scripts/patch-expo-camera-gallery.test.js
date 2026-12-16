const test = require('node:test');
const assert = require('node:assert/strict');
const {patch, START, END, MARKER} = require('./patch-expo-camera-gallery');
const fixture = `import AVFoundation\nimport VisionKit\nclass CameraViewModule {\n${START}\n      let marker = CIDetectorTypeQRCode\n      promise.resolve(BarcodeUtils.getResultFrom(features))\n    }\n\n${END}\nKEEP_CAMERA_VIEW_AND_PERMISSIONS_UNCHANGED\n}`;
test('image scanning uses native Vision across requested symbologies, not QR-only CIDetector',()=>{
 const result = patch(fixture);
 for (const code of ['.ean13','.ean8','.upce','.code39','.code93','.code128','.itf14','.pdf417','.aztec','.dataMatrix','.codabar','.qr']) assert.ok(result.includes(code),code);
 assert.match(result,/VNDetectBarcodesRequest/);
 assert.match(result,/requestedTypes\.contains/);
 assert.doesNotMatch(result,/CIDetectorTypeQRCode/);
 assert.match(result,/guard url\.isFileURL/);
 assert.match(result,/observation\.payloadStringValue/);
 assert.match(result,/image\.imageOrientation/);
 assert.match(result,/data\.hasPrefix\("0"\)/);
 assert.ok(result.endsWith(fixture.slice(fixture.indexOf(END))));
 assert.doesNotMatch(result,/@unchecked Sendable|SWIFT_STRICT_CONCURRENCY|SWIFT_VERSION/);
});
test('patch repeats without changes; unknown upstream, duplicate handler and modified patch fail closed',()=>{
 const once=patch(fixture);assert.equal(patch(once),once);
 assert.throws(()=>patch('unrecognized upstream'),/HANDLER_NOT_UNIQUE/);
 assert.throws(()=>patch(fixture.replace('CIDetectorTypeQRCode','aDifferentScanner')),/UPSTREAM_CHANGED/);
 assert.throws(()=>patch(fixture+'\n'+START),/HANDLER_NOT_UNIQUE/);
 assert.throws(()=>patch(once.replace('VNDetectBarcodesRequest()','bad()')),/PATCH_DRIFT/);
 assert.equal(once.split(MARKER).length,2);
});
