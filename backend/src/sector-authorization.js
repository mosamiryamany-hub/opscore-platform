'use strict';

const { id, now } = require('./security');
const { requireRole } = require('./rbac');
const { audit } = require('./audit');
const { recordAuthorizationDecision } = require('./authorization-evidence');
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

  p.mapWarehouseSectorSite = function(ctx, input = {}) {
    requireTenantPrincipal(ctx);
    requireAdmin(ctx);
    const warehouseId = clean(input.warehouseId);
    const sector = getSector(clean(input.sectorCode));
    const siteId = clean(input.siteId);
    const reason = clean(input.reason);
    if (!warehouseId || !siteId || reason.length < 3) throw fail('WAREHOUSE_MAPPING_INPUT_INVALID',400);
    const site = this.db.prepare('SELECT id FROM sites WHERE organization_id=? AND id=?').get(ctx.organizationId,siteId);
    if (!site) throw fail('SECTOR_SITE_NOT_FOUND',404);
    const sectorAssignment = this.db.prepare("SELECT id FROM organization_sector_assignments WHERE organization_id=? AND sector_code=? AND status='active'").get(ctx.organizationId,sector.sectorCode);
    if (!sectorAssignment) throw fail('SECTOR_NOT_ENABLED_FOR_TENANT');
    const siteAssignment = this.db.prepare("SELECT id FROM organization_sector_site_assignments WHERE organization_id=? AND sector_code=? AND site_id=? AND status='active'").get(ctx.organizationId,sector.sectorCode,siteId);
    if (!siteAssignment) throw fail('SECTOR_SITE_NOT_ASSIGNED',404);
    const warehouse = this.db.prepare('SELECT id,sector_code,site_id FROM sc_warehouses WHERE organization_id=? AND id=?').get(ctx.organizationId,warehouseId);
    if (!warehouse) throw fail('WAREHOUSE_NOT_FOUND',404);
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
    if (!userId || reason.length < 3) throw fail('SECTOR_GRANT_INPUT_INVALID',400);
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
    if (!grantId || reason.length < 3) throw fail('SECTOR_GRANT_REVOCATION_INPUT_INVALID',400);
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
            AND ((site_id IS NULL AND ? IS NULL) OR site_id=?)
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
    recordAuthorizationDecision(this.db,ctx,{action:'sector_site_access',resourceType:siteId?'site':'sector',resourceId:siteId || sectorCode,decision,reasonCode});
    if (decision !== 'allow') throw fail(reasonCode);
    return { organizationId:ctx.organizationId,userId:ctx.userId,sectorCode,siteId,grantVerified:true };
  };
}
module.exports = { attach };
