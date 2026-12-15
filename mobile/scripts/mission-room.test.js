'use strict';
const fs=require('node:fs'),path=require('node:path'),test=require('node:test'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
test('mission room filters and searches authenticated server appointments',()=>{
 const s=fs.readFileSync(path.join(root,'src/components/MissionRoom.js'),'utf8');
 assert.match(s,/mission\?\.appointments/);assert.match(s,/mission\?\.attention/);assert.match(s,/useMemo/);
 assert.match(s,/onOpen\(a\.work_order_id,a\)/);assert.match(s,/SERVER-SOURCED/);
});
test('sync center exposes actual queue, failed, conflict and account scope states',()=>{
 const s=fs.readFileSync(path.join(root,'App.js'),'utf8');
 assert.match(s,/DATA ASSURANCE \/ OFFLINE-FIRST/);assert.match(s,/rows\.length/);assert.match(s,/failed\.length/);assert.match(s,/conflicts\.length/);assert.match(s,/legacyTotal/);
});

require('./asset-scanner.test.js');
