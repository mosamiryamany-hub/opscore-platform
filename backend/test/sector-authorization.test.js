'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { Store } = require('../src/store');
const { EnterpriseSupplyChain } = require('../src/enterprise-supply-chain');

function fixture(t) {
  const db = openDb(':memory:');
  t.after(() => db.close());
  const store = new Store(db);
  const timestamp = '2026-12-16T00:00:00.000Z';
  db.prepare('INSERT INTO organizations(id,name,created_at) VALUES(?,?,?)').run('org_authz_test','Authz Test',timestamp);
  for (const [userId,email] of [['usr_admin_test','admin@example.invalid'],['usr_member_test','member@example.invalid']]) {
    db.prepare('INSERT INTO users(id,email,password_hash,created_at) VALUES(?,?,?,?)').run(userId,email,'test-hash',timestamp);
    db.prepare('INSERT INTO memberships(user_id,organization_id,role,created_at) VALUES(?,?,?,?)').run(userId,'org_authz_test',userId==='usr_admin_test'?'admin':'member',timestamp);
  }
  for (const siteId of ['site_a_test','site_b_test']) {
    db.prepare('INSERT INTO sites(id,organization_id,name,created_at,updated_at) VALUES(?,?,?,?,?)').run(siteId,'org_authz_test',siteId,timestamp,timestamp);
  }
  const admin = {organizationId:'org_authz_test',userId:'usr_admin_test',role:'admin',sessionId:'session_admin_test',source:'test'};
  const member = {organizationId:'org_authz_test',userId:'usr_member_test',role:'member',sessionId:'session_member_test',source:'test'};
  return {db,store,admin,member};
}

test('persisted sector grants enforce exact site access and revocation on the next check', t => {
  const {db,store,admin,member} = fixture(t);
  store.assignOrganizationSector(admin,{sectorCode:'manufacturing_industrial'});
  store.assignOrganizationSectorSite(admin,{sectorCode:'manufacturing_industrial',siteId:'site_a_test'});
  store.assignOrganizationSectorSite(admin,{sectorCode:'manufacturing_industrial',siteId:'site_b_test'});
  const grant = store.grantMembershipSectorSite(admin,{
    userId:member.userId,sectorCode:'manufacturing_industrial',siteId:'site_a_test',reason:'Assigned to site A'
  });
  assert.ok(store.listOrganizationSectorAssignments(admin).some(row=>row.sector_code==='manufacturing_industrial'));
  assert.ok(store.listOrganizationSectorSiteAssignments(admin,'manufacturing_industrial').some(row=>row.site_id==='site_a_test'));
  assert.ok(store.listMembershipSectorSiteGrants(admin,member.userId).some(row=>row.id===grant.id));

  assert.equal(store.authorizeSectorSite(member,{sectorCode:'manufacturing_industrial',siteId:'site_a_test'}).grantVerified,true);
  assert.throws(
    () => store.authorizeSectorSite(member,{sectorCode:'manufacturing_industrial',siteId:'site_b_test'}),
    {code:'SECTOR_GRANT_MISSING'}
  );
  const denied = db.prepare("SELECT decision,reason_code FROM authorization_decisions WHERE organization_id=? AND actor_user_id=? ORDER BY created_at DESC LIMIT 1").get(member.organizationId,member.userId);
  assert.equal(denied.decision,'deny');
  assert.equal(denied.reason_code,'SECTOR_GRANT_MISSING');

  store.revokeMembershipSectorSiteGrant(admin,{grantId:grant.id,reason:'Access removed'});
  assert.throws(
    () => store.authorizeSectorSite(member,{sectorCode:'manufacturing_industrial',siteId:'site_a_test'}),
    {code:'SECTOR_GRANT_MISSING'}
  );
  assert.equal(db.prepare('SELECT status FROM membership_sector_site_grants WHERE id=?').get(grant.id).status,'revoked');
});

