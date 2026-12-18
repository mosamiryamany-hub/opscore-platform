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

test('operational code lookup does not expose legacy-only assets or inventory without explicit WMS grants',()=>{
  const f=fixture();
  try{
    const owner=org(f.store,'asset-a@example.test','Asset A');
    const asset=f.store.createAsset(owner,{name:'Pump 01',assetType:'pump',externalRef:'PUMP-001'});
    assert.equal(asset.site_id,null);
    assert.deepEqual(f.store.lookupOperationalCode(owner,'PUMP-001'),{status:'not_found'});
    assert.deepEqual(f.store.lookupOperationalCode(owner,asset.id),{status:'not_found'});

    const part=f.store.createPart(owner,{sku:'FILTER-001',name:'Filter cartridge',unit:'each'});
    const createdAt=new Date().toISOString();
    f.db.prepare('INSERT INTO inventory_locations (id,organization_id,name,created_at) VALUES (?,?,?,?)')
      .run('loc-material-a',owner.organizationId,'Main store',createdAt);
    f.db.prepare('INSERT INTO inventory_stock (id,organization_id,part_id,location_id,quantity,updated_at) VALUES (?,?,?,?,?,?)')
      .run('stock-material-a',owner.organizationId,part.id,'loc-material-a',7,createdAt);
    assert.deepEqual(f.store.lookupOperationalCode(owner,'FILTER-001'),{status:'not_found'});
    assert.deepEqual(f.store.lookupOperationalCode({organizationId:'another-tenant'},'FILTER-001'),{status:'not_found'});
  }finally{close(f)}
});

test('operational code lookup rejects malformed scanner input',()=>{
  const f=fixture();
  try{
    const owner=org(f.store,'asset-d@example.test','Asset D');
    for(const value of [' ','x'.repeat(129),'BAD\nCODE','https://ops.example.com','opscore://auth/callback?code=abc','{"invite":"x"}']){
      assert.throws(()=>f.store.lookupOperationalCode(owner,value),/OPERATIONAL_CODE_INVALID/);
    }
  }finally{close(f)}
});

test('operational code route requires a sector session and uses the canonical WMS resolver',()=>{
  const server=fs.readFileSync(path.resolve(__dirname,'../src/server.js'),'utf8');
  const start=server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/operational-codes')");
  const end=server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/assets')",start);
  assert.ok(start>=0&&end>start,'operational code route must remain discoverable');
  const route=server.slice(start,end);
  assert.match(route,/store\.assertSectorSession\(c\)/);
  assert.match(route,/requireScope\(c, 'read'\)/);
  assert.match(route,/new EnterpriseSupplyChain\(store\)/);
  assert.match(route,/lookupOperationalCode\(c, scanCode\)/);
  assert.doesNotMatch(route,/store\.lookupOperationalCode\(c, scanCode\)/);
});
