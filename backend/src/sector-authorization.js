'use strict';

const { id, now } = require('./security');
const { requireRole } = require('./rbac');
const { audit } = require('./audit');
const { recordAuthorizationDecision, listAuthorizationDecisions } = require('./authorization-evidence');
const { getSector } = require('./sector-registry');

function fail(code, status = 403) {
  const error = new Error(code);
  error.code = code;
  error.status = status;
  return error;
}
function clean(value) { return value == null ? '' : String(value).trim(); }
function requireTenantPrincipal(ctx) {
  if (!ctx || !ctx.organizationId || !ctx.userId || !ctx.sessionId || ctx.apiKeyId) throw fail('SECTOR_AUTHZ_SESSION_PRINCIPAL_REQUIRED', 401);
}
function requireAdmin(ctx) {
  try {
    requireRole(ctx.role, 'admin');
  } catch (error) {
    if (error && error.message === 'FORBIDDEN') throw fail('FORBIDDEN', 403);
    throw error;
  }
}
function withAtomicStore(store, operation) {
  const depth=Number(store._txDepth||0), outer=depth===0;
  if(outer) store.db.exec(store.db.engine==='postgres'?'BEGIN':'BEGIN IMMEDIATE');
  store._txDepth=depth+1;
  try {
    const result=operation();
    store._txDepth=Math.max(0,Number(store._txDepth||1)-1);
    if(outer) store.db.exec('COMMIT');
    return result;
  } catch(error) {
    store._txDepth=Math.max(0,Number(store._txDepth||1)-1);
    if(outer) {
      try { store.db.exec('ROLLBACK'); } catch(rollbackError) { error.rollbackCode=rollbackError.code||rollbackError.message; }
      if(error && error.authorizationDecision) {
        try { recordAuthorizationDecision(store.db,error.authorizationContext,error.authorizationDecision); }
        catch(evidenceError) { error.authorizationEvidenceError=String(evidenceError?.message||evidenceError).slice(0,120); }
      }
    }
    throw error;
  }
}
function attach(Store) {
  const p = Store.prototype;

  p.assignOrganizationSector = function(ctx, input = {}) {
    requireTenantPrincipal(ctx);
    requireAdmin(ctx);
    const sector = getSector(clean(input.sectorCode));
    const timestamp = now();
    const assignmentId = id('osa');
    this.db.prepare(`INSERT INTO organization_sector_assignments
      (id,organization_id,sector_code,status,created_by,created_at,updated_at)
      VALUES (?,?,?,'active',?,?,?)
      ON CONFLICT(organization_id,sector_code) DO UPDATE SET
        status='active',updated_at=excluded.updated_at`).run(
      assignmentId,ctx.organizationId,sector.sectorCode,ctx.userId,timestamp,timestamp
    );
    audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'sector_assignment_enabled',resourceType:'sector',resourceId:sector.sectorCode,metadata:{sectorCode:sector.sectorCode}});
    return this.db.prepare('SELECT * FROM organization_sector_assignments WHERE organization_id=? AND sector_code=?').get(ctx.organizationId,sector.sectorCode);
  };

  p.disableOrganizationSector = function(ctx, input = {}) {
    requireTenantPrincipal(ctx); requireAdmin(ctx);
    const sector=getSector(clean(input.sectorCode)),reason=clean(input.reason);
    if(reason.length<3||reason.length>500) throw fail('SECTOR_DISABLE_REASON_INVALID',422);
    const current=this.db.prepare('SELECT id,status FROM organization_sector_assignments WHERE organization_id=? AND sector_code=?').get(ctx.organizationId,sector.sectorCode);
    if(!current) throw fail('SECTOR_NOT_ENABLED_FOR_TENANT');
    const timestamp=now();
    this.db.prepare("UPDATE organization_sector_assignments SET status='disabled',updated_at=? WHERE organization_id=? AND sector_code=?").run(timestamp,ctx.organizationId,sector.sectorCode);
    this.db.prepare("UPDATE organization_sector_site_assignments SET status='disabled',updated_at=? WHERE organization_id=? AND sector_code=?").run(timestamp,ctx.organizationId,sector.sectorCode);
    this.db.prepare("UPDATE membership_sector_site_grants SET status='revoked',revoked_at=?,revoked_by=?,reason=CASE WHEN reason='' THEN ? ELSE reason || ' | ' || ? END WHERE organization_id=? AND sector_code=? AND status='active'")
      .run(timestamp,ctx.userId,reason,reason,ctx.organizationId,sector.sectorCode);
    audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'sector_assignment_disabled',resourceType:'sector',resourceId:sector.sectorCode,metadata:{reason}});
    return this.db.prepare('SELECT * FROM organization_sector_assignments WHERE organization_id=? AND sector_code=?').get(ctx.organizationId,sector.sectorCode);
  };

  p.assignOrganizationSectorSite = function(ctx, input = {}) {
    requireTenantPrincipal(ctx);
    requireAdmin(ctx);
    const sector = getSector(clean(input.sectorCode));
    const siteId = clean(input.siteId);
    if (!siteId) throw fail('SECTOR_SITE_REQUIRED', 400);
    const assignment = this.db.prepare(`SELECT id FROM organization_sector_assignments
      WHERE organization_id=? AND sector_code=? AND status='active'`).get(ctx.organizationId,sector.sectorCode);
    if (!assignment) throw fail('SECTOR_NOT_ENABLED_FOR_TENANT');
    const site = this.db.prepare('SELECT id FROM sites WHERE organization_id=? AND id=?').get(ctx.organizationId,siteId);
    if (!site) throw fail('SECTOR_SITE_NOT_FOUND',404);
    const timestamp = now();
    this.db.prepare(`INSERT INTO organization_sector_site_assignments
      (id,organization_id,sector_code,site_id,status,created_by,created_at,updated_at)
      VALUES (?,?,?,?,'active',?,?,?)
      ON CONFLICT(organization_id,sector_code,site_id) DO UPDATE SET
        status='active',updated_at=excluded.updated_at`).run(
      id('ossa'),ctx.organizationId,sector.sectorCode,siteId,ctx.userId,timestamp,timestamp
    );
    audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'sector_site_assignment_enabled',resourceType:'site',resourceId:siteId,metadata:{sectorCode:sector.sectorCode,siteId}});
    return this.db.prepare('SELECT * FROM organization_sector_site_assignments WHERE organization_id=? AND sector_code=? AND site_id=?').get(ctx.organizationId,sector.sectorCode,siteId);
  };

  p.disableOrganizationSectorSite = function(ctx, input = {}) {
    requireTenantPrincipal(ctx); requireAdmin(ctx);
    const sector=getSector(clean(input.sectorCode)),siteId=clean(input.siteId),reason=clean(input.reason);
    if(!siteId||reason.length<3||reason.length>500) throw fail('SECTOR_SITE_DISABLE_INPUT_INVALID',422);
    const current=this.db.prepare('SELECT id,status FROM organization_sector_site_assignments WHERE organization_id=? AND sector_code=? AND site_id=?').get(ctx.organizationId,sector.sectorCode,siteId);
    if(!current) throw fail('SECTOR_SITE_NOT_FOUND',404);
    const timestamp=now();
    this.db.prepare("UPDATE organization_sector_site_assignments SET status='disabled',updated_at=? WHERE organization_id=? AND sector_code=? AND site_id=?").run(timestamp,ctx.organizationId,sector.sectorCode,siteId);
    this.db.prepare("UPDATE membership_sector_site_grants SET status='revoked',revoked_at=?,revoked_by=?,reason=CASE WHEN reason='' THEN ? ELSE reason || ' | ' || ? END WHERE organization_id=? AND sector_code=? AND site_id=? AND status='active'")
      .run(timestamp,ctx.userId,reason,reason,ctx.organizationId,sector.sectorCode,siteId);
    audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'sector_site_assignment_disabled',resourceType:'site',resourceId:siteId,metadata:{sectorCode:sector.sectorCode,reason}});
    return this.db.prepare('SELECT * FROM organization_sector_site_assignments WHERE organization_id=? AND sector_code=? AND site_id=?').get(ctx.organizationId,sector.sectorCode,siteId);
  };

  p.mapLegacyItemSector = function(ctx, input = {}) {
    requireTenantPrincipal(ctx); requireAdmin(ctx);
    const itemId=clean(input.itemId),sector=getSector(clean(input.sectorCode)),reason=clean(input.reason);
    if(!itemId||reason.length<3||reason.length>500) throw fail('ITEM_MAPPING_INPUT_INVALID',422);
    const enabled=this.db.prepare("SELECT id FROM organization_sector_assignments WHERE organization_id=? AND sector_code=? AND status='active'").get(ctx.organizationId,sector.sectorCode);
    if(!enabled) throw fail('SECTOR_NOT_ENABLED_FOR_TENANT');
    const item=this.db.prepare('SELECT id,sector_code,sector_binding_status FROM sc_items WHERE organization_id=? AND id=?').get(ctx.organizationId,itemId);
    if(!item) throw fail('ITEM_NOT_FOUND',404);
    if(item.sector_binding_status==='assigned') throw fail('ITEM_ALREADY_SECTOR_ASSIGNED',409);
    const poConflict=this.db.prepare("SELECT 1 FROM sc_purchase_order_lines l JOIN sc_purchase_orders p ON p.id=l.purchase_order_id AND p.organization_id=l.organization_id WHERE l.organization_id=? AND l.item_id=? AND p.sector_code IS NOT NULL AND p.sector_code<>? LIMIT 1").get(ctx.organizationId,itemId,sector.sectorCode);
    if(poConflict) throw fail('ITEM_PURCHASE_ORDER_SECTOR_CONFLICT',409);
    const supplierConflict=this.db.prepare("SELECT 1 FROM sc_supplier_items si JOIN sc_suppliers s ON s.id=si.supplier_id AND s.organization_id=si.organization_id WHERE si.organization_id=? AND si.item_id=? AND si.active=1 AND s.sector_code IS NOT NULL AND s.sector_code<>? LIMIT 1").get(ctx.organizationId,itemId,sector.sectorCode);
    if(supplierConflict) throw fail('ITEM_SUPPLIER_SECTOR_CONFLICT',409);
    this.db.prepare("UPDATE sc_items SET sector_code=?,sector_binding_status='assigned',updated_at=? WHERE organization_id=? AND id=?")
      .run(sector.sectorCode,now(),ctx.organizationId,itemId);
    audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'legacy_item_sector_mapped',resourceType:'supply_item',resourceId:itemId,metadata:{previousSectorCode:item.sector_code,previousBindingStatus:item.sector_binding_status,sectorCode:sector.sectorCode,reason}});
    return this.db.prepare('SELECT id,sector_code,sector_binding_status FROM sc_items WHERE organization_id=? AND id=?').get(ctx.organizationId,itemId);
  };

  p.mapLegacySupplierSector = function(ctx, input = {}) {
    requireTenantPrincipal(ctx); requireAdmin(ctx);
    const supplierId=clean(input.supplierId),sector=getSector(clean(input.sectorCode)),reason=clean(input.reason);
    if(!supplierId||reason.length<3||reason.length>500) throw fail('SUPPLIER_MAPPING_INPUT_INVALID',422);
    const enabled=this.db.prepare("SELECT id FROM organization_sector_assignments WHERE organization_id=? AND sector_code=? AND status='active'").get(ctx.organizationId,sector.sectorCode);
    if(!enabled) throw fail('SECTOR_NOT_ENABLED_FOR_TENANT');
    const supplier=this.db.prepare('SELECT id,sector_code FROM sc_suppliers WHERE organization_id=? AND id=?').get(ctx.organizationId,supplierId);
    if(!supplier) throw fail('SUPPLIER_NOT_FOUND',404);
    if(supplier.sector_code) throw fail('SUPPLIER_ALREADY_SECTOR_ASSIGNED',409);
    const offerState=this.db.prepare("SELECT COUNT(*) total,COUNT(CASE WHEN i.sector_binding_status='assigned' THEN 1 END) assigned FROM sc_supplier_items si JOIN sc_items i ON i.id=si.item_id AND i.organization_id=si.organization_id WHERE si.organization_id=? AND si.supplier_id=? AND si.active=1").get(ctx.organizationId,supplierId);
    if(Number(offerState.total)!==Number(offerState.assigned)) throw fail('SUPPLIER_OFFERS_REQUIRE_ITEM_MAPPING_FIRST',409);
    const other=this.db.prepare("SELECT DISTINCT i.sector_code FROM sc_supplier_items si JOIN sc_items i ON i.id=si.item_id AND i.organization_id=si.organization_id WHERE si.organization_id=? AND si.supplier_id=? AND si.active=1 AND i.sector_binding_status='assigned' AND i.sector_code<>?").get(ctx.organizationId,supplierId,sector.sectorCode);
    if(other) throw fail('SUPPLIER_CROSS_SECTOR_MAPPING_FORBIDDEN',409);
    this.db.prepare('UPDATE sc_suppliers SET sector_code=?,updated_at=? WHERE organization_id=? AND id=?').run(sector.sectorCode,now(),ctx.organizationId,supplierId);
    audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'legacy_supplier_sector_mapped',resourceType:'supplier',resourceId:supplierId,metadata:{previousSectorCode:supplier.sector_code,sectorCode:sector.sectorCode,reason}});
    return this.db.prepare('SELECT id,sector_code FROM sc_suppliers WHERE organization_id=? AND id=?').get(ctx.organizationId,supplierId);
  };

  p.mapLegacyPurchaseOrderSector = function(ctx, input = {}) {
    requireTenantPrincipal(ctx); requireAdmin(ctx);
    const purchaseOrderId=clean(input.purchaseOrderId),sector=getSector(clean(input.sectorCode)),reason=clean(input.reason);
    if(!purchaseOrderId||reason.length<3||reason.length>500) throw fail('PURCHASE_ORDER_MAPPING_INPUT_INVALID',422);
    const enabled=this.db.prepare("SELECT id FROM organization_sector_assignments WHERE organization_id=? AND sector_code=? AND status='active'").get(ctx.organizationId,sector.sectorCode);
    if(!enabled) throw fail('SECTOR_NOT_ENABLED_FOR_TENANT');
    const po=this.db.prepare('SELECT p.id,p.sector_code,s.sector_code supplier_sector_code FROM sc_purchase_orders p JOIN sc_suppliers s ON s.id=p.supplier_id AND s.organization_id=p.organization_id WHERE p.organization_id=? AND p.id=?').get(ctx.organizationId,purchaseOrderId);
    if(!po) throw fail('PURCHASE_ORDER_NOT_FOUND',404);
    if(po.sector_code) throw fail('PURCHASE_ORDER_ALREADY_SECTOR_ASSIGNED',409);
    if(po.supplier_sector_code!==sector.sectorCode) throw fail('PURCHASE_ORDER_SUPPLIER_SECTOR_MISMATCH',409);
    const lineState=this.db.prepare("SELECT COUNT(*) total,COUNT(CASE WHEN i.sector_binding_status='assigned' THEN 1 END) assigned FROM sc_purchase_order_lines l JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id WHERE l.organization_id=? AND l.purchase_order_id=?").get(ctx.organizationId,purchaseOrderId);
    const lineSectors=this.db.prepare("SELECT DISTINCT i.sector_code FROM sc_purchase_order_lines l JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id WHERE l.organization_id=? AND l.purchase_order_id=? AND i.sector_binding_status='assigned'").all(ctx.organizationId,purchaseOrderId).map(row=>row.sector_code);
    if(Number(lineState.total)!==Number(lineState.assigned)||lineSectors.length!==1||lineSectors[0]!==sector.sectorCode) throw fail('PURCHASE_ORDER_SECTOR_MAPPING_AMBIGUOUS',409);
    this.db.prepare('UPDATE sc_purchase_orders SET sector_code=?,updated_at=? WHERE organization_id=? AND id=?').run(sector.sectorCode,now(),ctx.organizationId,purchaseOrderId);
    audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'legacy_purchase_order_sector_mapped',resourceType:'purchase_order',resourceId:purchaseOrderId,metadata:{previousSectorCode:po.sector_code,sectorCode:sector.sectorCode,reason}});
    return this.db.prepare('SELECT id,sector_code FROM sc_purchase_orders WHERE organization_id=? AND id=?').get(ctx.organizationId,purchaseOrderId);
  };

  p.mapWarehouseSectorSite = function(ctx, input = {}) {
    requireTenantPrincipal(ctx);
    requireAdmin(ctx);
    const warehouseId = clean(input.warehouseId);
    const sector = getSector(clean(input.sectorCode));
    const siteId = clean(input.siteId);
    const reason = clean(input.reason);
    if (!warehouseId || !siteId || reason.length < 3 || reason.length > 500) throw fail('WAREHOUSE_MAPPING_INPUT_INVALID',422);
    const site = this.db.prepare('SELECT id FROM sites WHERE organization_id=? AND id=?').get(ctx.organizationId,siteId);
    if (!site) throw fail('SECTOR_SITE_NOT_FOUND',404);
    const sectorAssignment = this.db.prepare("SELECT id FROM organization_sector_assignments WHERE organization_id=? AND sector_code=? AND status='active'").get(ctx.organizationId,sector.sectorCode);
    if (!sectorAssignment) throw fail('SECTOR_NOT_ENABLED_FOR_TENANT');
    const siteAssignment = this.db.prepare("SELECT id FROM organization_sector_site_assignments WHERE organization_id=? AND sector_code=? AND site_id=? AND status='active'").get(ctx.organizationId,sector.sectorCode,siteId);
    if (!siteAssignment) throw fail('SECTOR_SITE_NOT_ASSIGNED',404);
    const warehouse = this.db.prepare('SELECT id,sector_code,site_id FROM sc_warehouses WHERE organization_id=? AND id=?').get(ctx.organizationId,warehouseId);
    if (!warehouse) throw fail('WAREHOUSE_NOT_FOUND',404);
    if (warehouse.site_id) throw fail('WAREHOUSE_ALREADY_SITE_ASSIGNED',409);
    this.db.prepare('UPDATE sc_warehouses SET sector_code=?,site_id=?,updated_at=? WHERE organization_id=? AND id=?')
      .run(sector.sectorCode,siteId,now(),ctx.organizationId,warehouseId);
    audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'warehouse_sector_site_mapped',resourceType:'warehouse',resourceId:warehouseId,metadata:{previousSectorCode:warehouse.sector_code,previousSiteId:warehouse.site_id,sectorCode:sector.sectorCode,siteId,reason}});
    return this.db.prepare('SELECT * FROM sc_warehouses WHERE organization_id=? AND id=?').get(ctx.organizationId,warehouseId);
  };

  p.grantMembershipSectorSite = function(ctx, input = {}) {
    requireTenantPrincipal(ctx);
    requireAdmin(ctx);
    const sector = getSector(clean(input.sectorCode));
    const userId = clean(input.userId);
    const siteId = clean(input.siteId) || null;
    const reason = clean(input.reason);
    if (!userId || reason.length < 3 || reason.length > 500) throw fail('SECTOR_GRANT_INPUT_INVALID',422);
    const member = this.db.prepare('SELECT user_id FROM memberships WHERE organization_id=? AND user_id=?').get(ctx.organizationId,userId);
    if (!member) throw fail('SECTOR_GRANT_MEMBER_NOT_FOUND',404);
    const assignment = this.db.prepare(`SELECT id FROM organization_sector_assignments
      WHERE organization_id=? AND sector_code=? AND status='active'`).get(ctx.organizationId,sector.sectorCode);
    if (!assignment) throw fail('SECTOR_NOT_ENABLED_FOR_TENANT');
    if (siteId) {
      const siteAssignment = this.db.prepare(`SELECT id FROM organization_sector_site_assignments
        WHERE organization_id=? AND sector_code=? AND site_id=? AND status='active'`).get(ctx.organizationId,sector.sectorCode,siteId);
      if (!siteAssignment) throw fail('SECTOR_SITE_NOT_ASSIGNED',404);
    }
    const timestamp = now();
    const grantId = id('msg');
    try {
      this.db.prepare(`INSERT INTO membership_sector_site_grants
        (id,organization_id,user_id,sector_code,site_id,status,granted_by,reason,granted_at)
        VALUES (?,?,?,?,?,'active',?,?,?)`).run(grantId,ctx.organizationId,userId,sector.sectorCode,siteId,ctx.userId,reason,timestamp);
    } catch (error) {
      if (/UNIQUE constraint failed|duplicate key/i.test(String(error.message || error))) throw fail('SECTOR_GRANT_ALREADY_ACTIVE',409);
      throw error;
    }
    audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'membership_sector_site_grant',resourceType:'membership',resourceId:userId,metadata:{grantId,sectorCode:sector.sectorCode,siteId,reason}});
    return this.db.prepare('SELECT * FROM membership_sector_site_grants WHERE id=?').get(grantId);
  };

  p.revokeMembershipSectorSiteGrant = function(ctx, input = {}) {
    requireTenantPrincipal(ctx);
    requireAdmin(ctx);
    const grantId = clean(input.grantId);
    const reason = clean(input.reason);
    if (!grantId || reason.length < 3 || reason.length > 500) throw fail('SECTOR_GRANT_REVOCATION_INPUT_INVALID',422);
    const current = this.db.prepare(`SELECT id,user_id,sector_code,site_id,status FROM membership_sector_site_grants
      WHERE organization_id=? AND id=?`).get(ctx.organizationId,grantId);
    if (!current) throw fail('SECTOR_GRANT_NOT_FOUND',404);
    if (current.status === 'revoked') return current;
    const timestamp = now();
    this.db.prepare(`UPDATE membership_sector_site_grants
      SET status='revoked',revoked_by=?,revoked_at=?,reason=reason || ' | revoked: ' || ?
      WHERE organization_id=? AND id=? AND status='active'`).run(ctx.userId,timestamp,reason,ctx.organizationId,grantId);
    audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'membership_sector_site_grant_revoked',resourceType:'membership',resourceId:current.user_id,metadata:{grantId,sectorCode:current.sector_code,siteId:current.site_id,reason}});
    return this.db.prepare('SELECT * FROM membership_sector_site_grants WHERE organization_id=? AND id=?').get(ctx.organizationId,grantId);
  };

  p.assertSectorSession = function(ctx) {
    try {
      requireTenantPrincipal(ctx);
      return true;
    } catch(error) {
      if(ctx && ctx.organizationId) {
        const evidence={action:'sector_site_access',resourceType:'principal',resourceId:ctx.apiKeyId||'non_session_principal',decision:'deny',reasonCode:'SECTOR_AUTHZ_SESSION_PRINCIPAL_REQUIRED'};
        try { recordAuthorizationDecision(this.db,ctx,evidence); } catch(evidenceError) { error.authorizationEvidenceError=String(evidenceError?.message||evidenceError).slice(0,120); }
        error.authorizationDecision=evidence;
        error.authorizationContext=ctx;
      }
      throw error;
    }
  };

  p.listOrganizationSectorAssignments = function(ctx) {
    requireTenantPrincipal(ctx); requireAdmin(ctx);
    return this.db.prepare('SELECT * FROM organization_sector_assignments WHERE organization_id=? ORDER BY sector_code').all(ctx.organizationId);
  };

  p.listOrganizationSectorSiteAssignments = function(ctx, sectorCode = null) {
    requireTenantPrincipal(ctx); requireAdmin(ctx);
    const code=sectorCode?getSector(clean(sectorCode)).sectorCode:null;
    if(code) return this.db.prepare('SELECT a.*,s.name site_name FROM organization_sector_site_assignments a JOIN sites s ON s.id=a.site_id AND s.organization_id=a.organization_id WHERE a.organization_id=? AND a.sector_code=? ORDER BY s.name').all(ctx.organizationId,code);
    return this.db.prepare('SELECT a.*,s.name site_name FROM organization_sector_site_assignments a JOIN sites s ON s.id=a.site_id AND s.organization_id=a.organization_id WHERE a.organization_id=? ORDER BY a.sector_code,s.name').all(ctx.organizationId);
  };

  p.listMembershipSectorSiteGrants = function(ctx, userId = null) {
    requireTenantPrincipal(ctx); requireAdmin(ctx);
    if(userId) return this.db.prepare('SELECT g.*,u.email FROM membership_sector_site_grants g JOIN users u ON u.id=g.user_id WHERE g.organization_id=? AND g.user_id=? ORDER BY g.granted_at DESC').all(ctx.organizationId,clean(userId));
    return this.db.prepare('SELECT g.*,u.email FROM membership_sector_site_grants g JOIN users u ON u.id=g.user_id WHERE g.organization_id=? ORDER BY g.granted_at DESC LIMIT 500').all(ctx.organizationId);
  };

  p.listUnassignedSectorResources = function(ctx, type, limit = 100, offset = 0) {
    requireTenantPrincipal(ctx); requireAdmin(ctx);
    const n=Math.max(1,Math.min(250,Number(limit)||100)),skip=Math.max(0,Math.min(1000000,Number(offset)||0));
    const queries={
      warehouses:"SELECT id,warehouse_code code,name,sector_code,site_id,status,created_at FROM sc_warehouses WHERE organization_id=? AND site_id IS NULL ORDER BY created_at,id LIMIT ? OFFSET ?",
      items:"SELECT id,sku code,name,sector_code,sector_binding_status binding_status,active,published,created_at FROM sc_items WHERE organization_id=? AND sector_binding_status='unassigned' ORDER BY created_at,id LIMIT ? OFFSET ?",
      suppliers:"SELECT id,supplier_code code,name,sector_code,status,created_at FROM sc_suppliers WHERE organization_id=? AND sector_code IS NULL ORDER BY created_at,id LIMIT ? OFFSET ?",
      purchase_orders:"SELECT p.id,p.po_number code,s.name supplier_name,p.sector_code,p.status,p.created_at FROM sc_purchase_orders p JOIN sc_suppliers s ON s.id=p.supplier_id AND s.organization_id=p.organization_id WHERE p.organization_id=? AND p.sector_code IS NULL ORDER BY p.created_at,p.id LIMIT ? OFFSET ?"
    };
    const query=queries[String(type||'')];
    if(!query) throw fail('UNASSIGNED_RESOURCE_TYPE_INVALID',422);
    return this.db.prepare(query).all(ctx.organizationId,n,skip);
  };

  p.listSectorAuthorizationDecisions = function(ctx, limit = 100) {
    requireTenantPrincipal(ctx); requireAdmin(ctx);
    return listAuthorizationDecisions(this.db,ctx,limit);
  };

  p.authorizeSectorSite = function(ctx, input = {}) {
    requireTenantPrincipal(ctx);
    const sectorCode = clean(input.sectorCode);
    const siteId = clean(input.siteId) || null;
    let decision = 'deny', reasonCode = 'SECTOR_GRANT_MISSING';
    try {
      const sector = getSector(sectorCode);
      const enabled = this.db.prepare(`SELECT id FROM organization_sector_assignments
        WHERE organization_id=? AND sector_code=? AND status='active'`).get(ctx.organizationId,sector.sectorCode);
      if (!enabled) reasonCode = 'SECTOR_NOT_ENABLED_FOR_TENANT';
      else {
        const grant = this.db.prepare(`SELECT id FROM membership_sector_site_grants
          WHERE organization_id=? AND user_id=? AND sector_code=? AND status='active'
            AND ((site_id IS NULL AND CAST(? AS TEXT) IS NULL) OR site_id=?)
          ORDER BY granted_at DESC LIMIT 1`).get(ctx.organizationId,ctx.userId,sector.sectorCode,siteId,siteId);
        if (!grant) reasonCode = 'SECTOR_GRANT_MISSING';
        else if (siteId) {
          const site = this.db.prepare(`SELECT id FROM organization_sector_site_assignments
            WHERE organization_id=? AND sector_code=? AND site_id=? AND status='active'`).get(ctx.organizationId,sector.sectorCode,siteId);
          if (!site) reasonCode = 'SECTOR_SITE_NOT_ASSIGNED';
          else { decision='allow'; reasonCode='SECTOR_SITE_GRANT_GRANTED'; }
        } else { decision='allow'; reasonCode='SECTOR_GRANT_GRANTED'; }
      }
    } catch (error) {
      reasonCode = error.code || 'SECTOR_CONTEXT_INVALID';
    }
    const evidence={action:'sector_site_access',resourceType:siteId?'site':'sector',resourceId:siteId || sectorCode,decision,reasonCode};
    recordAuthorizationDecision(this.db,ctx,evidence);
    if (decision !== 'allow') {
      const error=fail(reasonCode);
      error.authorizationDecision=evidence;
      error.authorizationContext=ctx;
      throw error;
    }
    return { organizationId:ctx.organizationId,userId:ctx.userId,sectorCode,siteId,grantVerified:true };
  };

  // Make authorization changes and their audit-chain entries indivisible.
  // These methods also nest safely inside Store.idempotentWrite transactions.
  for (const method of [
    'assignOrganizationSector',
    'disableOrganizationSector',
    'assignOrganizationSectorSite',
    'disableOrganizationSectorSite',
    'grantMembershipSectorSite',
    'revokeMembershipSectorSiteGrant',
    'mapLegacyItemSector',
    'mapLegacySupplierSector',
    'mapLegacyPurchaseOrderSector',
    'mapWarehouseSectorSite'
  ]) {
    const original=p[method];
    p[method]=function(...args) {
      return withAtomicStore(this,()=>original.apply(this,args));
    };
  }
}
module.exports = { attach };