test('sector-wide grants do not implicitly authorize site-scoped warehouse access', t => {
  const {store,admin,member} = fixture(t);
  store.assignOrganizationSector(admin,{sectorCode:'manufacturing_industrial'});
  store.assignOrganizationSectorSite(admin,{sectorCode:'manufacturing_industrial',siteId:'site_a_test'});
  store.grantMembershipSectorSite(admin,{
    userId:member.userId,sectorCode:'manufacturing_industrial',reason:'Sector-level catalogue access only'
  });

  assert.equal(store.authorizeSectorSite(member,{sectorCode:'manufacturing_industrial'}).grantVerified,true);
  assert.throws(
    () => store.authorizeSectorSite(member,{sectorCode:'manufacturing_industrial',siteId:'site_a_test'}),
    {code:'SECTOR_GRANT_MISSING'}
  );

  store.grantMembershipSectorSite(admin,{
    userId:member.userId,sectorCode:'manufacturing_industrial',siteId:'site_a_test',reason:'Explicit warehouse site access'
  });
  assert.equal(store.authorizeSectorSite(member,{sectorCode:'manufacturing_industrial',siteId:'site_a_test'}).grantVerified,true);
});

test('sector grant lifecycle rejects non-admin actors and API-key principals', t => {
  const {store,member} = fixture(t);
  assert.throws(
    () => store.assignOrganizationSector(member,{sectorCode:'manufacturing_industrial'}),
    {code:'FORBIDDEN'}
  );
  assert.throws(
    () => store.assignOrganizationSector({...member,role:'admin',apiKeyId:'key_test',sessionId:null},{sectorCode:'manufacturing_industrial'}),
    {code:'SECTOR_AUTHZ_SESSION_PRINCIPAL_REQUIRED'}
  );
});

test('legacy warehouse records remain unassigned until an administrator explicitly maps sector and site', t => {
  const {db,store,admin} = fixture(t);
  store.assignOrganizationSector(admin,{sectorCode:'manufacturing_industrial'});
  store.assignOrganizationSectorSite(admin,{sectorCode:'manufacturing_industrial',siteId:'site_a_test'});
  const timestamp='2026-12-16T00:00:00.000Z';
  db.prepare("INSERT INTO sc_warehouses (id,organization_id,warehouse_code,name,sector_code,country_code,timezone,address_json,status,created_by,created_at,updated_at,site_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,NULL)")
    .run('wh_legacy_test','org_authz_test','LEGACY','Legacy Warehouse','general','EG','UTC','{}','active',admin.userId,timestamp,timestamp);
  assert.equal(db.prepare('SELECT site_id FROM sc_warehouses WHERE id=?').get('wh_legacy_test').site_id,null);
  assert.ok(store.listUnassignedSectorResources(admin,'warehouses').some(row=>row.id==='wh_legacy_test'));
  const mapped=store.mapWarehouseSectorSite(admin,{
    warehouseId:'wh_legacy_test',sectorCode:'manufacturing_industrial',siteId:'site_a_test',
    reason:'Verified legacy warehouse ownership and site mapping'
  });
  assert.equal(mapped.sector_code,'manufacturing_industrial');
  assert.equal(mapped.site_id,'site_a_test');
});

test('legacy catalogue items stay quarantined until explicit admin sector mapping', t => {
  const {db,store,admin} = fixture(t);
  store.assignOrganizationSector(admin,{sectorCode:'manufacturing_industrial'});
  const timestamp='2026-12-16T00:00:00.000Z';
  db.prepare("INSERT INTO sc_items (id,organization_id,sku,name,sector_code,item_type,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)")
    .run('item_legacy_test','org_authz_test','LEGACY-ITEM','Legacy Item','general','material',admin.userId,timestamp,timestamp);
  assert.equal(db.prepare('SELECT sector_binding_status FROM sc_items WHERE id=?').get('item_legacy_test').sector_binding_status,'unassigned');
  assert.ok(store.listUnassignedSectorResources(admin,'items').some(row=>row.id==='item_legacy_test'));
  const mapped=store.mapLegacyItemSector(admin,{
    itemId:'item_legacy_test',sectorCode:'manufacturing_industrial',
    reason:'Verified catalogue ownership and sector classification'
  });
  assert.equal(mapped.sector_code,'manufacturing_industrial');
  assert.equal(mapped.sector_binding_status,'assigned');
});

