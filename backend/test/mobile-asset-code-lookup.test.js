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

test('operational code lookup matches exact asset ID or external reference',()=>{
  const f=fixture();
  try{
    const owner=org(f.store,'asset-a@example.test','Asset A');
    const asset=f.store.createAsset(owner,{name:'Pump 01',assetType:'pump',externalRef:'PUMP-001'});
    assert.equal(f.store.lookupOperationalCode(owner,'PUMP-001').asset.id,asset.id);
    assert.equal(f.store.lookupOperationalCode(owner,asset.id).asset.name,'Pump 01');
    assert.deepEqual(f.store.lookupOperationalCode(owner,'unknown-code'),{status:'not_found'});
  }finally{close(f)}
});

test('asset lookup is tenant-scoped and fails closed on duplicate external references',()=>{
  const f=fixture();
  try{
    const a=org(f.store,'asset-b@example.test','Asset B');
    const otherTenant={organizationId:'org-outside-current-tenant'};
    f.store.createAsset(a,{name:'Tenant A pump',assetType:'pump',externalRef:'SHARED-CODE'});
    assert.deepEqual(f.store.lookupOperationalCode(otherTenant,'SHARED-CODE'),{status:'not_found'});
    f.store.createAsset(a,{name:'Duplicate pump',assetType:'pump',externalRef:'SHARED-CODE'});
    assert.deepEqual(f.store.lookupOperationalCode(a,'SHARED-CODE'),{status:'ambiguous'});
  }finally{close(f)}
});

test('operational code lookup resolves inventory material SKU and read-only stock by location',()=>{
  const f=fixture();
  try{
    const owner=org(f.store,'material-a@example.test','Material A');
    const part=f.store.createPart(owner,{sku:'FILTER-001',name:'Filter cartridge',unit:'each'});
    const createdAt=new Date().toISOString();
    f.db.prepare('INSERT INTO inventory_locations (id,organization_id,name,created_at) VALUES (?,?,?,?)').run('loc-material-a',owner.organizationId,'Main store',createdAt);
    f.db.prepare('INSERT INTO inventory_stock (id,organization_id,part_id,location_id,quantity,updated_at) VALUES (?,?,?,?,?,?)').run('stock-material-a',owner.organizationId,part.id,'loc-material-a',7,createdAt);
    const bySku=f.store.lookupOperationalCode(owner,'FILTER-001');
    assert.equal(bySku.status,'matched');
    assert.equal(bySku.entityType,'part');
    assert.equal(bySku.part.id,part.id);
    assert.equal(bySku.part.total_quantity,7);
    assert.deepEqual(bySku.part.stock_by_location,[{location_name:'Main store',quantity:7}]);
    assert.equal(f.store.lookupOperationalCode(owner,part.id).entityType,'part');
    assert.deepEqual(f.store.lookupOperationalCode({organizationId:'another-tenant'},'FILTER-001'),{status:'not_found'});
    // Second tenant must use a separate virgin store — bootstrap is once per database.
    const otherFixture=fixture();
    try{
      const other=org(otherFixture.store,'material-b@example.test','Material B');
      otherFixture.store.createPart(other,{sku:'PRIVATE-002',name:'Other tenant valve'});
      assert.deepEqual(f.store.lookupOperationalCode(owner,'PRIVATE-002'),{status:'not_found'});
      assert.equal(otherFixture.store.lookupOperationalCode(other,'PRIVATE-002').entityType,'part');
    }finally{close(otherFixture)}
  }finally{close(f)}
});

test('operational code lookup fails closed when an asset reference and material SKU collide',()=>{
  const f=fixture();
  try{
    const owner=org(f.store,'collision@example.test','Collision Org');
    f.store.createAsset(owner,{name:'Pump',assetType:'pump',externalRef:'DUPLICATE-001'});
    f.store.createPart(owner,{sku:'DUPLICATE-001',name:'Valve'});
    assert.deepEqual(f.store.lookupOperationalCode(owner,'DUPLICATE-001'),{status:'ambiguous'});
  }finally{close(f)}
});

test('operational code lookup rejects malformed scanner input',()=>{
  const f=fixture();
  try{
    const owner=org(f.store,'asset-d@example.test','Asset D');
    assert.throws(()=>f.store.lookupOperationalCode(owner,' '),/OPERATIONAL_CODE_INVALID/);
    assert.throws(()=>f.store.lookupOperationalCode(owner,'x'.repeat(129)),/OPERATIONAL_CODE_INVALID/);
    assert.throws(()=>f.store.lookupOperationalCode(owner,'BAD\nCODE'),/OPERATIONAL_CODE_INVALID/);
    assert.throws(()=>f.store.lookupOperationalCode(owner,'https://ops.example.com'),/OPERATIONAL_CODE_INVALID/);
    assert.throws(()=>f.store.lookupOperationalCode(owner,'opscore://auth/callback?code=abc'),/OPERATIONAL_CODE_INVALID/);
    assert.throws(()=>f.store.lookupOperationalCode(owner,'{"invite":"x"}'),/OPERATIONAL_CODE_INVALID/);
  }finally{close(f)}
});
test('operational code lookup route enforces the read scope before returning tenant data',()=>{
  const server=fs.readFileSync(path.resolve(__dirname,'../src/server.js'),'utf8');
  const start=server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/operational-codes')");
  const end=server.indexOf("if (req.method === 'GET' && url.pathname === '/api/v1/assets')",start);
  assert.ok(start>=0&&end>start,'operational code route must remain discoverable');
  const route=server.slice(start,end);
  assert.match(route,/requireScope\(c, 'read'\)/);
  assert.match(route,/store\.lookupOperationalCode\(c, scanCode\)/);
});
