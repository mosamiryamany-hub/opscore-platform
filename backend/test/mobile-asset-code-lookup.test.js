'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {openDb}=require('../src/db');
const {Store}=require('../src/store');

function fixture(){
  const file=path.join(os.tmpdir(),'opscore-asset-scan-'+crypto.randomUUID()+'.db');
  const db=openDb(file);
  return {db,file,store:new Store(db,{sessionTtlHours:24})};
}
function close(f){
  f.db.close();
  for(const file of [f.file,f.file+'-wal',f.file+'-shm'])try{fs.unlinkSync(file)}catch{}
}
function org(store,email,name){
  store.bootstrap({orgName:name,email,password:'Strong-pass-2026'});
  return store.login(email,'Strong-pass-2026');
}

test('asset code lookup matches exact asset ID or external reference',()=>{
  const f=fixture();
  try{
    const owner=org(f.store,'asset-a@example.test','Asset A');
    const asset=f.store.createAsset(owner,{name:'Pump 01',assetType:'pump',externalRef:'PUMP-001'});
    assert.equal(f.store.lookupAssetByCode(owner,'PUMP-001').asset.id,asset.id);
    assert.equal(f.store.lookupAssetByCode(owner,asset.id).asset.name,'Pump 01');
    assert.deepEqual(f.store.lookupAssetByCode(owner,'unknown-code'),{status:'not_found'});
  }finally{close(f)}
});

test('asset code lookup is tenant-scoped and fails closed on duplicate external references',()=>{
  const f=fixture();
  try{
    const a=org(f.store,'asset-b@example.test','Asset B');
    const otherTenant={organizationId:'org-outside-current-tenant'};
    f.store.createAsset(a,{name:'Tenant A pump',assetType:'pump',externalRef:'SHARED-CODE'});
    assert.deepEqual(f.store.lookupAssetByCode(otherTenant,'SHARED-CODE'),{status:'not_found'});
    f.store.createAsset(a,{name:'Duplicate pump',assetType:'pump',externalRef:'SHARED-CODE'});
    assert.deepEqual(f.store.lookupAssetByCode(a,'SHARED-CODE'),{status:'ambiguous'});
  }finally{close(f)}
});

test('asset code lookup rejects malformed scanner input',()=>{
  const f=fixture();
  try{
    const owner=org(f.store,'asset-d@example.test','Asset D');
    assert.throws(()=>f.store.lookupAssetByCode(owner,' '),/ASSET_SCAN_CODE_INVALID/);
    assert.throws(()=>f.store.lookupAssetByCode(owner,'x'.repeat(129)),/ASSET_SCAN_CODE_INVALID/);
    assert.throws(()=>f.store.lookupAssetByCode(owner,'BAD\nCODE'),/ASSET_SCAN_CODE_INVALID/);
    assert.throws(()=>f.store.lookupAssetByCode(owner,'https://ops.example.com'),/ASSET_SCAN_CODE_INVALID/);
    assert.throws(()=>f.store.lookupAssetByCode(owner,'opscore://auth/callback?code=abc'),/ASSET_SCAN_CODE_INVALID/);
    assert.throws(()=>f.store.lookupAssetByCode(owner,'{"invite":"x"}'),/ASSET_SCAN_CODE_INVALID/);
  }finally{close(f)}
});
test('asset code lookup route enforces the read scope before returning tenant data',()=>{
  const server=fs.readFileSync(path.resolve(__dirname,'../src/server.js'),'utf8');
  const start=server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/assets')");
  const end=server.indexOf("const pm = url.pathname.match",start);
  assert.ok(start>=0&&end>start,'asset route must remain discoverable');
  const route=server.slice(start,end);
  assert.match(route,/requireScope\(c, 'read'\)/);
});