test('disabling a tenant sector revokes all active grants and disables its sites', t => {
  const {db,store,admin,member}=fixture(t);
  store.assignOrganizationSector(admin,{sectorCode:'manufacturing_industrial'});
  store.assignOrganizationSectorSite(admin,{sectorCode:'manufacturing_industrial',siteId:'site_a_test'});
  const grant=store.grantMembershipSectorSite(admin,{
    userId:member.userId,sectorCode:'manufacturing_industrial',siteId:'site_a_test',reason:'Temporary access'
  });
  const disabled=store.disableOrganizationSector(admin,{sectorCode:'manufacturing_industrial',reason:'Sector decommissioned by tenant admin'});
  assert.equal(disabled.status,'disabled');
  assert.equal(db.prepare('SELECT status FROM organization_sector_site_assignments WHERE organization_id=? AND sector_code=? AND site_id=?').get(admin.organizationId,'manufacturing_industrial','site_a_test').status,'disabled');
  assert.equal(db.prepare('SELECT status FROM membership_sector_site_grants WHERE id=?').get(grant.id).status,'revoked');
  assert.throws(()=>store.authorizeSectorSite(member,{sectorCode:'manufacturing_industrial',siteId:'site_a_test'}),{code:'SECTOR_NOT_ENABLED_FOR_TENANT'});
});

test('disabling a sector site revokes only that site grant', t => {
  const {db,store,admin,member}=fixture(t);
  store.assignOrganizationSector(admin,{sectorCode:'manufacturing_industrial'});
  store.assignOrganizationSectorSite(admin,{sectorCode:'manufacturing_industrial',siteId:'site_a_test'});
  store.assignOrganizationSectorSite(admin,{sectorCode:'manufacturing_industrial',siteId:'site_b_test'});
  const grantA=store.grantMembershipSectorSite(admin,{userId:member.userId,sectorCode:'manufacturing_industrial',siteId:'site_a_test',reason:'Site A grant'});
  const grantB=store.grantMembershipSectorSite(admin,{userId:member.userId,sectorCode:'manufacturing_industrial',siteId:'site_b_test',reason:'Site B grant'});
  store.disableOrganizationSectorSite(admin,{sectorCode:'manufacturing_industrial',siteId:'site_a_test',reason:'Site A decommissioned'});
  assert.equal(db.prepare('SELECT status FROM membership_sector_site_grants WHERE id=?').get(grantA.id).status,'revoked');
  assert.equal(db.prepare('SELECT status FROM membership_sector_site_grants WHERE id=?').get(grantB.id).status,'active');
  assert.throws(()=>store.authorizeSectorSite(member,{sectorCode:'manufacturing_industrial',siteId:'site_a_test'}),{code:'SECTOR_GRANT_MISSING'});
  assert.equal(store.authorizeSectorSite(member,{sectorCode:'manufacturing_industrial',siteId:'site_b_test'}).grantVerified,true);
});

test('WMS session gate rejects and audits API-key principals', t => {
  const {db,store,member}=fixture(t);
  const apiKeyContext={organizationId:member.organizationId,userId:member.userId,role:'member',apiKeyId:'api_key_test',sessionId:null,source:'api_key'};
  assert.throws(()=>store.assertSectorSession(apiKeyContext),{code:'SECTOR_AUTHZ_SESSION_PRINCIPAL_REQUIRED'});
  const decision=db.prepare("SELECT decision,reason_code,resource_type,resource_id FROM authorization_decisions WHERE organization_id=? AND actor_user_id=? ORDER BY created_at DESC LIMIT 1").get(member.organizationId,member.userId);
  assert.equal(decision.decision,'deny');
  assert.equal(decision.reason_code,'SECTOR_AUTHZ_SESSION_PRINCIPAL_REQUIRED');
  assert.equal(decision.resource_type,'principal');
  assert.equal(decision.resource_id,'api_key_test');
});

test('catalogue stock quantity excludes warehouses outside the caller site grants', t => {
  const {db,store,admin} = fixture(t);
  const supply=new EnterpriseSupplyChain(store);
  const sectorCode='manufacturing_industrial';
  const timestamp='2026-12-16T00:00:00.000Z';
  store.assignOrganizationSector(admin,{sectorCode});
  store.assignOrganizationSectorSite(admin,{sectorCode,siteId:'site_a_test'});
  store.assignOrganizationSectorSite(admin,{sectorCode,siteId:'site_b_test'});
  store.grantMembershipSectorSite(admin,{userId:admin.userId,sectorCode,reason:'Sector catalogue access'});
  store.grantMembershipSectorSite(admin,{userId:admin.userId,sectorCode,siteId:'site_a_test',reason:'Site A stock access'});
  const warehouseA=supply.createWarehouse(admin,{code:'WH-A',name:'Warehouse A',sectorCode,siteId:'site_a_test',countryCode:'EG'});
  db.prepare("INSERT INTO sc_warehouses (id,organization_id,warehouse_code,name,sector_code,country_code,timezone,address_json,status,created_by,created_at,updated_at,site_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run('wh_site_b_test','org_authz_test','WH-B','Warehouse B',sectorCode,'EG','UTC','{}','active',admin.userId,timestamp,timestamp,'site_b_test');
  const item=supply.createItem(admin,{sku:'SKU-AUTHZ',name:'Authorized Item',sectorCode,itemType:'material',unitCode:'unit',currency:'EGP'});
  db.prepare('INSERT INTO sc_stock_balances (id,organization_id,item_id,warehouse_id,on_hand,reserved,updated_at) VALUES (?,?,?,?,?,?,?)')
    .run('balance_a_test','org_authz_test',item.id,warehouseA.id,5,0,timestamp);
  db.prepare('INSERT INTO sc_stock_balances (id,organization_id,item_id,warehouse_id,on_hand,reserved,updated_at) VALUES (?,?,?,?,?,?,?)')
    .run('balance_b_test','org_authz_test',item.id,'wh_site_b_test',100,0,timestamp);
  const listed=supply.listItems(admin,{sectorCode});
  assert.equal(listed.length,1);
  assert.equal(listed[0].available_quantity,5);
});

test('supplier and procurement lookups do not disclose an unauthorized sector', t => {
  const {db,store,admin} = fixture(t);
  const supply=new EnterpriseSupplyChain(store);
  const sectorA='manufacturing_industrial',sectorB='retail_distribution';
  const timestamp='2026-12-16T00:00:00.000Z';
  store.assignOrganizationSector(admin,{sectorCode:sectorA});
  store.assignOrganizationSector(admin,{sectorCode:sectorB});
  store.grantMembershipSectorSite(admin,{userId:admin.userId,sectorCode:sectorA,reason:'Sector A procurement'});
  const item=supply.createItem(admin,{sku:'ITEM-A',name:'Sector A Item',sectorCode:sectorA,itemType:'material'});
  db.prepare("INSERT INTO sc_suppliers (id,organization_id,supplier_code,name,country_code,status,metadata_json,created_by,created_at,updated_at,sector_code) VALUES (?,?,?,?,?,'active','{}',?,?,?,?)")
    .run('supplier_sector_b_test','org_authz_test','SUP-B','Sector B Supplier','EG',admin.userId,timestamp,timestamp,sectorB);
  assert.throws(
    ()=>supply.addSupplierOffer(admin,{supplierId:'supplier_sector_b_test',itemId:item.id,unitPrice:10}),
    {code:'SECTOR_GRANT_MISSING'}
  );
  assert.throws(
    ()=>supply.createPurchaseOrder(admin,{supplierId:'supplier_sector_b_test',lines:[{itemId:item.id,quantity:1,unitCost:10}]}),
    {code:'SECTOR_GRANT_MISSING'}
  );
});
