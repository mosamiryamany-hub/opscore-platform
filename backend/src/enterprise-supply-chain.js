'use strict';

const crypto = require('node:crypto');
const { requireRole } = require('./rbac');

function makeId(prefix) { return prefix + '_' + crypto.randomBytes(12).toString('hex'); }
function stamp() { return new Date().toISOString(); }
function text(v, max=200) { const s=String(v ?? '').trim(); if(!s || s.length>max) throw new Error('INVALID_INPUT'); return s; }
function positive(v, field='INVALID_QUANTITY') { const n=Number(v); if(!Number.isFinite(n)||n<=0) throw new Error(field); return n; }
function nonnegative(v, field='INVALID_AMOUNT') { const n=Number(v); if(!Number.isFinite(n)||n<0) throw new Error(field); return n; }
function json(v, fallback={}) { return JSON.stringify(v && typeof v==='object' && !Array.isArray(v) ? v : fallback); }

class EnterpriseSupplyChain {
  constructor(store) { if(!store?.db) throw new Error('DATABASE_REQUIRED'); this.store=store; this.db=store.db; }

  _atomic(fn) {
    const depth=Number(this.store._txDepth||0), outer=depth===0;
    if(outer) this.db.exec('BEGIN IMMEDIATE');
    this.store._txDepth=depth+1;
    try {
      const value=fn();
      this.store._txDepth=Math.max(0,Number(this.store._txDepth||1)-1);
      if(outer) this.db.exec('COMMIT');
      return value;
    } catch(error) {
      this.store._txDepth=Math.max(0,Number(this.store._txDepth||1)-1);
      if(outer) {
        try { this.db.exec('ROLLBACK'); } catch(rollbackError) { error.rollbackCode=rollbackError.code||rollbackError.message; }
        if(error && error.authorizationDecision) {
          try { require('./authorization-evidence').recordAuthorizationDecision(this.db,error.authorizationContext,error.authorizationDecision); }
          catch(evidenceError) { error.authorizationEvidenceError=String(evidenceError?.message||evidenceError).slice(0,120); }
        }
      }
      throw error;
    }
  }

  _appendLedger(ctx,entry) {
    const key=text(entry.idempotencyKey,200);
    const existing=this.db.prepare('SELECT * FROM sc_inventory_ledger WHERE organization_id=? AND idempotency_key=? AND entry_type=?').get(ctx.organizationId,key,entry.entryType);
    if(existing) return existing;
    this.db.prepare('INSERT INTO sc_inventory_ledger (id,organization_id,item_id,warehouse_id,bin_id,lot_id,entry_type,quantity_delta,balance_after,reference_type,reference_id,idempotency_key,actor_user_id,payload_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(makeId('ledger'),ctx.organizationId,entry.itemId||null,entry.warehouseId||null,entry.binId||null,entry.lotId||null,entry.entryType,entry.quantityDelta,entry.balanceAfter,entry.referenceType||null,entry.referenceId||null,key,ctx.userId||null,json(entry.payload),entry.createdAt||stamp());
    return this.db.prepare('SELECT * FROM sc_inventory_ledger WHERE organization_id=? AND idempotency_key=? AND entry_type=?').get(ctx.organizationId,key,entry.entryType);
  }

  _resolveLot(ctx,item,d={}) {
    if(d.lotId) {
      const lot=this.db.prepare('SELECT * FROM sc_item_lots WHERE id=? AND organization_id=? AND item_id=?').get(d.lotId,ctx.organizationId,item.id);
      if(!lot) throw this._tenantScopedNotFound(ctx,'lot',d.lotId,'LOT_NOT_FOUND');
      return lot;
    }
    if(!d.lotCode&&!d.serialNumber) return null;
    if(d.lotCode&&!item.track_lot) throw new Error('ITEM_LOT_TRACKING_DISABLED');
    if(d.serialNumber&&!item.track_serial) throw new Error('ITEM_SERIAL_TRACKING_DISABLED');
    if(d.serialNumber&&Number(d.quantity||1)!==1) throw new Error('SERIAL_QUANTITY_MUST_BE_ONE');
    const lot=this.db.prepare('SELECT * FROM sc_item_lots WHERE organization_id=? AND item_id=? AND COALESCE(lot_code,\'\')=? AND COALESCE(serial_number,\'\')=?').get(ctx.organizationId,item.id,String(d.lotCode||''),String(d.serialNumber||''));
    if(lot) return lot;
    if(d.requireExisting) throw new Error('LOT_NOT_FOUND');
    const id=makeId('lot'),t=stamp();
    this.db.prepare('INSERT INTO sc_item_lots (id,organization_id,item_id,lot_code,serial_number,expiry_date,warranty_until,supplier_id,unit_cost,currency,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id,ctx.organizationId,item.id,d.lotCode||null,d.serialNumber||null,d.expiryDate||null,d.warrantyUntil||null,d.supplierId||null,d.unitCost==null?null:nonnegative(d.unitCost),d.currency||item.currency,json(d.metadata),t);
    return this.db.prepare('SELECT * FROM sc_item_lots WHERE id=? AND organization_id=?').get(id,ctx.organizationId);
  }

  _lotPhysicalOnHand(ctx,itemId,lotId) {
    const row=this.db.prepare("SELECT COALESCE(SUM(quantity_delta),0) quantity FROM sc_inventory_ledger WHERE organization_id=? AND item_id=? AND lot_id=? AND entry_type IN ('receipt','adjustment','transfer_in','transfer_out','consumption')").get(ctx.organizationId,itemId,lotId);
    return Number(row?.quantity||0);
  }

  _lotAvailable(ctx,itemId,lotId,warehouseId,binId) {
    const physical=this.db.prepare("SELECT COALESCE(SUM(quantity_delta),0) quantity FROM sc_inventory_ledger WHERE organization_id=? AND item_id=? AND lot_id=? AND warehouse_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?) AND entry_type IN ('receipt','adjustment','transfer_in','transfer_out','consumption')").get(ctx.organizationId,itemId,lotId,warehouseId,binId||null,binId||null);
    const reserved=this.db.prepare("SELECT COALESCE(SUM(quantity),0) quantity FROM sc_stock_reservations WHERE organization_id=? AND item_id=? AND lot_id=? AND warehouse_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?) AND status='active'").get(ctx.organizationId,itemId,lotId,warehouseId,binId||null,binId||null);
    return Number(physical?.quantity||0)-Number(reserved?.quantity||0);
  }

  _reserveBalance(ctx,orderId,lineId,itemId,balance,quantity,lotId=null) {
    const qty=positive(quantity),key='order:'+orderId+':line:'+lineId+':balance:'+balance.id+':lot:'+(lotId||'aggregate');
    const prior=this.db.prepare('SELECT * FROM sc_stock_reservations WHERE organization_id=? AND idempotency_key=?').get(ctx.organizationId,key);
    if(prior) return prior;
    const changed=this.db.prepare('UPDATE sc_stock_balances SET reserved=reserved+?,updated_at=? WHERE id=? AND organization_id=? AND on_hand-reserved>=?').run(qty,stamp(),balance.id,ctx.organizationId,qty);
    if(changed.changes!==1) throw new Error('INSUFFICIENT_STOCK_FOR_ORDER');
    const after=this.db.prepare('SELECT * FROM sc_stock_balances WHERE id=? AND organization_id=?').get(balance.id,ctx.organizationId);
    const id=makeId('res'),t=stamp();
    this.db.prepare("INSERT INTO sc_stock_reservations (id,organization_id,item_id,warehouse_id,bin_id,lot_id,quantity,status,reference_type,reference_id,idempotency_key,actor_user_id,created_at,released_at) VALUES (?,?,?,?,?,?,?,'active','customer_order',?,?,?, ?,NULL)")
      .run(id,ctx.organizationId,itemId,balance.warehouse_id,balance.bin_id||null,lotId,qty,orderId,key,ctx.userId,t);
    this._appendLedger(ctx,{itemId,warehouseId:balance.warehouse_id,binId:balance.bin_id||null,lotId,entryType:'reservation',quantityDelta:-qty,balanceAfter:Number(after.on_hand),referenceType:'customer_order',referenceId:orderId,idempotencyKey:key,payload:{reservationId:id,lineId}});
    return this.db.prepare('SELECT * FROM sc_stock_reservations WHERE id=? AND organization_id=?').get(id,ctx.organizationId);
  }

  reserveOrder(ctx,orderId) {
    return this._atomic(()=>{
      const allowedWarehouses=this._authorizedWarehouses(ctx);
      const allowedWarehouseIds=new Set(allowedWarehouses.map(row=>row.id));
      const order=this.db.prepare('SELECT * FROM sc_customer_orders WHERE id=? AND organization_id=?').get(orderId,ctx.organizationId);
      if(!order) throw new Error('ORDER_NOT_FOUND');
      const lines=this.db.prepare('SELECT item_id, SUM(quantity) quantity FROM sc_customer_order_lines WHERE order_id=? AND organization_id=? GROUP BY item_id ORDER BY item_id').all(orderId,ctx.organizationId);
      const reservations=[];
      for(const line of lines) {
        const item=this._item(ctx,line.item_id);
        if(['service','digital'].includes(item.item_type)) continue;
        if(!allowedWarehouseIds.size) throw new Error('WAREHOUSE_ACCESS_REQUIRED');
        const active=this.db.prepare("SELECT COALESCE(SUM(quantity),0) quantity FROM sc_stock_reservations WHERE organization_id=? AND reference_type='customer_order' AND reference_id=? AND item_id=? AND status='active'").get(ctx.organizationId,orderId,line.item_id);
        let remaining=Math.max(0,Number(line.quantity)-Number(active.quantity||0));
        if(remaining<=0) continue;
        let slots;
        if(item.track_lot||item.track_serial) {
          const identities=this.db.prepare('SELECT DISTINCT lot_id,warehouse_id,bin_id FROM sc_inventory_ledger WHERE organization_id=? AND item_id=? AND lot_id IS NOT NULL ORDER BY warehouse_id,bin_id,lot_id').all(ctx.organizationId,line.item_id).filter(identity=>allowedWarehouseIds.has(identity.warehouse_id));
          slots=identities.map(identity=>{
            const balance=this.db.prepare('SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?)').get(ctx.organizationId,line.item_id,identity.warehouse_id,identity.bin_id||null,identity.bin_id||null);
            if(!balance) return null;
            const warehouse=this._warehouse(ctx,identity.warehouse_id);
            if(warehouse.sector_code!==item.sector_code) return null;
            return {...balance,lotId:identity.lot_id,lotAvailable:this._lotAvailable(ctx,line.item_id,identity.lot_id,identity.warehouse_id,identity.bin_id)};
          }).filter(slot=>slot&&slot.lotAvailable>0);
        } else {
          slots=this.db.prepare('SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND on_hand>reserved ORDER BY warehouse_id,bin_id,id').all(ctx.organizationId,line.item_id)
            .filter(slot=>allowedWarehouseIds.has(slot.warehouse_id))
            .filter(slot=>{ const warehouse=this._warehouse(ctx,slot.warehouse_id); return warehouse.sector_code===item.sector_code; })
            .map(slot=>({...slot,lotId:null,lotAvailable:Number(slot.on_hand)-Number(slot.reserved)}));
        }
        for(const slot of slots) {
          if(remaining<=0) break;
          const aggregateAvailable=Number(slot.on_hand)-Number(slot.reserved);
          const available=Math.min(aggregateAvailable,Number(slot.lotAvailable));
          const take=Math.min(available,remaining);
          if(take>0) { reservations.push(this._reserveBalance(ctx,orderId,'item:'+line.item_id,line.item_id,slot,take,slot.lotId)); remaining-=take; }
        }
        if(remaining>0) throw new Error('INSUFFICIENT_STOCK_FOR_ORDER');
      }
      return this.db.prepare("SELECT * FROM sc_stock_reservations WHERE organization_id=? AND reference_type='customer_order' AND reference_id=? ORDER BY created_at,id").all(ctx.organizationId,orderId);
    });
  }

  releaseOrderReservations(ctx,orderId) {
    return this._atomic(()=>{
      const rows=this.db.prepare("SELECT * FROM sc_stock_reservations WHERE organization_id=? AND reference_type='customer_order' AND reference_id=? AND status='active' ORDER BY id").all(ctx.organizationId,orderId);
      for(const row of rows) {
        const warehouse=this._warehouse(ctx,row.warehouse_id),item=this._item(ctx,row.item_id);
        if(warehouse.sector_code!==item.sector_code) throw new Error('WAREHOUSE_ITEM_SECTOR_MISMATCH');
        const stateChange=this.db.prepare("UPDATE sc_stock_reservations SET status='released',released_at=? WHERE id=? AND organization_id=? AND status='active'").run(stamp(),row.id,ctx.organizationId);
        if(stateChange.changes!==1) throw new Error('RESERVATION_STATE_CHANGED');
        const changed=this.db.prepare("UPDATE sc_stock_balances SET reserved=reserved-?,updated_at=? WHERE organization_id=? AND item_id=? AND warehouse_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?) AND reserved>=?").run(row.quantity,stamp(),ctx.organizationId,row.item_id,row.warehouse_id,row.bin_id||null,row.bin_id||null,row.quantity);
        if(changed.changes!==1) throw new Error('RESERVATION_BALANCE_INVARIANT_FAILED');
        const balance=this.db.prepare('SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?)').get(ctx.organizationId,row.item_id,row.warehouse_id,row.bin_id||null,row.bin_id||null);
        this._appendLedger(ctx,{itemId:row.item_id,warehouseId:row.warehouse_id,binId:row.bin_id,lotId:row.lot_id,entryType:'release',quantityDelta:Number(row.quantity),balanceAfter:Number(balance.on_hand),referenceType:'customer_order',referenceId:orderId,idempotencyKey:'release:'+row.id,payload:{reservationId:row.id}});
      }
      return rows.length;
    });
  }

  consumeOrderReservations(ctx,orderId) {
    return this._atomic(()=>{
      const rows=this.db.prepare("SELECT * FROM sc_stock_reservations WHERE organization_id=? AND reference_type='customer_order' AND reference_id=? AND status='active' ORDER BY id").all(ctx.organizationId,orderId);
      for(const row of rows) {
        const warehouse=this._warehouse(ctx,row.warehouse_id),item=this._item(ctx,row.item_id);
        if(warehouse.sector_code!==item.sector_code) throw new Error('WAREHOUSE_ITEM_SECTOR_MISMATCH');
        const lot=this.db.prepare('SELECT lot_code,serial_number FROM sc_item_lots WHERE id=? AND organization_id=?').get(row.lot_id,ctx.organizationId);
        const stateChange=this.db.prepare("UPDATE sc_stock_reservations SET status='consumed',released_at=? WHERE id=? AND organization_id=? AND status='active'").run(stamp(),row.id,ctx.organizationId);
        if(stateChange.changes!==1) throw new Error('RESERVATION_STATE_CHANGED');
        const changed=this.db.prepare('UPDATE sc_stock_balances SET on_hand=on_hand-?,reserved=reserved-?,updated_at=? WHERE organization_id=? AND item_id=? AND warehouse_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?) AND on_hand>=? AND reserved>=?').run(row.quantity,row.quantity,stamp(),ctx.organizationId,row.item_id,row.warehouse_id,row.bin_id||null,row.bin_id||null,row.quantity,row.quantity);
        if(changed.changes!==1) throw new Error('RESERVATION_CONSUMPTION_INVARIANT_FAILED');
        const balance=this.db.prepare('SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?)').get(ctx.organizationId,row.item_id,row.warehouse_id,row.bin_id||null,row.bin_id||null);
        this._appendLedger(ctx,{itemId:row.item_id,warehouseId:row.warehouse_id,binId:row.bin_id,lotId:row.lot_id,entryType:'consumption',quantityDelta:-Number(row.quantity),balanceAfter:Number(balance.on_hand),referenceType:'customer_order',referenceId:orderId,idempotencyKey:'consume:'+row.id,payload:{reservationId:row.id}});
        this.db.prepare('INSERT INTO sc_stock_movements (id,organization_id,item_id,warehouse_id,bin_id,movement_type,quantity_delta,balance_after,lot_code,serial_number,reference_type,reference_id,unit_cost,currency,reason,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
          .run(makeId('mov'),ctx.organizationId,row.item_id,row.warehouse_id,row.bin_id||null,'issue',-Number(row.quantity),balance.on_hand,lot?.lot_code||null,lot?.serial_number||null,'customer_order',orderId,null,null,'Customer order fulfillment',ctx.userId,stamp());
      }
      return rows.length;
    });
  }

  _denyUnassignedWarehouse(ctx, warehouse) {
    const evidence={action:'warehouse_site_access',resourceType:'warehouse',resourceId:warehouse.id,decision:'deny',reasonCode:'WAREHOUSE_SITE_ASSIGNMENT_REQUIRED'};
    this.store.recordAuthorizationDecision(ctx,evidence);
    const error=new Error('WAREHOUSE_SITE_ASSIGNMENT_REQUIRED');
    error.authorizationDecision=evidence; error.authorizationContext=ctx;
    throw error;
  }
  _tenantScopedNotFound(ctx, resourceType, resourceId, code) {
    const decision={
      action:'supply_resource_lookup',
      resourceType,
      resourceId:String(resourceId||'').slice(0,200),
      decision:'deny',
      reasonCode:'RESOURCE_NOT_FOUND_OR_TENANT_MISMATCH'
    };
    const error=new Error(code);
    error.authorizationDecision=decision;
    error.authorizationContext=ctx;
    // For read paths there is no enclosing write transaction. For write paths,
    // _atomic/idempotentWrite re-append the evidence after rollback.
    if(Number(this.store._txDepth||0)===0) {
      if(typeof this.store.recordAuthorizationDecision==='function') {
        this.store.recordAuthorizationDecision(ctx,decision);
      } else {
        require('./authorization-evidence').recordAuthorizationDecision(this.db,ctx,decision);
      }
    }
    return error;
  }

  _warehouse(ctx,id) {
    const r=this.db.prepare("SELECT * FROM sc_warehouses WHERE id=? AND organization_id=? AND status='active'").get(id,ctx.organizationId);
    if(!r) throw this._tenantScopedNotFound(ctx,'warehouse',id,'WAREHOUSE_NOT_FOUND');
    if(!r.site_id) this._denyUnassignedWarehouse(ctx,r);
    this.store.authorizeSectorSite(ctx,{sectorCode:r.sector_code,siteId:r.site_id});
    return r;
  }
  _sector(ctx,sectorCode) {
    const code=String(sectorCode||'').trim().toLowerCase();
    if(!code) throw new Error('SECTOR_CONTEXT_REQUIRED');
    this.store.authorizeSectorSite(ctx,{sectorCode:code,siteId:null});
    return code;
  }
  _assertPurchaseOrderSector(ctx,po) {
    const mismatch=this.db.prepare("SELECT 1 FROM sc_purchase_order_lines l LEFT JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id WHERE l.organization_id=? AND l.purchase_order_id=? AND (i.id IS NULL OR i.sector_binding_status<>'assigned' OR i.sector_code<>?) LIMIT 1").get(ctx.organizationId,po.id,po.sector_code);
    if(mismatch) throw new Error('PURCHASE_ORDER_ITEM_SECTOR_MISMATCH');
  }
  _authorizedSectorCodes(ctx) {
    const rows=this.db.prepare("SELECT DISTINCT sector_code FROM membership_sector_site_grants WHERE organization_id=? AND user_id=? AND status='active' AND site_id IS NULL ORDER BY sector_code").all(ctx.organizationId,ctx.userId);
    const allowed=[];
    for(const row of rows){
      try { allowed.push(this._sector(ctx,row.sector_code)); }
      catch(error) {
        // A revoked or absent sector grant is an expected filtered result;
        // unexpected storage/runtime errors must not be silently swallowed.
        if(error?.code!=='SECTOR_GRANT_MISSING' && error?.message!=='SECTOR_GRANT_MISSING') throw error;
      }
    }
    return allowed;
  }
  _commerceSectorCodes(ctx) {
    if (Array.isArray(ctx.allowedSectorCodes)) {
      return [...new Set(ctx.allowedSectorCodes
        .map(value => String(value || '').trim().toLowerCase())
        .filter(Boolean))];
    }
    return this._authorizedSectorCodes(ctx);
  }

  _customerSectorScope(organizationId, customerId) {
    const rows = this.db.prepare(`SELECT DISTINCT a.sector_code,a.site_id
      FROM sites s
      JOIN customers c ON c.id=s.customer_id AND c.organization_id=s.organization_id AND c.status='active'
      JOIN organization_sector_site_assignments a
        ON a.organization_id=s.organization_id AND a.site_id=s.id AND a.status='active'
      JOIN organization_sector_assignments osa
        ON osa.organization_id=a.organization_id AND osa.sector_code=a.sector_code AND osa.status='active'
      WHERE s.organization_id=? AND s.customer_id=?
        AND NOT EXISTS (
          SELECT 1 FROM deleted_records d
          WHERE d.organization_id=s.organization_id AND d.entity_type='site'
            AND d.entity_id=s.id AND d.restored_at IS NULL
        )
      ORDER BY a.sector_code,a.site_id`).all(organizationId,customerId);
    const warehouses = this.db.prepare(`SELECT DISTINCT w.id
      FROM sc_warehouses w
      JOIN sites s ON s.id=w.site_id AND s.organization_id=w.organization_id AND s.customer_id=?
      JOIN organization_sector_site_assignments a
        ON a.organization_id=w.organization_id AND a.sector_code=w.sector_code
       AND a.site_id=w.site_id AND a.status='active'
      JOIN organization_sector_assignments osa
        ON osa.organization_id=a.organization_id AND osa.sector_code=a.sector_code AND osa.status='active'
      WHERE w.organization_id=? AND w.status='active' AND w.site_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM deleted_records d
          WHERE d.organization_id=s.organization_id AND d.entity_type='site'
            AND d.entity_id=s.id AND d.restored_at IS NULL
        )
      ORDER BY w.id`).all(customerId,organizationId).map(row => row.id);
    return {
      sectorCodes: [...new Set(rows.map(row => row.sector_code))],
      siteIds: [...new Set(rows.map(row => row.site_id))],
      warehouseIds: warehouses
    };
  }

  assertPortalSession(raw) {
    this._portalScope(raw);
    return true;
  }

  _portalScope(raw) {
    const portal = this.store.portalContext(raw);
    if (!portal) {
      const error = new Error('PORTAL_TOKEN_INVALID');
      error.code = 'PORTAL_TOKEN_INVALID';
      error.status = 401;
      throw error;
    }
    return { ...portal, ...this._customerSectorScope(portal.organizationId,portal.customerId) };
  }

  _forbidden() {
    const error = new Error('FORBIDDEN');
    error.code = 'FORBIDDEN';
    error.status = 403;
    return error;
  }

  _authorizedWarehouses(ctx) {
    // Filter by persisted grants in SQL before authorization evidence is written.
    // Calling the denial-recording guard for every warehouse in the tenant would
    // generate false denial noise on ordinary list operations.
    const rows=this.db.prepare(`SELECT w.* FROM sc_warehouses w
      JOIN organization_sector_assignments osa
        ON osa.organization_id=w.organization_id AND osa.sector_code=w.sector_code AND osa.status='active'
      JOIN organization_sector_site_assignments ossa
        ON ossa.organization_id=w.organization_id AND ossa.sector_code=w.sector_code
       AND ossa.site_id=w.site_id AND ossa.status='active'
      WHERE w.organization_id=? AND w.status='active' AND w.site_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM membership_sector_site_grants g
          WHERE g.organization_id=w.organization_id AND g.user_id=?
            AND g.sector_code=w.sector_code AND g.site_id=w.site_id AND g.status='active'
        )
      ORDER BY w.name`).all(ctx.organizationId,ctx.userId);
    return rows.filter(row=>{
      this.store.authorizeSectorSite(ctx,{sectorCode:row.sector_code,siteId:row.site_id});
      return true;
    });
  }
  _item(ctx,id) { const r=this.db.prepare("SELECT * FROM sc_items WHERE id=? AND organization_id=? AND active=1 AND sector_binding_status='assigned'").get(id,ctx.organizationId); if(!r) throw this._tenantScopedNotFound(ctx,'item',id,'ITEM_NOT_FOUND'); return r; }
  _bin(ctx,id,warehouseId) { if(!id) return null; const r=this.db.prepare("SELECT * FROM sc_bins WHERE id=? AND organization_id=? AND warehouse_id=? AND status='active'").get(id,ctx.organizationId,warehouseId); if(!r) throw this._tenantScopedNotFound(ctx,'bin',id,'BIN_NOT_FOUND'); return r; }

  createWarehouse(ctx,d) {
    const sectorCode=String(d.sectorCode||'').trim().toLowerCase(),siteId=String(d.siteId||'').trim();
    if(!siteId) throw new Error('WAREHOUSE_SITE_REQUIRED');
    this.store.authorizeSectorSite(ctx,{sectorCode,siteId});
    const t=stamp(), id=makeId('wh');
    this.db.prepare("INSERT INTO sc_warehouses (id,organization_id,warehouse_code,name,sector_code,country_code,timezone,address_json,status,created_by,created_at,updated_at,site_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .run(id,ctx.organizationId,text(d.code,40).toUpperCase(),text(d.name),sectorCode,String(d.countryCode||'EG').toUpperCase(),String(d.timezone||'UTC'),json(d.address), 'active',ctx.userId,t,t,siteId);
    return this.db.prepare('SELECT * FROM sc_warehouses WHERE id=? AND organization_id=?').get(id,ctx.organizationId);
  }
  listWarehouses(ctx) {
    const rows=this._authorizedWarehouses(ctx);
    return rows.map(w=>({...w,
      bin_count:this.db.prepare('SELECT COUNT(*) n FROM sc_bins WHERE warehouse_id=? AND organization_id=?').get(w.id,ctx.organizationId).n,
      stock_units:this.db.prepare("SELECT COALESCE(SUM(b.on_hand),0) n FROM sc_stock_balances b JOIN sc_items i ON i.id=b.item_id AND i.organization_id=b.organization_id WHERE b.warehouse_id=? AND b.organization_id=? AND i.sector_code=? AND i.sector_binding_status='assigned'").get(w.id,ctx.organizationId,w.sector_code).n
    }));
  }
  createBin(ctx,d) {
    this._warehouse(ctx,d.warehouseId); const t=stamp(),id=makeId('bin');
    this.db.prepare("INSERT INTO sc_bins (id,organization_id,warehouse_id,bin_code,zone,capacity_units,status,created_at) VALUES (?,?,?,?,?,?,'active',?)")
      .run(id,ctx.organizationId,d.warehouseId,text(d.code,60).toUpperCase(),d.zone?text(d.zone,80):null,d.capacityUnits==null?null:Math.floor(nonnegative(d.capacityUnits)),t);
    return this.db.prepare('SELECT * FROM sc_bins WHERE id=? AND organization_id=?').get(id,ctx.organizationId);
  }
  listBins(ctx,warehouseId=null) {
    const ids=warehouseId?[this._warehouse(ctx,warehouseId).id]:this._authorizedWarehouses(ctx).map(w=>w.id);
    if(!ids.length) return [];
    const marks=ids.map(()=>'?').join(',');
    return this.db.prepare('SELECT b.*,w.warehouse_code,w.name warehouse_name FROM sc_bins b JOIN sc_warehouses w ON w.id=b.warehouse_id AND w.organization_id=b.organization_id WHERE b.organization_id=? AND b.warehouse_id IN ('+marks+') ORDER BY w.name,b.bin_code').all(ctx.organizationId,...ids);
  }
  createItem(ctx,d) {
    const sectorCode=this._sector(ctx,d.sectorCode);
    const t=stamp(),id=makeId('item'),types=['equipment','material','spare_part','consumable','service','digital'];
    const type=String(d.itemType||'material'); if(!types.includes(type)) throw new Error('INVALID_ITEM_TYPE');
    this.db.prepare("INSERT INTO sc_items (id,organization_id,sku,name,description,sector_code,sector_binding_status,category_code,item_type,unit_code,currency,list_price,reorder_point,track_lot,track_serial,attributes_json,published,active,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,'assigned',?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .run(id,ctx.organizationId,text(d.sku,80).toUpperCase(),text(d.name),String(d.description||'').slice(0,4000),sectorCode,String(d.categoryCode||'general').toLowerCase(),type,String(d.unitCode||'unit').toLowerCase(),String(d.currency||'USD').toUpperCase(),nonnegative(d.listPrice??0),nonnegative(d.reorderPoint??0),d.trackLot?1:0,d.trackSerial?1:0,json(d.attributes),d.published?1:0,1,ctx.userId,t,t);
    return this.db.prepare('SELECT * FROM sc_items WHERE id=? AND organization_id=?').get(id,ctx.organizationId);
  }
  listItems(ctx,filters={}) {
    const params=[ctx.organizationId], where=['i.organization_id=?','i.active=1',"i.sector_binding_status='assigned'"];
    if(filters.sectorCode){where.push('i.sector_code=?');params.push(this._sector(ctx,filters.sectorCode));}
    else {
      const sectors=this.db.prepare("SELECT DISTINCT sector_code FROM membership_sector_site_grants WHERE organization_id=? AND user_id=? AND status='active' AND site_id IS NULL ORDER BY sector_code").all(ctx.organizationId,ctx.userId).map(r=>r.sector_code);
      if(!sectors.length) return [];
      where.push('i.sector_code IN ('+sectors.map(()=>'?').join(',')+')');
      for(const sector of sectors){ this._sector(ctx,sector); params.push(sector); }
    }
    if(filters.itemType){where.push('i.item_type=?');params.push(filters.itemType);}
    if(filters.publishedOnly) where.push('i.published=1');
    const items=this.db.prepare('SELECT i.* FROM sc_items i WHERE '+where.join(' AND ')+' ORDER BY i.name LIMIT 250').all(...params);
    // Stock quantity is site-sensitive. Never aggregate a warehouse that is
    // outside the caller's persisted site grants, even when the item itself is
    // visible at sector level.
    const warehouseIds=this._authorizedWarehouses(ctx).map(row=>row.id);
    if(!warehouseIds.length||!items.length) return items.map(item=>({...item,available_quantity:0}));
    const warehouseMarks=warehouseIds.map(()=>'?').join(',');
    const itemMarks=items.map(()=>'?').join(',');
    const stockRows=this.db.prepare("SELECT b.item_id,SUM(b.on_hand-b.reserved) quantity FROM sc_stock_balances b JOIN sc_warehouses w ON w.id=b.warehouse_id AND w.organization_id=b.organization_id JOIN sc_items i ON i.id=b.item_id AND i.organization_id=b.organization_id WHERE b.organization_id=? AND b.warehouse_id IN ("+warehouseMarks+") AND b.item_id IN ("+itemMarks+") AND w.sector_code=i.sector_code AND w.site_id IS NOT NULL GROUP BY b.item_id").all(ctx.organizationId,...warehouseIds,...items.map(item=>item.id));
    const quantities=new Map(stockRows.map(row=>[row.item_id,Number(row.quantity||0)]));
    return items.map(item=>({...item,available_quantity:quantities.get(item.id)||0}));
  }
  lookupOperationalCode(ctx, rawCode) {
    const code=String(rawCode||'').trim();
    if(!code||code.length>128||/[\u0000-\u001f\u007f]/.test(code)||/^[a-z][a-z0-9+.-]*:/i.test(code)||code.startsWith('{')||code.startsWith('[')) {
      throw new Error('OPERATIONAL_CODE_INVALID');
    }

    // Only exact, active site grants expose assets and stock at a site.
    // Sector-only grants expose catalogue identity, never stock at ungranted sites.
    // The scanner may run inside a signed PostgreSQL READ ONLY transaction.
    // Reject a context without a concrete user before binding SQL parameters.
    if(!ctx||!ctx.organizationId||!ctx.userId) return {status:'not_found'};
    const exactSiteGrants=this.db.prepare(
      "SELECT DISTINCT g.sector_code,g.site_id FROM membership_sector_site_grants g "+
      "JOIN organization_sector_assignments osa ON osa.organization_id=g.organization_id AND osa.sector_code=g.sector_code AND osa.status='active' "+
      "JOIN organization_sector_site_assignments ossa ON ossa.organization_id=g.organization_id AND ossa.sector_code=g.sector_code AND ossa.site_id=g.site_id AND ossa.status='active' "+
      "WHERE g.organization_id=? AND g.user_id=? AND g.status='active' AND g.site_id IS NOT NULL ORDER BY g.sector_code,g.site_id"
    ).all(ctx.organizationId,ctx.userId);
    const authorizedSiteIds=[...new Set(exactSiteGrants.map(row=>row.site_id))];
    // Read-side catalogue scope is proven entirely from persisted active grants.
    // Do not call authorizeSectorSite here: it writes an allow-decision row, which
    // is forbidden inside this endpoint's signed READ ONLY database transaction.
    const sectorLevelGrants=this.db.prepare(
      "SELECT DISTINCT g.sector_code FROM membership_sector_site_grants g "+
      "JOIN organization_sector_assignments osa ON osa.organization_id=g.organization_id AND osa.sector_code=g.sector_code AND osa.status='active' "+
      "WHERE g.organization_id=? AND g.user_id=? AND g.status='active' AND g.site_id IS NULL ORDER BY g.sector_code"
    ).all(ctx.organizationId,ctx.userId);
    const authorizedSectorCodes=new Set(sectorLevelGrants.map(row=>row.sector_code));
    for(const grant of exactSiteGrants) authorizedSectorCodes.add(grant.sector_code);

    const assets=authorizedSiteIds.length
      ? this.db.prepare(
          "SELECT a.id,a.name,a.asset_type,a.external_ref,a.status,a.site_id,s.name site_name "+
          "FROM assets a JOIN sites s ON s.id=a.site_id AND s.organization_id=a.organization_id "+
          "WHERE a.organization_id=? AND a.site_id IN ("+authorizedSiteIds.map(()=>'?').join(',')+") "+
          "AND (a.id=? OR a.external_ref=?) "+
          "AND NOT EXISTS (SELECT 1 FROM deleted_records d WHERE d.organization_id=a.organization_id AND d.entity_type='asset' AND d.entity_id=a.id AND d.restored_at IS NULL) "+
          "ORDER BY a.id LIMIT 2"
        ).all(ctx.organizationId,...authorizedSiteIds,code,code)
      : [];

    const sectorCodes=[...authorizedSectorCodes];
    const items=sectorCodes.length
      ? this.db.prepare(
          "SELECT i.id,i.sku,i.name,i.unit_code,i.sector_code,i.item_type FROM sc_items i "+
          "JOIN organization_sector_assignments osa ON osa.organization_id=i.organization_id AND osa.sector_code=i.sector_code AND osa.status='active' "+
          "WHERE i.organization_id=? AND (i.id=? OR i.sku=? OR EXISTS (SELECT 1 FROM legacy_part_wms_item_mappings m JOIN parts p ON p.id=m.legacy_part_id AND p.organization_id=m.organization_id WHERE m.organization_id=i.organization_id AND m.wms_item_id=i.id AND m.legacy_part_id=? AND m.status='active' AND p.active=1)) AND i.active=1 AND i.sector_binding_status='assigned' "+
          "AND i.item_type IN ('material','spare_part','consumable') "+
          "AND i.sector_code IN ("+sectorCodes.map(()=>'?').join(',')+") ORDER BY i.id LIMIT 2"
        ).all(ctx.organizationId,code,code,code,...sectorCodes)
      : [];

    if(assets.length+items.length>1) return {status:'ambiguous'};
    if(assets.length===1) return {status:'matched',entityType:'asset',asset:assets[0]};
    if(items.length===1) {
      const item=items[0];
      // Only warehouses within the exact granted sector/site pairs can contribute
      // stock. The grant proof above is reused without audit writes in this read.
      const grantedSiteIds=[...new Set(exactSiteGrants
        .filter(row=>row.sector_code===item.sector_code)
        .map(row=>row.site_id))];
      const warehouses=grantedSiteIds.length
        ? this.db.prepare("SELECT id,sector_code,site_id,name FROM sc_warehouses WHERE organization_id=? AND sector_code=? AND status='active' AND site_id IN ("+grantedSiteIds.map(()=>'?').join(',')+") ORDER BY name")
            .all(ctx.organizationId,item.sector_code,...grantedSiteIds)
        : [];
      const stockByLocation=warehouses.length
        ? this.db.prepare(
            "SELECT CASE WHEN b.bin_id IS NULL THEN w.name ELSE w.name || ' / ' || bins.bin_code END location_name, "+
            "CASE WHEN b.on_hand-b.reserved>0 THEN b.on_hand-b.reserved ELSE 0 END quantity FROM sc_stock_balances b "+
            "JOIN sc_warehouses w ON w.id=b.warehouse_id AND w.organization_id=b.organization_id "+
            "LEFT JOIN sc_bins bins ON bins.id=b.bin_id AND bins.organization_id=b.organization_id "+
            "WHERE b.organization_id=? AND b.item_id=? AND b.warehouse_id IN ("+warehouses.map(()=>'?').join(',')+") "+
            "AND w.sector_code=? AND w.site_id IS NOT NULL AND w.status='active' ORDER BY w.name,bins.bin_code"
          ).all(ctx.organizationId,item.id,...warehouses.map(row=>row.id),item.sector_code)
            .map(row=>({location_name:row.location_name,quantity:Number(row.quantity||0)}))
        : [];
      const totalQuantity=stockByLocation.reduce((sum,row)=>sum+row.quantity,0);
      return {status:'matched',entityType:'part',part:{
        id:item.id,sku:item.sku,name:item.name,unit:item.unit_code,
        total_quantity:totalQuantity,stock_by_location:stockByLocation
      }};
    }
    return {status:'not_found'};
  }

  createSupplier(ctx,d) {
    const sectorCode=this._sector(ctx,d.sectorCode);
    const t=stamp(),id=makeId('sup');
    this.db.prepare("INSERT INTO sc_suppliers (id,organization_id,supplier_code,name,email,phone,country_code,tax_reference,status,metadata_json,created_by,created_at,updated_at,sector_code) VALUES (?,?,?,?,?,?,?,?,'active',?,?,?,?,?)")
      .run(id,ctx.organizationId,text(d.code,60).toUpperCase(),text(d.name),d.email?String(d.email).toLowerCase():null,d.phone?String(d.phone):null,String(d.countryCode||'EG').toUpperCase(),d.taxReference?String(d.taxReference):null,json(d.metadata),ctx.userId,t,t,sectorCode);
    return this.db.prepare('SELECT * FROM sc_suppliers WHERE id=? AND organization_id=?').get(id,ctx.organizationId);
  }
  listSuppliers(ctx) {
    const sectors=this._authorizedSectorCodes(ctx); if(!sectors.length) return [];
    return this.db.prepare("SELECT s.*,COUNT(i.id) AS offered_items FROM sc_suppliers s LEFT JOIN sc_supplier_items si ON si.supplier_id=s.id AND si.organization_id=s.organization_id AND si.active=1 LEFT JOIN sc_items i ON i.id=si.item_id AND i.organization_id=si.organization_id AND i.sector_binding_status='assigned' AND i.sector_code=s.sector_code WHERE s.organization_id=? AND s.sector_code IN ("+sectors.map(()=>'?').join(',')+") GROUP BY s.id ORDER BY s.name").all(ctx.organizationId,...sectors);
  }
  addSupplierOffer(ctx,d) {
    const supplier=this.db.prepare("SELECT id,sector_code FROM sc_suppliers WHERE id=? AND organization_id=? AND status='active'").get(d.supplierId,ctx.organizationId);
    if(!supplier) throw this._tenantScopedNotFound(ctx,'supplier',d.supplierId,'SUPPLIER_NOT_FOUND');
    this._sector(ctx,supplier.sector_code);
    const item=this._item(ctx,d.itemId); this._sector(ctx,item.sector_code);
    if(supplier.sector_code!==item.sector_code) throw new Error('SUPPLIER_ITEM_SECTOR_MISMATCH');
    const t=stamp(),id=makeId('offer');
    this.db.prepare("INSERT INTO sc_supplier_items (id,organization_id,supplier_id,item_id,supplier_sku,unit_price,currency,lead_days,minimum_order_qty,active,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,1,?,?)")
      .run(id,ctx.organizationId,d.supplierId,d.itemId,d.supplierSku?text(d.supplierSku,80):null,nonnegative(d.unitPrice),String(d.currency||'USD').toUpperCase(),Math.floor(nonnegative(d.leadDays??0)),positive(d.minimumOrderQty??1),t,t);
    return this.db.prepare('SELECT * FROM sc_supplier_items WHERE id=? AND organization_id=?').get(id,ctx.organizationId);
  }
  adjustStock(ctx,d) {
    requireRole(ctx.role,'write');
    return this._atomic(()=>{
      const warehouse=this._warehouse(ctx,d.warehouseId), item=this._item(ctx,d.itemId);
      if(item.sector_code!==warehouse.sector_code) throw new Error('WAREHOUSE_ITEM_SECTOR_MISMATCH');
      const bin=this._bin(ctx,d.binId,warehouse.id);
      const delta=Number(d.quantityDelta); if(!Number.isFinite(delta)||delta===0) throw new Error('INVALID_QUANTITY');
      const lot=this._resolveLot(ctx,item,{...d,quantity:Math.abs(delta),requireExisting:delta<0});
      if(item.track_lot&&(!lot||!lot.lot_code)) throw new Error('LOT_TRACKING_REQUIRED');
      if(item.track_serial&&(!lot||!lot.serial_number||Math.abs(delta)!==1)) throw new Error('SERIAL_TRACKING_REQUIRED');
      if(delta>0&&item.track_serial&&lot&&this._lotPhysicalOnHand(ctx,item.id,lot.id)>0) throw new Error('SERIAL_ALREADY_IN_STOCK');
      if(delta<0&&lot&&this._lotAvailable(ctx,item.id,lot.id,warehouse.id,bin?.id||null)<Math.abs(delta)) throw new Error('INSUFFICIENT_LOT_STOCK');
      const t=stamp(),balance=this.db.prepare('SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?)').get(ctx.organizationId,item.id,warehouse.id,bin?.id||null,bin?.id||null);
      if(!balance && delta<0) throw new Error('INSUFFICIENT_STOCK');
      if(balance) {
        const r=this.db.prepare('UPDATE sc_stock_balances SET on_hand=on_hand+?,updated_at=? WHERE id=? AND organization_id=? AND on_hand+?>=reserved').run(delta,t,balance.id,ctx.organizationId,delta);
        if(r.changes!==1) throw new Error('INSUFFICIENT_STOCK');
      } else {
        this.db.prepare('INSERT INTO sc_stock_balances (id,organization_id,item_id,warehouse_id,bin_id,on_hand,reserved,updated_at) VALUES (?,?,?,?,?,?,0,?)').run(makeId('bal'),ctx.organizationId,item.id,warehouse.id,bin?.id||null,delta,t);
      }
      const after=this.db.prepare('SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?)').get(ctx.organizationId,item.id,warehouse.id,bin?.id||null,bin?.id||null);
      const movementId=makeId('mov');
      this.db.prepare('INSERT INTO sc_stock_movements (id,organization_id,item_id,warehouse_id,bin_id,movement_type,quantity_delta,balance_after,lot_code,serial_number,reference_type,reference_id,unit_cost,currency,reason,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(movementId,ctx.organizationId,item.id,warehouse.id,bin?.id||null,'adjustment',delta,after.on_hand,lot?.lot_code||null,lot?.serial_number||null,'manual',null,d.unitCost==null?null:nonnegative(d.unitCost),d.currency||null,text(d.reason,500),ctx.userId,t);
      this._appendLedger(ctx,{itemId:item.id,warehouseId:warehouse.id,binId:bin?.id||null,lotId:lot?.id||null,entryType:'adjustment',quantityDelta:delta,balanceAfter:Number(after.on_hand),referenceType:'manual',referenceId:movementId,idempotencyKey:'movement:'+movementId,payload:{movementId,reason:String(d.reason||'').slice(0,500)}});
      return after;
    });
  }
  transferStock(ctx,d) {
    requireRole(ctx.role,'write');
    return this._atomic(()=>{
      const fromWarehouse=this._warehouse(ctx,d.fromWarehouseId),toWarehouse=this._warehouse(ctx,d.toWarehouseId),item=this._item(ctx,d.itemId);
      if(item.sector_code!==fromWarehouse.sector_code||item.sector_code!==toWarehouse.sector_code) throw new Error('WAREHOUSE_ITEM_SECTOR_MISMATCH');
      const fromBin=this._bin(ctx,d.fromBinId,fromWarehouse.id),toBin=this._bin(ctx,d.toBinId,toWarehouse.id);
      if(fromWarehouse.id===toWarehouse.id&&(fromBin?.id||null)===(toBin?.id||null)) throw new Error('TRANSFER_DESTINATION_MUST_DIFFER');
      const qty=positive(d.quantity),t=stamp();
      const lot=(d.lotId||d.lotCode||d.serialNumber)?this._resolveLot(ctx,item,{...d,quantity:qty,requireExisting:true}):null;
      if(item.track_lot&&(!lot||!lot.lot_code)) throw new Error('LOT_TRACKING_REQUIRED');
      if(item.track_serial&&(!lot||!lot.serial_number||qty!==1)) throw new Error('SERIAL_TRACKING_REQUIRED');
      const slot=(warehouseId,binId)=>this.db.prepare('SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?)').get(ctx.organizationId,item.id,warehouseId,binId||null,binId||null);
      const source=slot(fromWarehouse.id,fromBin?.id||null);
      if(!source||Number(source.on_hand)-Number(source.reserved)<qty) throw new Error('INSUFFICIENT_STOCK');
      if(lot&&this._lotAvailable(ctx,item.id,lot.id,fromWarehouse.id,fromBin?.id||null)<qty) throw new Error('INSUFFICIENT_LOT_STOCK');
      const transferId=makeId('xfer');
      this.db.prepare('INSERT INTO sc_stock_transfers (id,organization_id,item_id,from_warehouse_id,from_bin_id,to_warehouse_id,to_bin_id,quantity,reason,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .run(transferId,ctx.organizationId,item.id,fromWarehouse.id,fromBin?.id||null,toWarehouse.id,toBin?.id||null,qty,text(d.reason,500),ctx.userId,t);
      const debited=this.db.prepare('UPDATE sc_stock_balances SET on_hand=on_hand-?,updated_at=? WHERE id=? AND organization_id=? AND on_hand-?>=reserved').run(qty,t,source.id,ctx.organizationId,qty);
      if(debited.changes!==1) throw new Error('INSUFFICIENT_STOCK');
      const sourceAfter=slot(fromWarehouse.id,fromBin?.id||null);
      const target=slot(toWarehouse.id,toBin?.id||null);
      if(target) this.db.prepare('UPDATE sc_stock_balances SET on_hand=on_hand+?,updated_at=? WHERE id=? AND organization_id=?').run(qty,t,target.id,ctx.organizationId);
      else this.db.prepare('INSERT INTO sc_stock_balances (id,organization_id,item_id,warehouse_id,bin_id,on_hand,reserved,updated_at) VALUES (?,?,?,?,?,?,0,?)').run(makeId('bal'),ctx.organizationId,item.id,toWarehouse.id,toBin?.id||null,qty,t);
      const targetAfter=slot(toWarehouse.id,toBin?.id||null);
      const movementSql='INSERT INTO sc_stock_movements (id,organization_id,item_id,warehouse_id,bin_id,movement_type,quantity_delta,balance_after,lot_code,serial_number,reference_type,reference_id,unit_cost,currency,reason,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)';
      const outId=makeId('mov'),inId=makeId('mov');
      this.db.prepare(movementSql).run(outId,ctx.organizationId,item.id,fromWarehouse.id,fromBin?.id||null,'transfer_out',-qty,sourceAfter.on_hand,lot?.lot_code||null,lot?.serial_number||null,'stock_transfer',transferId,null,item.currency,text(d.reason,500),ctx.userId,t);
      this.db.prepare(movementSql).run(inId,ctx.organizationId,item.id,toWarehouse.id,toBin?.id||null,'transfer_in',qty,targetAfter.on_hand,lot?.lot_code||null,lot?.serial_number||null,'stock_transfer',transferId,null,item.currency,text(d.reason,500),ctx.userId,t);
      this._appendLedger(ctx,{itemId:item.id,warehouseId:fromWarehouse.id,binId:fromBin?.id||null,lotId:lot?.id||null,entryType:'transfer_out',quantityDelta:-qty,balanceAfter:Number(sourceAfter.on_hand),referenceType:'stock_transfer',referenceId:transferId,idempotencyKey:'movement:'+outId,payload:{movementId:outId}});
      this._appendLedger(ctx,{itemId:item.id,warehouseId:toWarehouse.id,binId:toBin?.id||null,lotId:lot?.id||null,entryType:'transfer_in',quantityDelta:qty,balanceAfter:Number(targetAfter.on_hand),referenceType:'stock_transfer',referenceId:transferId,idempotencyKey:'movement:'+inId,payload:{movementId:inId}});
      return {transfer:this.db.prepare('SELECT * FROM sc_stock_transfers WHERE id=? AND organization_id=?').get(transferId,ctx.organizationId),sourceBalance:sourceAfter,destinationBalance:targetAfter};
    });
  }
  listReservations(ctx,orderId=null) {
    const ids=this._authorizedWarehouses(ctx).map(w=>w.id); if(!ids.length) return [];
    const params=[ctx.organizationId,...ids],filter=orderId?" AND r.reference_type='customer_order' AND r.reference_id= ?":'';
    if(orderId) params.push(orderId);
    return this.db.prepare("SELECT r.*,i.sku,i.name item_name,w.warehouse_code,w.name warehouse_name,l.lot_code,l.serial_number FROM sc_stock_reservations r JOIN sc_items i ON i.id=r.item_id AND i.organization_id=r.organization_id JOIN sc_warehouses w ON w.id=r.warehouse_id AND w.organization_id=r.organization_id LEFT JOIN sc_item_lots l ON l.id=r.lot_id AND l.organization_id=r.organization_id WHERE r.organization_id=? AND r.warehouse_id IN ("+ids.map(()=>'?').join(',')+") AND i.sector_code=w.sector_code AND i.sector_binding_status='assigned'"+filter+" ORDER BY r.created_at DESC,r.id LIMIT 250").all(...params);
  }
  listInventoryLedger(ctx,filters={}) {
    const ids=this._authorizedWarehouses(ctx).map(w=>w.id); if(!ids.length) return [];
    const params=[ctx.organizationId,...ids],where=['l.organization_id=?','l.warehouse_id IN ('+ids.map(()=>'?').join(',')+')',"i.sector_code=w.sector_code","i.sector_binding_status='assigned'"];
    if(filters.itemId){where.push('l.item_id=?');params.push(String(filters.itemId));}
    if(filters.orderId){where.push("l.reference_type='customer_order' AND l.reference_id=?");params.push(String(filters.orderId));}
    const raw=Number(filters.limit||100),limit=Number.isSafeInteger(raw)?Math.max(1,Math.min(250,raw)):100;
    return this.db.prepare('SELECT l.* FROM sc_inventory_ledger l JOIN sc_warehouses w ON w.id=l.warehouse_id AND w.organization_id=l.organization_id JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id WHERE '+where.join(' AND ')+' ORDER BY l.created_at DESC,l.id DESC LIMIT '+limit).all(...params);
  }
  createLegacyPartWmsMapping(ctx,d) {
    requireRole(ctx.role,'admin');
    const sectorCode=this._sector(ctx,d.sectorCode);
    const legacyPartId=text(d.legacyPartId,200),wmsItemId=text(d.wmsItemId,200);
    const reason=text(d.reason,500);
    if(reason.length<3) throw new Error('LEGACY_PART_MAPPING_REASON_REQUIRED');
    const part=this.db.prepare('SELECT id,sku,unit,active FROM parts WHERE organization_id=? AND id=?').get(ctx.organizationId,legacyPartId);
    if(!part||!part.active) throw new Error('LEGACY_PART_NOT_FOUND');
    const item=this.db.prepare("SELECT id,sku,unit_code,item_type,sector_code,sector_binding_status FROM sc_items WHERE organization_id=? AND id=? AND active=1").get(ctx.organizationId,wmsItemId);
    if(!item) throw new Error('WMS_ITEM_NOT_FOUND');
    if(item.item_type!=='spare_part'||item.sector_binding_status!=='assigned'||item.sector_code!==sectorCode)
      throw new Error('WMS_ITEM_NOT_ASSIGNED_AS_SPARE_PART_IN_SECTOR');
    if(String(part.sku||'').trim().toUpperCase()!==String(item.sku||'').trim().toUpperCase()||
       String(part.unit||'unit').trim().toLowerCase()!==String(item.unit_code||'unit').trim().toLowerCase())
      throw new Error('LEGACY_PART_SKU_OR_UNIT_MISMATCH');
    const id=makeId('lpwm'),createdAt=stamp();
    this.db.prepare("INSERT INTO legacy_part_wms_item_mappings (id,organization_id,legacy_part_id,sector_code,wms_item_id,status,mapping_reason,created_by,created_at) VALUES (?,?,?,?,?,'active',?,?,?)")
      .run(id,ctx.organizationId,legacyPartId,sectorCode,wmsItemId,reason,ctx.userId,createdAt);
    require('./audit').audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,
      action:'legacy_part_wms_item_mapping_created',resourceType:'legacy_part_wms_mapping',resourceId:id,
      metadata:{legacyPartId,wmsItemId,sectorCode,reason}});
    return this.db.prepare('SELECT * FROM legacy_part_wms_item_mappings WHERE organization_id=? AND id=?').get(ctx.organizationId,id);
  }

  createLegacyLocationWmsMapping(ctx,d) {
    requireRole(ctx.role,'admin');
    const legacyLocationId=text(d.legacyLocationId,200),warehouseId=text(d.warehouseId,200);
    const warehouse=this._warehouse(ctx,warehouseId);
    const sectorCode=String(d.sectorCode||warehouse.sector_code).trim().toLowerCase();
    const siteId=text(d.siteId||warehouse.site_id,200);
    if(warehouse.sector_code!==sectorCode||warehouse.site_id!==siteId)
      throw new Error('LEGACY_LOCATION_WMS_WAREHOUSE_SCOPE_MISMATCH');
    const bin=this._bin(ctx,d.binId,warehouse.id);
    const location=this.db.prepare('SELECT id FROM inventory_locations WHERE organization_id=? AND id=?').get(ctx.organizationId,legacyLocationId);
    if(!location) throw new Error('LEGACY_LOCATION_NOT_FOUND');
    const reason=text(d.reason,500);
    if(reason.length<3) throw new Error('LEGACY_LOCATION_MAPPING_REASON_REQUIRED');
    const id=makeId('llwm'),createdAt=stamp();
    this.db.prepare("INSERT INTO legacy_location_wms_warehouse_mappings (id,organization_id,legacy_location_id,sector_code,site_id,warehouse_id,bin_id,status,mapping_reason,created_by,created_at) VALUES (?,?,?,?,?,?,?,'active',?,?,?)")
      .run(id,ctx.organizationId,legacyLocationId,sectorCode,siteId,warehouse.id,bin?.id||null,reason,ctx.userId,createdAt);
    require('./audit').audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,
      action:'legacy_location_wms_warehouse_mapping_created',resourceType:'legacy_location_wms_mapping',resourceId:id,
      metadata:{legacyLocationId,sectorCode,siteId,warehouseId:warehouse.id,binId:bin?.id||null,reason}});
    return this.db.prepare('SELECT * FROM legacy_location_wms_warehouse_mappings WHERE organization_id=? AND id=?').get(ctx.organizationId,id);
  }

  revokeLegacyPartWmsMapping(ctx,d) {
    requireRole(ctx.role,'admin');
    const id=text(d.id,200),reason=text(d.reason,500);
    if(reason.length<3) throw new Error('LEGACY_PART_MAPPING_REVOCATION_REASON_REQUIRED');
    const current=this.db.prepare("SELECT * FROM legacy_part_wms_item_mappings WHERE organization_id=? AND id=? AND status='active'").get(ctx.organizationId,id);
    if(!current) throw new Error('LEGACY_PART_MAPPING_NOT_FOUND');
    this._sector(ctx,current.sector_code);
    this.db.prepare("UPDATE legacy_part_wms_item_mappings SET status='revoked',revoked_by=?,revoked_at=? WHERE organization_id=? AND id=? AND status='active'")
      .run(ctx.userId,stamp(),ctx.organizationId,id);
    require('./audit').audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,
      action:'legacy_part_wms_item_mapping_revoked',resourceType:'legacy_part_wms_mapping',resourceId:id,
      metadata:{sectorCode:current.sector_code,reason}});
    return this.db.prepare('SELECT * FROM legacy_part_wms_item_mappings WHERE organization_id=? AND id=?').get(ctx.organizationId,id);
  }

  revokeLegacyLocationWmsMapping(ctx,d) {
    requireRole(ctx.role,'admin');
    const id=text(d.id,200),reason=text(d.reason,500);
    if(reason.length<3) throw new Error('LEGACY_LOCATION_MAPPING_REVOCATION_REASON_REQUIRED');
    const current=this.db.prepare("SELECT * FROM legacy_location_wms_warehouse_mappings WHERE organization_id=? AND id=? AND status='active'").get(ctx.organizationId,id);
    if(!current) throw new Error('LEGACY_LOCATION_MAPPING_NOT_FOUND');
    this.store.authorizeSectorSite(ctx,{sectorCode:current.sector_code,siteId:current.site_id});
    this.db.prepare("UPDATE legacy_location_wms_warehouse_mappings SET status='revoked',revoked_by=?,revoked_at=? WHERE organization_id=? AND id=? AND status='active'")
      .run(ctx.userId,stamp(),ctx.organizationId,id);
    require('./audit').audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,
      action:'legacy_location_wms_mapping_revoked',resourceType:'legacy_location_wms_mapping',resourceId:id,
      metadata:{sectorCode:current.sector_code,siteId:current.site_id,warehouseId:current.warehouse_id,reason}});
    return this.db.prepare('SELECT * FROM legacy_location_wms_warehouse_mappings WHERE organization_id=? AND id=?').get(ctx.organizationId,id);
  }

  previewLegacyPartsReconciliation(ctx,input={}) {
    const sectorCode=String(input.sectorCode||'').trim().toLowerCase();
    if(!sectorCode) throw new Error('SECTOR_CONTEXT_REQUIRED');
    const siteId=text(input.siteId,200);
    this.store.authorizeSectorSite(ctx,{sectorCode,siteId});
    const warehouses=this._authorizedWarehouses(ctx).filter(w=>w.sector_code===sectorCode&&w.site_id===siteId);
    const empty=require('./legacy-inventory-reconciliation').buildLegacyInventoryReconciliation({});
    if(!warehouses.length) {
      const report={...empty,scope:{sectorCode,siteId,authorizedWarehouses:0,mappedLocations:0}};
      report.reportSha256=require('node:crypto').createHash('sha256').update(JSON.stringify({...report,reportSha256:undefined})).digest('hex');
      return report;
    }
    const warehouseIds=warehouses.map(w=>w.id),warehouseMarks=warehouseIds.map(()=>'?').join(',');
    const locationMappings=this.db.prepare("SELECT * FROM legacy_location_wms_warehouse_mappings WHERE organization_id=? AND sector_code=? AND site_id=? AND status='active' AND warehouse_id IN ("+warehouseMarks+")")
      .all(ctx.organizationId,sectorCode,siteId,...warehouseIds);
    const locationIds=[...new Set(locationMappings.map(row=>row.legacy_location_id))];
    if(!locationIds.length) return {...empty,scope:{sectorCode,siteId,authorizedWarehouses:warehouses.length,mappedLocations:0}};
    const locationMarks=locationIds.map(()=>'?').join(',');
    const stockRows=this.db.prepare(`
      SELECT pair.organization_id,pair.part_id,pair.location_id,COALESCE(st.quantity,0) AS quantity
      FROM (
        SELECT organization_id,part_id,location_id
        FROM inventory_stock
        WHERE organization_id=? AND location_id IN (${locationMarks})
        UNION
        SELECT organization_id,part_id,location_id
        FROM inventory_ledger
        WHERE organization_id=? AND location_id IN (${locationMarks})
      ) pair
      LEFT JOIN inventory_stock st
        ON st.organization_id=pair.organization_id
       AND st.part_id=pair.part_id
       AND st.location_id=pair.location_id
      ORDER BY pair.part_id,pair.location_id
    `).all(ctx.organizationId,...locationIds,ctx.organizationId,...locationIds);
    const partIds=[...new Set(stockRows.map(row=>row.part_id))];
    const parts=partIds.length?this.db.prepare("SELECT organization_id,id,sku,unit,active FROM parts WHERE organization_id=? AND id IN ("+partIds.map(()=>'?').join(',')+")")
      .all(ctx.organizationId,...partIds):[];
    const locations=this.db.prepare("SELECT organization_id,id,name FROM inventory_locations WHERE organization_id=? AND id IN ("+locationMarks+")")
      .all(ctx.organizationId,...locationIds);
    const legacyLedger=partIds.length?this.db.prepare(`SELECT organization_id,id,part_id,location_id,balance_after,created_at FROM (
        SELECT l.organization_id,l.id,l.part_id,l.location_id,l.balance_after,l.created_at,
          ROW_NUMBER() OVER (PARTITION BY l.organization_id,l.part_id,l.location_id ORDER BY l.created_at DESC,l.id DESC) AS row_number
        FROM inventory_ledger l WHERE l.organization_id=? AND l.part_id IN (${partIds.map(()=>'?').join(',')})
          AND l.location_id IN (${locationMarks})
      ) latest WHERE row_number=1`).all(ctx.organizationId,...partIds,...locationIds):[];
    const partMappings=partIds.length?this.db.prepare("SELECT * FROM legacy_part_wms_item_mappings WHERE organization_id=? AND sector_code=? AND status='active' AND legacy_part_id IN ("+partIds.map(()=>'?').join(',')+")")
      .all(ctx.organizationId,sectorCode,...partIds):[];
    const wmsItemIds=[...new Set(partMappings.map(row=>row.wms_item_id))];
    const locationMappingRows=locationMappings.map(row=>({
      organizationId:row.organization_id,legacyLocationId:row.legacy_location_id,
      sectorCode:row.sector_code,siteId:row.site_id,warehouseId:row.warehouse_id,
      binId:row.bin_id,status:row.status
    }));
    const partMappingRows=partMappings.map(row=>({
      organizationId:row.organization_id,legacyPartId:row.legacy_part_id,
      sectorCode:row.sector_code,wmsItemId:row.wms_item_id,status:row.status
    }));
    const wmsItems=wmsItemIds.length?this.db.prepare("SELECT organization_id,id,sku,unit_code,item_type,sector_code,sector_binding_status FROM sc_items WHERE organization_id=? AND id IN ("+wmsItemIds.map(()=>'?').join(',')+") AND active=1")
      .all(ctx.organizationId,...wmsItemIds):[];
    const wmsBalances=wmsItemIds.length?this.db.prepare("SELECT organization_id,item_id,warehouse_id,bin_id,on_hand FROM sc_stock_balances WHERE organization_id=? AND warehouse_id IN ("+warehouseMarks+") AND item_id IN ("+wmsItemIds.map(()=>'?').join(',')+")")
      .all(ctx.organizationId,...warehouseIds,...wmsItemIds):[];
    const wmsLedger=wmsItemIds.length?this.db.prepare("SELECT organization_id,item_id,warehouse_id,bin_id,entry_type,SUM(quantity_delta) AS quantity_delta FROM sc_inventory_ledger WHERE organization_id=? AND warehouse_id IN ("+warehouseMarks+") AND item_id IN ("+wmsItemIds.map(()=>'?').join(',')+") AND entry_type IN ('receipt','issue','adjustment','transfer_in','transfer_out','consumption') GROUP BY organization_id,item_id,warehouse_id,bin_id,entry_type")
      .all(ctx.organizationId,...warehouseIds,...wmsItemIds):[];
    const report=require('./legacy-inventory-reconciliation').buildLegacyInventoryReconciliation({
      parts:parts.map(row=>({organizationId:row.organization_id,id:row.id,sku:row.sku,unit:row.unit,active:row.active})),
      locations:locations.map(row=>({organizationId:row.organization_id,id:row.id,name:row.name})),
      partMappings:partMappingRows,locationMappings:locationMappingRows,
      wmsItems:wmsItems.map(row=>({...row,organizationId:row.organization_id})),
      legacyStock:stockRows.map(row=>({organizationId:row.organization_id,partId:row.part_id,locationId:row.location_id,quantity:row.quantity})),
      legacyLedger:legacyLedger.map(row=>({organizationId:row.organization_id,partId:row.part_id,locationId:row.location_id,balance_after:row.balance_after,created_at:row.created_at,id:row.id})),
      wmsBalances:wmsBalances.map(row=>({organizationId:row.organization_id,itemId:row.item_id,warehouseId:row.warehouse_id,binId:row.bin_id,on_hand:row.on_hand})),
      wmsLedger:wmsLedger.map(row=>({organizationId:row.organization_id,itemId:row.item_id,warehouseId:row.warehouse_id,binId:row.bin_id,entry_type:row.entry_type,quantity_delta:row.quantity_delta}))
    });
    report.scope={sectorCode,siteId,authorizedWarehouses:warehouses.length,mappedLocations:locationIds.length,
      note:'Only explicitly mapped legacy locations in this authorized sector/site are included. Unmapped historical locations remain outside this scoped preview and must be mapped or quarantined by an authorized administrator.'};
    report.reportSha256=require('node:crypto').createHash('sha256').update(JSON.stringify({...report,reportSha256:undefined})).digest('hex');
    return report;
  }


  _legacyWmsScope(ctx,partId,locationId) {
    const part=this.db.prepare("SELECT id,sku,unit,active FROM parts WHERE organization_id=? AND id=?").get(ctx.organizationId,partId);
    if(!part||!part.active) throw new Error('LEGACY_PART_NOT_FOUND');
    const location=this.db.prepare("SELECT id,name FROM inventory_locations WHERE organization_id=? AND id=?").get(ctx.organizationId,locationId);
    if(!location) throw new Error('LEGACY_LOCATION_NOT_FOUND');
    const lm=this.db.prepare("SELECT * FROM legacy_location_wms_warehouse_mappings WHERE organization_id=? AND legacy_location_id=? AND status='active'").get(ctx.organizationId,locationId);
    if(!lm) throw new Error('LEGACY_LOCATION_WMS_MAPPING_REQUIRED');
    const warehouse=this._warehouse(ctx,lm.warehouse_id);
    if(warehouse.sector_code!==lm.sector_code||warehouse.site_id!==lm.site_id) throw new Error('LEGACY_LOCATION_WMS_WAREHOUSE_SCOPE_MISMATCH');
    const pm=this.db.prepare("SELECT * FROM legacy_part_wms_item_mappings WHERE organization_id=? AND legacy_part_id=? AND sector_code=? AND status='active'").get(ctx.organizationId,partId,lm.sector_code);
    if(!pm) throw new Error('LEGACY_PART_WMS_ITEM_MAPPING_REQUIRED');
    const item=this._item(ctx,pm.wms_item_id);
    if(item.item_type!=='spare_part'||item.sector_code!==lm.sector_code||item.sector_binding_status!=='assigned') throw new Error('WMS_ITEM_NOT_ASSIGNED_AS_SPARE_PART_IN_SECTOR');
    if(String(part.sku||'').trim().toUpperCase()!==String(item.sku||'').trim().toUpperCase()||String(part.unit||'unit').trim().toLowerCase()!==String(item.unit_code||'unit').trim().toLowerCase()) throw new Error('LEGACY_PART_SKU_OR_UNIT_MISMATCH');
    const bin=this._bin(ctx,lm.bin_id,warehouse.id);
    return {part,location,partMapping:pm,locationMapping:lm,warehouse,item,bin};
  }

  _legacyWmsBalance(ctx,scope) {
    return this.db.prepare("SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?)")
      .get(ctx.organizationId,scope.item.id,scope.warehouse.id,scope.bin?scope.bin.id:null,scope.bin?scope.bin.id:null);
  }

  listLegacyInventory(ctx) {
    const warehouses=this._authorizedWarehouses(ctx),ids=warehouses.map(row=>row.id);
    if(!ids.length) return [];
    const marks=ids.map(()=>'?').join(',');
    return this.db.prepare("SELECT b.id,b.organization_id,pm.legacy_part_id AS part_id,lm.legacy_location_id AS location_id,b.on_hand,b.reserved,(b.on_hand-b.reserved) AS quantity,(b.on_hand-b.reserved) AS available_quantity,b.updated_at,p.sku,p.name AS part_name,l.name AS location_name,i.id AS wms_item_id,w.id AS wms_warehouse_id,w.warehouse_code,w.site_id,w.sector_code,b.bin_id,bin.bin_code FROM sc_stock_balances b JOIN sc_items i ON i.id=b.item_id AND i.organization_id=b.organization_id JOIN sc_warehouses w ON w.id=b.warehouse_id AND w.organization_id=b.organization_id JOIN legacy_part_wms_item_mappings pm ON pm.organization_id=b.organization_id AND pm.wms_item_id=b.item_id AND pm.sector_code=i.sector_code AND pm.status='active' JOIN legacy_location_wms_warehouse_mappings lm ON lm.organization_id=b.organization_id AND lm.warehouse_id=b.warehouse_id AND lm.sector_code=w.sector_code AND lm.status='active' AND ((lm.bin_id IS NULL AND b.bin_id IS NULL) OR lm.bin_id=b.bin_id) JOIN parts p ON p.id=pm.legacy_part_id AND p.organization_id=pm.organization_id JOIN inventory_locations l ON l.id=lm.legacy_location_id AND l.organization_id=lm.organization_id LEFT JOIN sc_bins bin ON bin.id=b.bin_id AND bin.organization_id=b.organization_id WHERE b.organization_id=? AND b.warehouse_id IN ("+marks+") AND i.item_type='spare_part' AND i.sector_binding_status='assigned' AND w.sector_code=i.sector_code ORDER BY p.sku,l.name,b.bin_id")
      .all(ctx.organizationId,...ids);
  }

  listLegacyInventoryLedger(ctx,filters={}) {
    const warehouses=this._authorizedWarehouses(ctx),ids=warehouses.map(row=>row.id);
    if(!ids.length) return [];
    const where=['l.organization_id=?','l.warehouse_id IN ('+ids.map(()=>'?').join(',')+')',"i.item_type='spare_part'","i.sector_binding_status='assigned'","i.sector_code=w.sector_code"];
    const params=[ctx.organizationId,...ids];
    if(filters.partId){where.push('pm.legacy_part_id=?');params.push(String(filters.partId));}
    if(filters.locationId){where.push('lm.legacy_location_id=?');params.push(String(filters.locationId));}
    if(filters.workOrderId){where.push("l.reference_type='work_order_part' AND EXISTS (SELECT 1 FROM work_order_parts wp WHERE wp.organization_id=l.organization_id AND wp.id=l.reference_id AND wp.work_order_id=?)");params.push(String(filters.workOrderId));}
    const raw=Number(filters.limit||100),limit=Number.isSafeInteger(raw)?Math.max(1,Math.min(250,raw)):100;
    return this.db.prepare("SELECT l.id,l.organization_id,pm.legacy_part_id AS part_id,lm.legacy_location_id AS location_id,l.entry_type AS source_type,l.reference_id AS source_id,l.quantity_delta,l.balance_after,l.payload_json AS metadata_json,l.actor_user_id,l.created_at,l.reference_type,l.item_id AS wms_item_id,l.warehouse_id AS wms_warehouse_id,l.bin_id,l.idempotency_key FROM sc_inventory_ledger l JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id JOIN sc_warehouses w ON w.id=l.warehouse_id AND w.organization_id=l.organization_id JOIN legacy_part_wms_item_mappings pm ON pm.organization_id=l.organization_id AND pm.wms_item_id=l.item_id AND pm.sector_code=i.sector_code AND pm.status='active' JOIN legacy_location_wms_warehouse_mappings lm ON lm.organization_id=l.organization_id AND lm.warehouse_id=l.warehouse_id AND lm.sector_code=w.sector_code AND lm.status='active' AND ((lm.bin_id IS NULL AND l.bin_id IS NULL) OR lm.bin_id=l.bin_id) WHERE "+where.join(' AND ')+" ORDER BY l.created_at DESC,l.id DESC LIMIT "+limit)
      .all(...params);
  }

  receiveLegacyStock(ctx,d,requestKey) {
    requireRole(ctx.role,'write');
    const qty=positive(d.quantity,'INVALID_QUANTITY'),request=text(requestKey,160);
    return this._atomic(()=>{
      const scope=this._legacyWmsScope(ctx,d.partId,d.locationId);
      const ledgerKey='legacy-work-order-parts:receipt:'+request;
      const prior=this.db.prepare("SELECT * FROM sc_inventory_ledger WHERE organization_id=? AND idempotency_key=? AND entry_type='receipt'").get(ctx.organizationId,ledgerKey);
      if(prior) return {id:prior.id,organization_id:ctx.organizationId,part_id:d.partId,location_id:d.locationId,quantity:Number(prior.balance_after),on_hand:Number(prior.balance_after),wms_item_id:scope.item.id,wms_warehouse_id:scope.warehouse.id};
      const lot=this._resolveLot(ctx,scope.item,{...d,quantity:qty});
      if(scope.item.track_lot&&(!lot||!lot.lot_code)) throw new Error('LOT_TRACKING_REQUIRED');
      if(scope.item.track_serial&&(!lot||!lot.serial_number||qty!==1)) throw new Error('SERIAL_TRACKING_REQUIRED');
      const current=this._legacyWmsBalance(ctx,scope),t=stamp();
      if(current) this.db.prepare('UPDATE sc_stock_balances SET on_hand=on_hand+?,updated_at=? WHERE id=? AND organization_id=?').run(qty,t,current.id,ctx.organizationId);
      else this.db.prepare('INSERT INTO sc_stock_balances (id,organization_id,item_id,warehouse_id,bin_id,on_hand,reserved,updated_at) VALUES (?,?,?,?,?,?,0,?)').run(makeId('bal'),ctx.organizationId,scope.item.id,scope.warehouse.id,scope.bin?scope.bin.id:null,qty,t);
      const after=this._legacyWmsBalance(ctx,scope),refId=String(d.sourceId||('legacy:'+d.partId+':'+d.locationId)).slice(0,200);
      const movementId=makeId('mov');
      this.db.prepare('INSERT INTO sc_stock_movements (id,organization_id,item_id,warehouse_id,bin_id,movement_type,quantity_delta,balance_after,lot_code,serial_number,reference_type,reference_id,unit_cost,currency,reason,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(movementId,ctx.organizationId,scope.item.id,scope.warehouse.id,scope.bin?scope.bin.id:null,'receipt',qty,after.on_hand,lot?lot.lot_code:null,lot?lot.serial_number:null,'legacy_inventory_receive',refId,d.unitCost==null?null:nonnegative(d.unitCost),scope.item.currency,text(d.reason||'Legacy work-order spare-part receipt',500),ctx.userId,t);
      const ledger=this._appendLedger(ctx,{itemId:scope.item.id,warehouseId:scope.warehouse.id,binId:scope.bin?scope.bin.id:null,lotId:lot?lot.id:null,entryType:'receipt',quantityDelta:qty,balanceAfter:Number(after.on_hand),referenceType:'legacy_inventory_receive',referenceId:refId,idempotencyKey:ledgerKey,payload:{movementId,legacyPartId:d.partId,legacyLocationId:d.locationId}});
      require('./audit').audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'wms_legacy_part_received',resourceType:'legacy_part',resourceId:d.partId,metadata:{legacyLocationId:d.locationId,wmsItemId:scope.item.id,warehouseId:scope.warehouse.id,quantity:qty,idempotencyKey:request}});
      return {id:ledger.id,organization_id:ctx.organizationId,part_id:d.partId,location_id:d.locationId,quantity:Number(after.on_hand)-Number(after.reserved),on_hand:Number(after.on_hand),reserved:Number(after.reserved),updated_at:after.updated_at,wms_item_id:scope.item.id,wms_warehouse_id:scope.warehouse.id};
    });
  }

  adjustLegacyStock(ctx,d) {
    const scope=this._legacyWmsScope(ctx,d.partId,d.locationId);
    return this.adjustStock(ctx,{itemId:scope.item.id,warehouseId:scope.warehouse.id,binId:scope.bin?scope.bin.id:null,quantityDelta:d.quantityDelta,reason:d.reason,lotId:d.lotId,lotCode:d.lotCode,serialNumber:d.serialNumber});
  }

  reserveLegacyWorkOrderPart(ctx,d) {
    requireRole(ctx.role,'write');
    const qty=positive(d.quantity,'INVALID_QUANTITY');
    if(!Number.isSafeInteger(qty)) throw new Error('INVALID_QUANTITY');
    return this._atomic(()=>{
      const workOrder=this.db.prepare('SELECT id FROM work_orders WHERE id=? AND organization_id=?').get(d.workOrderId,ctx.organizationId);
      if(!workOrder) throw new Error('NOT_FOUND');
      const scope=this._legacyWmsScope(ctx,d.partId,d.locationId),current=this._legacyWmsBalance(ctx,scope);
      if(!current||Number(current.on_hand)-Number(current.reserved)<qty) throw new Error('INSUFFICIENT_STOCK');
      const lot=this._resolveLot(ctx,scope.item,{...d,quantity:qty,requireExisting:true});
      if(scope.item.track_lot&&(!lot||!lot.lot_code)) throw new Error('LOT_TRACKING_REQUIRED');
      if(scope.item.track_serial&&(!lot||!lot.serial_number||qty!==1)) throw new Error('SERIAL_TRACKING_REQUIRED');
      if(lot&&this._lotAvailable(ctx,scope.item.id,lot.id,scope.warehouse.id,scope.bin?scope.bin.id:null)<qty) throw new Error('INSUFFICIENT_LOT_STOCK');
      const t=stamp(),workOrderPartId=makeId('wop'),reservationId=makeId('res'),reservationKey='work-order-part:'+workOrderPartId;
      const changed=this.db.prepare('UPDATE sc_stock_balances SET reserved=reserved+?,updated_at=? WHERE id=? AND organization_id=? AND on_hand-reserved>=?').run(qty,t,current.id,ctx.organizationId,qty);
      if(changed.changes!==1) throw new Error('INSUFFICIENT_STOCK');
      this.db.prepare('INSERT INTO work_order_parts VALUES (?,?,?,?,?,?,?,?,?,?)').run(workOrderPartId,ctx.organizationId,d.workOrderId,d.partId,d.locationId,qty,'reserved',ctx.userId,t,t);
      const after=this._legacyWmsBalance(ctx,scope);
      this.db.prepare("INSERT INTO sc_stock_reservations (id,organization_id,item_id,warehouse_id,bin_id,lot_id,quantity,status,reference_type,reference_id,idempotency_key,actor_user_id,created_at,released_at) VALUES (?,?,?,?,?,?,?,'active','work_order_part',?,?,?, ?,NULL)")
        .run(reservationId,ctx.organizationId,scope.item.id,scope.warehouse.id,scope.bin?scope.bin.id:null,lot?lot.id:null,qty,workOrderPartId,reservationKey,ctx.userId,t);
      this._appendLedger(ctx,{itemId:scope.item.id,warehouseId:scope.warehouse.id,binId:scope.bin?scope.bin.id:null,lotId:lot?lot.id:null,entryType:'reservation',quantityDelta:-qty,balanceAfter:Number(after.on_hand),referenceType:'work_order_part',referenceId:workOrderPartId,idempotencyKey:reservationKey,payload:{legacyPartId:d.partId,legacyLocationId:d.locationId}});
      const movementId=makeId('mov');
      this.db.prepare('INSERT INTO sc_stock_movements (id,organization_id,item_id,warehouse_id,bin_id,movement_type,quantity_delta,balance_after,lot_code,serial_number,reference_type,reference_id,unit_cost,currency,reason,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(movementId,ctx.organizationId,scope.item.id,scope.warehouse.id,scope.bin?scope.bin.id:null,'reservation',-qty,after.on_hand,lot?lot.lot_code:null,lot?lot.serial_number:null,'work_order_part',workOrderPartId,null,scope.item.currency,'Work-order spare-part reservation',ctx.userId,t);
      this.db.prepare("INSERT INTO work_order_part_wms_reservation_refs (id,organization_id,work_order_part_id,wms_reservation_id,idempotency_key,status,created_at,updated_at) VALUES (?,?,?,?,?,'active',?,?)").run(makeId('wpr'),ctx.organizationId,workOrderPartId,reservationId,reservationKey,t,t);
      this.store._activity(ctx,'work_order',d.workOrderId,'part_reserved','Reserved '+qty+' part(s)',{partId:d.partId,locationId:d.locationId,quantity:qty,wmsReservationId:reservationId});
      require('./audit').audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'wms_work_order_part_reserved',resourceType:'work_order_part',resourceId:workOrderPartId,metadata:{partId:d.partId,locationId:d.locationId,wmsItemId:scope.item.id,warehouseId:scope.warehouse.id,quantity:qty,reservationId}});
      return this.db.prepare('SELECT wp.*,r.wms_reservation_id FROM work_order_parts wp JOIN work_order_part_wms_reservation_refs r ON r.organization_id=wp.organization_id AND r.work_order_part_id=wp.id WHERE wp.organization_id=? AND wp.id=?').get(ctx.organizationId,workOrderPartId);
    });
  }

  consumeLegacyWorkOrderPart(ctx,workOrderPartId) {
    requireRole(ctx.role,'write');
    return this._atomic(()=>{
      const row=this.db.prepare('SELECT * FROM work_order_parts WHERE organization_id=? AND id=?').get(ctx.organizationId,workOrderPartId);
      if(!row) throw new Error('NOT_FOUND');
      if(row.status==='consumed') return this.db.prepare('SELECT wp.*,r.wms_reservation_id FROM work_order_parts wp LEFT JOIN work_order_part_wms_reservation_refs r ON r.organization_id=wp.organization_id AND r.work_order_part_id=wp.id WHERE wp.organization_id=? AND wp.id=?').get(ctx.organizationId,workOrderPartId);
      if(row.status!=='reserved') throw new Error('INVALID_PART_STATE');
      const ref=this.db.prepare("SELECT * FROM work_order_part_wms_reservation_refs WHERE organization_id=? AND work_order_part_id=? AND status='active'").get(ctx.organizationId,row.id);
      if(!ref) throw new Error('WMS_WORK_ORDER_RESERVATION_REFERENCE_MISSING');
      const reservation=this.db.prepare("SELECT * FROM sc_stock_reservations WHERE organization_id=? AND id=? AND status='active'").get(ctx.organizationId,ref.wms_reservation_id);
      if(!reservation) throw new Error('WMS_WORK_ORDER_RESERVATION_NOT_ACTIVE');
      const scope=this._legacyWmsScope(ctx,row.part_id,row.location_id);
      if(reservation.item_id!==scope.item.id||reservation.warehouse_id!==scope.warehouse.id||(reservation.bin_id||null)!==(scope.bin?scope.bin.id:null)||Number(reservation.quantity)!==Number(row.quantity)) throw new Error('WMS_WORK_ORDER_RESERVATION_SCOPE_MISMATCH');
      const lot=reservation.lot_id?this.db.prepare('SELECT lot_code,serial_number FROM sc_item_lots WHERE organization_id=? AND id=?').get(ctx.organizationId,reservation.lot_id):null;
      const changed=this.db.prepare("UPDATE sc_stock_reservations SET status='consumed',released_at=? WHERE organization_id=? AND id=? AND status='active'").run(stamp(),ctx.organizationId,reservation.id);
      if(changed.changes!==1) throw new Error('RESERVATION_STATE_CHANGED');
      const balance=this._legacyWmsBalance(ctx,scope);
      const stockChanged=this.db.prepare('UPDATE sc_stock_balances SET on_hand=on_hand-?,reserved=reserved-?,updated_at=? WHERE organization_id=? AND id=? AND on_hand>=? AND reserved>=?').run(row.quantity,row.quantity,stamp(),ctx.organizationId,balance.id,row.quantity,row.quantity);
      if(stockChanged.changes!==1) throw new Error('RESERVATION_CONSUMPTION_INVARIANT_FAILED');
      const after=this._legacyWmsBalance(ctx,scope),t=stamp();
      this._appendLedger(ctx,{itemId:scope.item.id,warehouseId:scope.warehouse.id,binId:scope.bin?scope.bin.id:null,lotId:reservation.lot_id||null,entryType:'consumption',quantityDelta:-Number(row.quantity),balanceAfter:Number(after.on_hand),referenceType:'work_order_part',referenceId:row.id,idempotencyKey:'work-order-part:consume:'+reservation.id,payload:{reservationId:reservation.id}});
      this.db.prepare('INSERT INTO sc_stock_movements (id,organization_id,item_id,warehouse_id,bin_id,movement_type,quantity_delta,balance_after,lot_code,serial_number,reference_type,reference_id,unit_cost,currency,reason,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(makeId('mov'),ctx.organizationId,scope.item.id,scope.warehouse.id,scope.bin?scope.bin.id:null,'issue',-Number(row.quantity),after.on_hand,lot?lot.lot_code:null,lot?lot.serial_number:null,'work_order_part',row.id,null,scope.item.currency,'Work-order spare-part consumption',ctx.userId,t);
      this.db.prepare("UPDATE work_order_parts SET status='consumed',updated_at=? WHERE organization_id=? AND id=? AND status='reserved'").run(t,ctx.organizationId,row.id);
      this.db.prepare("UPDATE work_order_part_wms_reservation_refs SET status='consumed',updated_at=? WHERE organization_id=? AND work_order_part_id=? AND status='active'").run(t,ctx.organizationId,row.id);
      this.store._activity(ctx,'work_order',row.work_order_id,'part_consumed','Consumed '+row.quantity+' part(s)',{partId:row.part_id,locationId:row.location_id,quantity:row.quantity,wmsReservationId:reservation.id});
      require('./audit').audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'wms_work_order_part_consumed',resourceType:'work_order_part',resourceId:row.id,metadata:{partId:row.part_id,locationId:row.location_id,wmsItemId:scope.item.id,warehouseId:scope.warehouse.id,quantity:row.quantity,reservationId:reservation.id}});
      return this.db.prepare('SELECT wp.*,r.wms_reservation_id FROM work_order_parts wp JOIN work_order_part_wms_reservation_refs r ON r.organization_id=wp.organization_id AND r.work_order_part_id=wp.id WHERE wp.organization_id=? AND wp.id=?').get(ctx.organizationId,row.id);
    });
  }

  releaseLegacyWorkOrderPart(ctx,workOrderPartId,reason) {
    requireRole(ctx.role,'write');
    const cleanReason=text(reason,500);
    return this._atomic(()=>{
      const row=this.db.prepare('SELECT * FROM work_order_parts WHERE organization_id=? AND id=?').get(ctx.organizationId,workOrderPartId);
      if(!row) throw new Error('NOT_FOUND');
      if(row.status!=='reserved') throw new Error('INVALID_PART_STATE');
      const ref=this.db.prepare("SELECT * FROM work_order_part_wms_reservation_refs WHERE organization_id=? AND work_order_part_id=? AND status='active'").get(ctx.organizationId,row.id);
      if(!ref) throw new Error('WMS_WORK_ORDER_RESERVATION_REFERENCE_MISSING');
      const reservation=this.db.prepare("SELECT * FROM sc_stock_reservations WHERE organization_id=? AND id=? AND status='active'").get(ctx.organizationId,ref.wms_reservation_id);
      if(!reservation) throw new Error('WMS_WORK_ORDER_RESERVATION_NOT_ACTIVE');
      const scope=this._legacyWmsScope(ctx,row.part_id,row.location_id);
      const changed=this.db.prepare("UPDATE sc_stock_reservations SET status='released',released_at=? WHERE organization_id=? AND id=? AND status='active'").run(stamp(),ctx.organizationId,reservation.id);
      if(changed.changes!==1) throw new Error('RESERVATION_STATE_CHANGED');
      const balance=this._legacyWmsBalance(ctx,scope);
      const stockChanged=this.db.prepare('UPDATE sc_stock_balances SET reserved=reserved-?,updated_at=? WHERE organization_id=? AND id=? AND reserved>=?').run(row.quantity,stamp(),ctx.organizationId,balance.id,row.quantity);
      if(stockChanged.changes!==1) throw new Error('RESERVATION_BALANCE_INVARIANT_FAILED');
      const after=this._legacyWmsBalance(ctx,scope),t=stamp();
      this._appendLedger(ctx,{itemId:scope.item.id,warehouseId:scope.warehouse.id,binId:scope.bin?scope.bin.id:null,lotId:reservation.lot_id||null,entryType:'release',quantityDelta:Number(row.quantity),balanceAfter:Number(after.on_hand),referenceType:'work_order_part',referenceId:row.id,idempotencyKey:'work-order-part:release:'+reservation.id,payload:{reservationId:reservation.id,reason:cleanReason}});
      this.db.prepare('INSERT INTO sc_stock_movements (id,organization_id,item_id,warehouse_id,bin_id,movement_type,quantity_delta,balance_after,lot_code,serial_number,reference_type,reference_id,unit_cost,currency,reason,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(makeId('mov'),ctx.organizationId,scope.item.id,scope.warehouse.id,scope.bin?scope.bin.id:null,'release',Number(row.quantity),after.on_hand,null,null,'work_order_part',row.id,null,scope.item.currency,cleanReason,ctx.userId,t);
      this.db.prepare("UPDATE work_order_parts SET status='returned',updated_at=? WHERE organization_id=? AND id=? AND status='reserved'").run(t,ctx.organizationId,row.id);
      this.db.prepare("UPDATE work_order_part_wms_reservation_refs SET status='released',updated_at=? WHERE organization_id=? AND work_order_part_id=? AND status='active'").run(t,ctx.organizationId,row.id);
      this.store._activity(ctx,'work_order',row.work_order_id,'part_reservation_released','Released '+row.quantity+' part(s)',{partId:row.part_id,locationId:row.location_id,quantity:row.quantity,wmsReservationId:reservation.id,reason:cleanReason});
      require('./audit').audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'wms_work_order_part_reservation_released',resourceType:'work_order_part',resourceId:row.id,metadata:{partId:row.part_id,locationId:row.location_id,wmsItemId:scope.item.id,warehouseId:scope.warehouse.id,quantity:row.quantity,reservationId:reservation.id,reason:cleanReason}});
      return this.db.prepare('SELECT wp.*,r.wms_reservation_id FROM work_order_parts wp JOIN work_order_part_wms_reservation_refs r ON r.organization_id=wp.organization_id AND r.work_order_part_id=wp.id WHERE wp.organization_id=? AND wp.id=?').get(ctx.organizationId,row.id);
    });
  }

  returnLegacyWorkOrderPart(ctx,workOrderPartId,reason,requestKey) {
    requireRole(ctx.role,'write');
    const cleanReason=text(reason,500),request=text(requestKey,160);
    return this._atomic(()=>{
      const row=this.db.prepare('SELECT * FROM work_order_parts WHERE organization_id=? AND id=?').get(ctx.organizationId,workOrderPartId);
      if(!row) throw new Error('NOT_FOUND');
      if(row.status==='returned') return this.db.prepare('SELECT wp.*,r.wms_reservation_id FROM work_order_parts wp LEFT JOIN work_order_part_wms_reservation_refs r ON r.organization_id=wp.organization_id AND r.work_order_part_id=wp.id WHERE wp.organization_id=? AND wp.id=?').get(ctx.organizationId,row.id);
      if(row.status!=='consumed') throw new Error('INVALID_PART_STATE');
      const ref=this.db.prepare("SELECT * FROM work_order_part_wms_reservation_refs WHERE organization_id=? AND work_order_part_id=? AND status='consumed'").get(ctx.organizationId,row.id);
      if(!ref) throw new Error('WMS_WORK_ORDER_RESERVATION_REFERENCE_MISSING');
      const scope=this._legacyWmsScope(ctx,row.part_id,row.location_id);
      const reservation=this.db.prepare("SELECT * FROM sc_stock_reservations WHERE organization_id=? AND id=? AND status='consumed'").get(ctx.organizationId,ref.wms_reservation_id);
      if(!reservation) throw new Error('WMS_WORK_ORDER_RESERVATION_NOT_CONSUMED');
      const balance=this._legacyWmsBalance(ctx,scope);
      if(!balance) throw new Error('WMS_STOCK_BALANCE_NOT_FOUND');
      const priorKey='work-order-part:return:'+request;
      const prior=this.db.prepare("SELECT * FROM sc_inventory_ledger WHERE organization_id=? AND idempotency_key=? AND entry_type='receipt'").get(ctx.organizationId,priorKey);
      if(prior) return this.db.prepare('SELECT wp.*,r.wms_reservation_id FROM work_order_parts wp LEFT JOIN work_order_part_wms_reservation_refs r ON r.organization_id=wp.organization_id AND r.work_order_part_id=wp.id WHERE wp.organization_id=? AND wp.id=?').get(ctx.organizationId,row.id);
      const t=stamp();
      this.db.prepare('UPDATE sc_stock_balances SET on_hand=on_hand+?,updated_at=? WHERE organization_id=? AND id=?').run(row.quantity,t,ctx.organizationId,balance.id);
      const after=this._legacyWmsBalance(ctx,scope);
      this._appendLedger(ctx,{itemId:scope.item.id,warehouseId:scope.warehouse.id,binId:scope.bin?scope.bin.id:null,lotId:reservation.lot_id||null,entryType:'receipt',quantityDelta:Number(row.quantity),balanceAfter:Number(after.on_hand),referenceType:'work_order_part_return',referenceId:row.id,idempotencyKey:priorKey,payload:{reservationId:reservation.id,reason:cleanReason}});
      const lot=reservation.lot_id?this.db.prepare('SELECT lot_code,serial_number FROM sc_item_lots WHERE organization_id=? AND id=?').get(ctx.organizationId,reservation.lot_id):null;
      this.db.prepare('INSERT INTO sc_stock_movements (id,organization_id,item_id,warehouse_id,bin_id,movement_type,quantity_delta,balance_after,lot_code,serial_number,reference_type,reference_id,unit_cost,currency,reason,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(makeId('mov'),ctx.organizationId,scope.item.id,scope.warehouse.id,scope.bin?scope.bin.id:null,'receipt',Number(row.quantity),after.on_hand,lot?lot.lot_code:null,lot?lot.serial_number:null,'work_order_part_return',row.id,null,scope.item.currency,cleanReason,ctx.userId,t);
      this.db.prepare("UPDATE work_order_parts SET status='returned',updated_at=? WHERE organization_id=? AND id=? AND status='consumed'").run(t,ctx.organizationId,row.id);
      this.store._activity(ctx,'work_order',row.work_order_id,'part_returned','Returned '+row.quantity+' part(s)',{partId:row.part_id,locationId:row.location_id,quantity:row.quantity,wmsReservationId:reservation.id,reason:cleanReason});
      require('./audit').audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'wms_work_order_part_returned',resourceType:'work_order_part',resourceId:row.id,metadata:{partId:row.part_id,locationId:row.location_id,wmsItemId:scope.item.id,warehouseId:scope.warehouse.id,quantity:row.quantity,reservationId:reservation.id,reason:cleanReason,idempotencyKey:request}});
      return this.db.prepare('SELECT wp.*,r.wms_reservation_id FROM work_order_parts wp LEFT JOIN work_order_part_wms_reservation_refs r ON r.organization_id=wp.organization_id AND r.work_order_part_id=wp.id WHERE wp.organization_id=? AND wp.id=?').get(ctx.organizationId,row.id);
    });
  }

  listLegacyWorkOrderParts(ctx,workOrderId) {
    const rows=this.store.listWorkOrderParts(ctx,workOrderId);
    return rows.map(row=>{
      const maps=this.db.prepare("SELECT * FROM legacy_part_wms_item_mappings WHERE organization_id=? AND legacy_part_id=? AND status='active' ORDER BY sector_code").all(ctx.organizationId,row.part_id);
      const lm=this.db.prepare("SELECT * FROM legacy_location_wms_warehouse_mappings WHERE organization_id=? AND legacy_location_id=? AND status='active'").get(ctx.organizationId,row.location_id);
      if(!maps.length||!lm) return {...row,wms_inventory_state:'unmapped',wms_reservation_id:null};
      const pm=maps.find(candidate=>candidate.sector_code===lm.sector_code);
      if(!pm) return {...row,wms_inventory_state:'sector_mapping_missing',wms_reservation_id:null};
      this._warehouse(ctx,lm.warehouse_id);
      const ref=this.db.prepare("SELECT wms_reservation_id,status FROM work_order_part_wms_reservation_refs WHERE organization_id=? AND work_order_part_id=?").get(ctx.organizationId,row.id);
      return {...row,wms_inventory_state:'wms_authoritative',wms_item_id:pm.wms_item_id,wms_warehouse_id:lm.warehouse_id,wms_reservation_id:ref?ref.wms_reservation_id:null,wms_reservation_status:ref?ref.status:null};
    });
  }



  _caseMessageHash(value) {
    return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
  }

  _caseDetailsById(organizationId,caseId,customerId=null) {
    const args=[caseId,organizationId];let customerFilter='';
    if(customerId){customerFilter=' AND c.customer_id=?';args.push(customerId);}
    const record=this.db.prepare(`SELECT c.*,cu.name customer_name,cu.email customer_email,s.name site_name,w.number work_order_number
      FROM sc_customer_cases c
      JOIN customers cu ON cu.id=c.customer_id AND cu.organization_id=c.organization_id
      LEFT JOIN sites s ON s.id=c.site_id AND s.organization_id=c.organization_id
      LEFT JOIN work_orders w ON w.id=c.work_order_id AND w.organization_id=c.organization_id
      WHERE c.id=? AND c.organization_id=?${customerFilter}`).get(...args);
    if(!record) throw new Error('CUSTOMER_CASE_NOT_FOUND');
    record.messages=this.db.prepare('SELECT id,sender_type,sender_user_id,body,created_at FROM sc_customer_case_messages WHERE organization_id=? AND case_id=? ORDER BY created_at,id').all(organizationId,caseId);
    return record;
  }

  listPortalCases(raw) {
    const p=this._portalScope(raw);
    return this.db.prepare('SELECT id,case_number,subject,category,priority,status,site_id,work_order_id,created_at,updated_at FROM sc_customer_cases WHERE organization_id=? AND customer_id=? ORDER BY updated_at DESC,id DESC LIMIT 100').all(p.organizationId,p.customerId);
  }

  portalCaseDetails(raw,caseId) {
    const p=this._portalScope(raw);
    return this._caseDetailsById(p.organizationId,caseId,p.customerId);
  }

  createPortalCase(raw,d,idempotencyKey) {
    const p=this._portalScope(raw);
    const key=text(idempotencyKey,200),subject=text(d.subject,200),description=text(d.description,4000);
    const category=text(d.category||'general',80).toLowerCase();
    const priority=String(d.priority||'normal');if(!['low','normal','high','urgent'].includes(priority))throw new Error('INVALID_CASE_PRIORITY');
    const request={subject,description,category,priority,siteId:d.siteId||null,workOrderId:d.workOrderId||null};
    const digest=this._caseMessageHash(request);
    return this._atomic(()=>{
      const prior=this.db.prepare('SELECT id,request_sha256 FROM sc_customer_cases WHERE organization_id=? AND customer_id=? AND idempotency_key=?').get(p.organizationId,p.customerId,key);
      if(prior){if(prior.request_sha256!==digest)throw new Error('IDEMPOTENCY_KEY_REUSED');return this._caseDetailsById(p.organizationId,prior.id,p.customerId);}
      if(request.siteId&&!this.db.prepare('SELECT id FROM sites WHERE id=? AND organization_id=? AND customer_id=?').get(request.siteId,p.organizationId,p.customerId))throw new Error('CASE_SITE_NOT_FOUND');
      if(request.workOrderId&&!this.db.prepare('SELECT id FROM work_orders WHERE id=? AND organization_id=? AND customer_id=?').get(request.workOrderId,p.organizationId,p.customerId))throw new Error('CASE_WORK_ORDER_NOT_FOUND');
      const id=makeId('case'),t=stamp(),number='CS-'+t.replace(/[-:.TZ]/g,'').slice(0,14)+'-'+id.slice(-6).toUpperCase();
      this.db.prepare("INSERT INTO sc_customer_cases (id,organization_id,case_number,customer_id,site_id,work_order_id,subject,category,priority,status,description,idempotency_key,request_sha256,created_by_user_id,assigned_to,resolved_at,closed_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,'open',?,?,?,?,NULL,NULL,NULL,?,?)")
        .run(id,p.organizationId,number,p.customerId,request.siteId,request.workOrderId,subject,category,priority,description,key,digest,null,t,t);
      this.db.prepare('INSERT INTO sc_customer_case_messages (id,organization_id,case_id,customer_id,sender_type,sender_user_id,body,idempotency_key,payload_sha256,created_at) VALUES (?,?,?, ?,\'customer\',NULL,?,?,?,?)')
        .run(makeId('cmsg'),p.organizationId,id,p.customerId,description,'initial:'+key,digest,t);
      this.db.prepare('INSERT INTO activity_log (id,organization_id,actor_user_id,entity_type,entity_id,event_type,message,metadata_json,created_at) VALUES (?,?,NULL,?,?,?,?,?,?)')
        .run(makeId('act'),p.organizationId,'customer_case',id,'case_created',subject,JSON.stringify({caseNumber:number,customerId:p.customerId,category,priority}),t);
      return this._caseDetailsById(p.organizationId,id,p.customerId);
    });
  }

  addPortalCaseMessage(raw,caseId,d,idempotencyKey) {
    const p=this._portalScope(raw),key=text(idempotencyKey,200),bodyText=text(d.body,4000),digest=this._caseMessageHash({body:bodyText});
    return this._atomic(()=>{
      const record=this.db.prepare('SELECT * FROM sc_customer_cases WHERE id=? AND organization_id=? AND customer_id=?').get(caseId,p.organizationId,p.customerId);
      if(!record)throw new Error('CUSTOMER_CASE_NOT_FOUND');
      if(record.status==='closed')throw new Error('CUSTOMER_CASE_CLOSED');
      const prior=this.db.prepare('SELECT case_id,payload_sha256 FROM sc_customer_case_messages WHERE organization_id=? AND customer_id=? AND idempotency_key=?').get(p.organizationId,p.customerId,key);
      if(prior){if(prior.case_id!==caseId||prior.payload_sha256!==digest)throw new Error('IDEMPOTENCY_KEY_REUSED');return this._caseDetailsById(p.organizationId,caseId,p.customerId);}
      const t=stamp();
      this.db.prepare("INSERT INTO sc_customer_case_messages (id,organization_id,case_id,customer_id,sender_type,sender_user_id,body,idempotency_key,payload_sha256,created_at) VALUES (?,?,?,?, 'customer',NULL,?,?,?,?)")
        .run(makeId('cmsg'),p.organizationId,caseId,p.customerId,bodyText,key,digest,t);
      const nextStatus=['awaiting_customer','resolved'].includes(record.status)?'open':record.status;
      this.db.prepare('UPDATE sc_customer_cases SET status=?,updated_at=? WHERE id=? AND organization_id=?').run(nextStatus,t,caseId,p.organizationId);
      this.db.prepare('INSERT INTO activity_log (id,organization_id,actor_user_id,entity_type,entity_id,event_type,message,metadata_json,created_at) VALUES (?,?,NULL,?,?,?,?,?,?)')
        .run(makeId('act'),p.organizationId,'customer_case',caseId,'customer_case_message_added','Customer replied',JSON.stringify({senderType:'customer'}),t);
      return this._caseDetailsById(p.organizationId,caseId,p.customerId);
    });
  }

  listCustomerCases(ctx,filters={}) {
    requireRole(ctx.role,'read');
    const status=String(filters.status||'').trim();
    return this.db.prepare(`SELECT c.id,c.case_number,c.subject,c.category,c.priority,c.status,c.customer_id,cu.name customer_name,c.assigned_to,c.created_at,c.updated_at
      FROM sc_customer_cases c JOIN customers cu ON cu.id=c.customer_id AND cu.organization_id=c.organization_id
      WHERE c.organization_id=? AND (?='' OR c.status=?) ORDER BY CASE c.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,c.updated_at ASC LIMIT 200`).all(ctx.organizationId,status,status);
  }

  customerCaseDetails(ctx,caseId) {
    requireRole(ctx.role,'read');
    return this._caseDetailsById(ctx.organizationId,caseId);
  }

  replyCustomerCase(ctx,caseId,d,idempotencyKey) {
    requireRole(ctx.role,'write');
    const key=text(idempotencyKey,200),bodyText=text(d.body,4000),digest=this._caseMessageHash({body:bodyText});
    return this._atomic(()=>{
      const record=this.db.prepare('SELECT * FROM sc_customer_cases WHERE id=? AND organization_id=?').get(caseId,ctx.organizationId);
      if(!record)throw new Error('CUSTOMER_CASE_NOT_FOUND');
      if(record.status==='closed')throw new Error('CUSTOMER_CASE_CLOSED');
      const prior=this.db.prepare('SELECT payload_sha256 FROM sc_customer_case_messages WHERE organization_id=? AND case_id=? AND idempotency_key=?').get(ctx.organizationId,caseId,key);
      if(prior){if(prior.payload_sha256!==digest)throw new Error('IDEMPOTENCY_KEY_REUSED');return this._caseDetailsById(ctx.organizationId,caseId);}
      const t=stamp();
      this.db.prepare("INSERT INTO sc_customer_case_messages (id,organization_id,case_id,customer_id,sender_type,sender_user_id,body,idempotency_key,payload_sha256,created_at) VALUES (?,?,?,?,'staff',?,?,?,?,?)")
        .run(makeId('cmsg'),ctx.organizationId,caseId,record.customer_id,ctx.userId,bodyText,key,digest,t);
      this.db.prepare("UPDATE sc_customer_cases SET status='awaiting_customer',assigned_to=COALESCE(assigned_to,?),updated_at=? WHERE id=? AND organization_id=?").run(ctx.userId,t,caseId,ctx.organizationId);
      this.db.prepare('INSERT INTO activity_log (id,organization_id,actor_user_id,entity_type,entity_id,event_type,message,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
        .run(makeId('act'),ctx.organizationId,ctx.userId,'customer_case',caseId,'staff_case_reply','Support replied',JSON.stringify({senderType:'staff'}),t);
      return this._caseDetailsById(ctx.organizationId,caseId);
    });
  }

  transitionCustomerCase(ctx,caseId,d) {
    requireRole(ctx.role,'admin');
    const target=String(d.status||'');
    const allowed={open:['awaiting_customer','resolved','closed'],awaiting_customer:['open','resolved','closed'],resolved:['open','closed'],closed:[]};
    return this._atomic(()=>{
      const record=this.db.prepare('SELECT * FROM sc_customer_cases WHERE id=? AND organization_id=?').get(caseId,ctx.organizationId);
      if(!record)throw new Error('CUSTOMER_CASE_NOT_FOUND');
      if(!allowed[record.status]?.includes(target))throw new Error('INVALID_CUSTOMER_CASE_TRANSITION');
      const t=stamp();
      this.db.prepare('UPDATE sc_customer_cases SET status=?,resolved_at=?,closed_at=?,updated_at=? WHERE id=? AND organization_id=?')
        .run(target,target==='resolved'?t:record.resolved_at,target==='closed'?t:record.closed_at,t,caseId,ctx.organizationId);
      this.db.prepare('INSERT INTO activity_log (id,organization_id,actor_user_id,entity_type,entity_id,event_type,message,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
        .run(makeId('act'),ctx.organizationId,ctx.userId,'customer_case',caseId,'case_status_changed','Case status changed to '+target,JSON.stringify({from:record.status,to:target}),t);
      return this._caseDetailsById(ctx.organizationId,caseId);
    });
  }

  _cycleCountPhysicalRows(ctx,itemId,warehouseId) {
    return this.db.prepare(`SELECT bin_id,lot_id,COALESCE(SUM(quantity_delta),0) quantity
      FROM sc_inventory_ledger
      WHERE organization_id=? AND item_id=? AND warehouse_id=?
        AND entry_type IN ('receipt','adjustment','transfer_in','transfer_out','consumption')
      GROUP BY bin_id,lot_id ORDER BY COALESCE(bin_id,''),COALESCE(lot_id,'')`)
      .all(ctx.organizationId,itemId,warehouseId);
  }

  _cycleCountSnapshotMatches(ctx,itemId,warehouseId,balances,rows) {
    const balanceMap=new Map(balances.map(row=>[row.bin_id||'',Number(row.on_hand)]));
    const ledgerMap=new Map();
    for(const row of rows) {
      const key=row.bin_id||'';
      ledgerMap.set(key,(ledgerMap.get(key)||0)+Number(row.quantity));
    }
    const keys=new Set([...balanceMap.keys(),...ledgerMap.keys()]);
    for(const key of keys) {
      if(Math.abs((balanceMap.get(key)||0)-(ledgerMap.get(key)||0))>0.000001) return false;
    }
    return true;
  }

  listCycleCounts(ctx) {
    const warehouses=this._authorizedWarehouses(ctx).map(w=>w.id);
    if(!warehouses.length) return [];
    return this.db.prepare(`SELECT c.*,w.warehouse_code,w.name warehouse_name,i.sku,i.name item_name,
      i.track_lot,i.track_serial,
      (SELECT COUNT(*) FROM sc_cycle_count_lines l WHERE l.organization_id=c.organization_id AND l.count_id=c.id) line_count,
      (SELECT COUNT(*) FROM sc_cycle_count_lines l WHERE l.organization_id=c.organization_id AND l.count_id=c.id AND l.counted_quantity IS NOT NULL) counted_line_count
      FROM sc_cycle_counts c
      JOIN sc_warehouses w ON w.id=c.warehouse_id AND w.organization_id=c.organization_id
      JOIN sc_items i ON i.id=c.item_id AND i.organization_id=c.organization_id
      WHERE c.organization_id=? AND c.warehouse_id IN (${warehouses.map(()=>'?').join(',')})
      ORDER BY c.created_at DESC LIMIT 200`).all(ctx.organizationId,...warehouses);
  }

  cycleCountDetails(ctx,countId) {
    const count=this.db.prepare(`SELECT c.*,w.warehouse_code,w.name warehouse_name,i.sku,i.name item_name,
      i.track_lot,i.track_serial
      FROM sc_cycle_counts c
      JOIN sc_warehouses w ON w.id=c.warehouse_id AND w.organization_id=c.organization_id
      JOIN sc_items i ON i.id=c.item_id AND i.organization_id=c.organization_id
      WHERE c.id=? AND c.organization_id=?`).get(countId,ctx.organizationId);
    if(!count) throw new Error('CYCLE_COUNT_NOT_FOUND');
    this._warehouse(ctx,count.warehouse_id);
    this._item(ctx,count.item_id);
    count.lines=this.db.prepare(`SELECT l.*,b.bin_code,lot.lot_code,lot.serial_number
      FROM sc_cycle_count_lines l
      LEFT JOIN sc_bins b ON b.id=l.bin_id AND b.organization_id=l.organization_id
      LEFT JOIN sc_item_lots lot ON lot.id=l.lot_id AND lot.organization_id=l.organization_id
      WHERE l.organization_id=? AND l.count_id=?
      ORDER BY COALESCE(b.bin_code,''),COALESCE(lot.lot_code,''),COALESCE(lot.serial_number,''),l.id`).all(ctx.organizationId,countId);
    return count;
  }

  createCycleCount(ctx,d) {
    requireRole(ctx.role,'write');
    return this._atomic(()=>{
      const warehouse=this._warehouse(ctx,d.warehouseId),item=this._item(ctx,d.itemId);
      if(item.sector_code!==warehouse.sector_code) throw new Error('WAREHOUSE_ITEM_SECTOR_MISMATCH');
      if(d.binId) throw new Error('CYCLE_COUNT_BIN_SCOPE_UNSUPPORTED');
      const t=stamp(),id=makeId('cc'),number='CC-'+t.replace(/[-:.TZ]/g,'').slice(0,14)+'-'+id.slice(-6).toUpperCase();
      this.db.prepare("INSERT INTO sc_cycle_counts (id,organization_id,count_number,warehouse_id,item_id,status,note,created_by,approved_by,submitted_at,approved_at,created_at,updated_at) VALUES (?,?,?,?,?,'draft',?,?,NULL,NULL,NULL,?,?)")
        .run(id,ctx.organizationId,number,warehouse.id,item.id,String(d.note||'').slice(0,500),ctx.userId,t,t);
      const balances=this.db.prepare("SELECT bin_id,on_hand FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=? ORDER BY COALESCE(bin_id,'')")
        .all(ctx.organizationId,item.id,warehouse.id);
      const tracked=Boolean(Number(item.track_lot)||Number(item.track_serial));
      if(tracked) {
        const rows=this._cycleCountPhysicalRows(ctx,item.id,warehouse.id);
        if(!this._cycleCountSnapshotMatches(ctx,item.id,warehouse.id,balances,rows))
          throw new Error('CYCLE_COUNT_TRACKED_LEDGER_RECONCILIATION_REQUIRED');
        if(rows.some(row=>!row.lot_id&&Math.abs(Number(row.quantity))>0.000001))
          throw new Error('CYCLE_COUNT_TRACKED_LOT_DETAIL_MISSING');
        const lotTotals=new Map();
        for(const row of rows) {
          const quantity=Number(row.quantity);
          if(quantity < -0.000001) throw new Error('CYCLE_COUNT_TRACKED_LEDGER_NEGATIVE');
          if(!row.lot_id||quantity<=0.000001) continue;
          lotTotals.set(row.lot_id,(lotTotals.get(row.lot_id)||0)+quantity);
          const lot=this.db.prepare('SELECT lot_code,serial_number FROM sc_item_lots WHERE id=? AND organization_id=? AND item_id=?')
            .get(row.lot_id,ctx.organizationId,item.id);
          if(!lot) throw new Error('CYCLE_COUNT_TRACKED_LOT_NOT_FOUND');
          if(Number(item.track_lot)&&!lot.lot_code) throw new Error('CYCLE_COUNT_LOT_CODE_REQUIRED');
          if(Number(item.track_serial)&&!lot.serial_number) throw new Error('CYCLE_COUNT_SERIAL_NUMBER_REQUIRED');
          if(Number(item.track_serial)&&Math.abs(quantity-1)>0.000001) throw new Error('CYCLE_COUNT_SERIAL_QUANTITY_INVALID');
          this.db.prepare("INSERT INTO sc_cycle_count_lines (id,organization_id,count_id,item_id,bin_id,lot_id,expected_quantity,counted_quantity,variance,note,counted_by,counted_at) VALUES (?,?,?,?,?,?,?,NULL,NULL,'',NULL,NULL)")
            .run(makeId('ccl'),ctx.organizationId,id,item.id,row.bin_id||null,row.lot_id,quantity);
        }
        if(Number(item.track_serial)&&[...lotTotals.values()].some(quantity=>Math.abs(quantity-1)>0.000001))
          throw new Error('CYCLE_COUNT_SERIAL_QUANTITY_INVALID');
        const lineCount=this.db.prepare('SELECT COUNT(*) n FROM sc_cycle_count_lines WHERE organization_id=? AND count_id=?').get(ctx.organizationId,id).n;
        if(!Number(lineCount)) {
          const emptySlots=balances.length?balances:[{bin_id:null,on_hand:0}];
          for(const balance of emptySlots) this.db.prepare("INSERT INTO sc_cycle_count_lines (id,organization_id,count_id,item_id,bin_id,lot_id,expected_quantity,counted_quantity,variance,note,counted_by,counted_at) VALUES (?,?,?,?,?,NULL,0,NULL,NULL,'',NULL,NULL)")
            .run(makeId('ccl'),ctx.organizationId,id,item.id,balance.bin_id||null);
        }
      } else {
        const snapshots=balances.length?balances:[{bin_id:null,on_hand:0}];
        for(const balance of snapshots) this.db.prepare("INSERT INTO sc_cycle_count_lines (id,organization_id,count_id,item_id,bin_id,lot_id,expected_quantity,counted_quantity,variance,note,counted_by,counted_at) VALUES (?,?,?,?,?,NULL,?,NULL,NULL,'',NULL,NULL)")
          .run(makeId('ccl'),ctx.organizationId,id,item.id,balance.bin_id||null,Number(balance.on_hand));
      }
      return this.cycleCountDetails(ctx,id);
    });
  }

  addCycleCountLine(ctx,countId,d={}) {
    requireRole(ctx.role,'write');
    return this._atomic(()=>{
      const count=this.db.prepare('SELECT * FROM sc_cycle_counts WHERE id=? AND organization_id=?').get(countId,ctx.organizationId);
      if(!count) throw new Error('CYCLE_COUNT_NOT_FOUND');
      if(count.status!=='draft') throw new Error('CYCLE_COUNT_NOT_EDITABLE');
      const warehouse=this._warehouse(ctx,count.warehouse_id),item=this._item(ctx,count.item_id);
      if(item.sector_code!==warehouse.sector_code) throw new Error('WAREHOUSE_ITEM_SECTOR_MISMATCH');
      if(!Number(item.track_lot)&&!Number(item.track_serial)) throw new Error('CYCLE_COUNT_TRACKED_ITEM_REQUIRED');
      const bin=this._bin(ctx,d.binId,warehouse.id);
      const lotCode=String(d.lotCode||'').trim();
      const serialNumber=String(d.serialNumber||'').trim();
      if(lotCode.length>120||serialNumber.length>120) throw new Error('CYCLE_COUNT_LOT_IDENTITY_TOO_LONG');
      if(Number(item.track_lot)&&!lotCode) throw new Error('CYCLE_COUNT_LOT_CODE_REQUIRED');
      if(Number(item.track_serial)&&!serialNumber) throw new Error('CYCLE_COUNT_SERIAL_NUMBER_REQUIRED');
      const lot=this._resolveLot(ctx,item,{lotCode:lotCode||undefined,serialNumber:serialNumber||undefined,quantity:1});
      if(Number(item.track_lot)&&!lot?.lot_code) throw new Error('CYCLE_COUNT_LOT_CODE_REQUIRED');
      if(Number(item.track_serial)&&!lot?.serial_number) throw new Error('CYCLE_COUNT_SERIAL_NUMBER_REQUIRED');
      const prior=this.db.prepare('SELECT id FROM sc_cycle_count_lines WHERE organization_id=? AND count_id=? AND item_id=? AND lot_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?)')
        .get(ctx.organizationId,countId,item.id,lot.id,bin?.id||null,bin?.id||null);
      if(prior) throw new Error('CYCLE_COUNT_LINE_ALREADY_EXISTS');
      const balance=this.db.prepare(`SELECT COALESCE(SUM(quantity_delta),0) quantity FROM sc_inventory_ledger
        WHERE organization_id=? AND item_id=? AND warehouse_id=? AND lot_id=?
          AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?)
          AND entry_type IN ('receipt','adjustment','transfer_in','transfer_out','consumption')`)
        .get(ctx.organizationId,item.id,warehouse.id,lot.id,bin?.id||null,bin?.id||null);
      const rawExpected=Number(balance?.quantity||0);
      if(rawExpected < -0.000001) throw new Error('CYCLE_COUNT_TRACKED_LEDGER_NEGATIVE');
      const expected=Math.max(0,rawExpected);
      if(Number(item.track_serial)&&expected>0.000001&&Math.abs(expected-1)>0.000001)
        throw new Error('CYCLE_COUNT_SERIAL_QUANTITY_INVALID');
      this.db.prepare("INSERT INTO sc_cycle_count_lines (id,organization_id,count_id,item_id,bin_id,lot_id,expected_quantity,counted_quantity,variance,note,counted_by,counted_at) VALUES (?,?,?,?,?,?,?,NULL,NULL,'',NULL,NULL)")
        .run(makeId('ccl'),ctx.organizationId,countId,item.id,bin?.id||null,lot.id,expected);
      return this.cycleCountDetails(ctx,countId);
    });
  }

  recordCycleCountLine(ctx,countId,lineId,d) {
    requireRole(ctx.role,'write');
    return this._atomic(()=>{
      const count=this.db.prepare('SELECT * FROM sc_cycle_counts WHERE id=? AND organization_id=?').get(countId,ctx.organizationId);
      if(!count) throw new Error('CYCLE_COUNT_NOT_FOUND');
      if(count.status!=='draft') throw new Error('CYCLE_COUNT_NOT_EDITABLE');
      this._warehouse(ctx,count.warehouse_id);
      const item=this._item(ctx,count.item_id);
      const line=this.db.prepare('SELECT * FROM sc_cycle_count_lines WHERE id=? AND count_id=? AND organization_id=?').get(lineId,countId,ctx.organizationId);
      if(!line) throw new Error('CYCLE_COUNT_LINE_NOT_FOUND');
      const quantity=Number(d.countedQuantity);
      if(!Number.isFinite(quantity)||quantity<0) throw new Error('INVALID_COUNTED_QUANTITY');
      const tracked=Boolean(Number(item.track_lot)||Number(item.track_serial));
      if(tracked&&quantity>0&&!line.lot_id) throw new Error('CYCLE_COUNT_LOT_DETAIL_REQUIRED');
      if(!tracked&&line.lot_id) throw new Error('CYCLE_COUNT_UNEXPECTED_LOT_DETAIL');
      if(tracked&&line.lot_id) {
        const lot=this._resolveLot(ctx,item,{lotId:line.lot_id,quantity:Math.max(1,quantity),requireExisting:true});
        if(Number(item.track_lot)&&!lot.lot_code) throw new Error('CYCLE_COUNT_LOT_CODE_REQUIRED');
        if(Number(item.track_serial)&&(!lot.serial_number||(quantity!==0&&Math.abs(quantity-1)>0.000001)))
          throw new Error('CYCLE_COUNT_SERIAL_QUANTITY_INVALID');
      }
      const variance=quantity-Number(line.expected_quantity);
      this.db.prepare('UPDATE sc_cycle_count_lines SET counted_quantity=?,variance=?,note=?,counted_by=?,counted_at=? WHERE id=? AND count_id=? AND organization_id=?')
        .run(quantity,variance,String(d.note||'').slice(0,500),ctx.userId,stamp(),lineId,countId,ctx.organizationId);
      return this.cycleCountDetails(ctx,countId);
    });
  }

  submitCycleCount(ctx,countId) {
    requireRole(ctx.role,'write');
    return this._atomic(()=>{
      const count=this.db.prepare('SELECT * FROM sc_cycle_counts WHERE id=? AND organization_id=?').get(countId,ctx.organizationId);
      if(!count) throw new Error('CYCLE_COUNT_NOT_FOUND');
      this._warehouse(ctx,count.warehouse_id);
      if(count.status!=='draft') throw new Error('CYCLE_COUNT_NOT_DRAFT');
      const incomplete=this.db.prepare('SELECT COUNT(*) n FROM sc_cycle_count_lines WHERE organization_id=? AND count_id=? AND counted_quantity IS NULL').get(ctx.organizationId,countId).n;
      if(Number(incomplete)>0) throw new Error('CYCLE_COUNT_LINES_INCOMPLETE');
      const t=stamp();
      const changed=this.db.prepare("UPDATE sc_cycle_counts SET status='submitted',submitted_at=?,updated_at=? WHERE id=? AND organization_id=? AND status='draft'").run(t,t,countId,ctx.organizationId);
      if(changed.changes!==1) throw new Error('CYCLE_COUNT_STATE_CHANGED');
      return this.cycleCountDetails(ctx,countId);
    });
  }

  approveCycleCount(ctx,countId,d={}) {
    requireRole(ctx.role,'admin');
    return this._atomic(()=>{
      const count=this.db.prepare('SELECT * FROM sc_cycle_counts WHERE id=? AND organization_id=?').get(countId,ctx.organizationId);
      if(!count) throw new Error('CYCLE_COUNT_NOT_FOUND');
      this._warehouse(ctx,count.warehouse_id);
      if(count.status!=='submitted') throw new Error('CYCLE_COUNT_NOT_SUBMITTED');
      if(count.created_by===ctx.userId) throw new Error('CYCLE_COUNT_APPROVER_MUST_DIFFER');
      const item=this._item(ctx,count.item_id);
      const lines=this.db.prepare('SELECT * FROM sc_cycle_count_lines WHERE organization_id=? AND count_id=? ORDER BY id').all(ctx.organizationId,countId);
      if(!lines.length||lines.some(line=>line.counted_quantity===null)) throw new Error('CYCLE_COUNT_LINES_INCOMPLETE');
      const currentBalances=this.db.prepare("SELECT bin_id,on_hand FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=? ORDER BY COALESCE(bin_id,'')")
        .all(ctx.organizationId,count.item_id,count.warehouse_id);
      let sameSnapshot;
      if(Number(item.track_lot)||Number(item.track_serial)) {
        const currentRows=this._cycleCountPhysicalRows(ctx,item.id,count.warehouse_id);
        const currentLots=new Map();
        for(const row of currentRows) {
          const quantity=Number(row.quantity);
          if(quantity < -0.000001) { sameSnapshot=false; break; }
          if(!row.lot_id&&Math.abs(quantity)>0.000001) { sameSnapshot=false; break; }
          if(row.lot_id&&quantity>0.000001) currentLots.set((row.bin_id||'')+'|'+row.lot_id,quantity);
        }
        const expectedLots=new Map(lines.filter(line=>line.lot_id&&Number(line.expected_quantity)>0.000001)
          .map(line=>[(line.bin_id||'')+'|'+line.lot_id,Number(line.expected_quantity)]));
        sameSnapshot=sameSnapshot!==false&&this._cycleCountSnapshotMatches(ctx,item.id,count.warehouse_id,currentBalances,currentRows)
          &&currentLots.size===expectedLots.size
          &&[...expectedLots].every(([key,value])=>Math.abs((currentLots.get(key)??NaN)-value)<0.000001);
        if(Number(item.track_serial)) {
          const totals=new Map();
          for(const [key,value] of currentLots) {
            const lotId=key.slice(key.indexOf('|')+1);
            totals.set(lotId,(totals.get(lotId)||0)+value);
          }
          if([...totals.values()].some(value=>Math.abs(value-1)>0.000001)) sameSnapshot=false;
        }
      } else {
        sameSnapshot=(currentBalances.length===0&&lines.length===1&&lines[0].bin_id===null&&Number(lines[0].expected_quantity)===0)||(currentBalances.length===lines.length&&lines.every(line=>{
          const current=currentBalances.find(row=>(row.bin_id||null)===(line.bin_id||null));
          return current&&Math.abs(Number(current.on_hand)-Number(line.expected_quantity))<0.000001;
        }));
      }
      if(!sameSnapshot) throw new Error('CYCLE_COUNT_STOCK_CHANGED_RECOUNT_REQUIRED');
      for(const line of lines) {
        const variance=Number(line.counted_quantity)-Number(line.expected_quantity);
        if(variance===0) continue;
        if((Number(item.track_lot)||Number(item.track_serial))&&!line.lot_id)
          throw new Error('CYCLE_COUNT_LOT_DETAIL_REQUIRED');
        this.adjustStock(ctx,{itemId:line.item_id,warehouseId:count.warehouse_id,binId:line.bin_id,lotId:line.lot_id||undefined,quantityDelta:variance,reason:'Approved cycle count '+count.count_number+': '+String(d.reason||'').slice(0,300)});
      }
      const t=stamp();
      const changed=this.db.prepare("UPDATE sc_cycle_counts SET status='approved',approved_by=?,approved_at=?,updated_at=? WHERE id=? AND organization_id=? AND status='submitted'").run(ctx.userId,t,t,countId,ctx.organizationId);
      if(changed.changes!==1) throw new Error('CYCLE_COUNT_STATE_CHANGED');
      return this.cycleCountDetails(ctx,countId);
    });
  }

  listStock(ctx) {
    const ids=this._authorizedWarehouses(ctx).map(w=>w.id);
    if(!ids.length) return [];
    const marks=ids.map(()=>'?').join(',');
    return this.db.prepare(`SELECT b.*,i.sku,i.name item_name,i.sector_code,w.warehouse_code,w.name warehouse_name,bin.bin_code FROM sc_stock_balances b JOIN sc_items i ON i.id=b.item_id AND i.organization_id=b.organization_id JOIN sc_warehouses w ON w.id=b.warehouse_id AND w.organization_id=b.organization_id LEFT JOIN sc_bins bin ON bin.id=b.bin_id AND bin.organization_id=b.organization_id WHERE b.organization_id=? AND b.warehouse_id IN (${marks}) AND i.sector_code=w.sector_code AND i.sector_binding_status='assigned' ORDER BY i.sku,w.name,bin.bin_code`).all(ctx.organizationId,...ids);
  }
  createPurchaseOrder(ctx,d) {
    return this._atomic(() => {
      const supplier=this.db.prepare("SELECT id,sector_code FROM sc_suppliers WHERE id=? AND organization_id=? AND status='active'").get(d.supplierId,ctx.organizationId);
    if(!supplier) throw this._tenantScopedNotFound(ctx,'supplier',d.supplierId,'SUPPLIER_NOT_FOUND');
    // Authorize the supplier's sector before validating PO lines or comparing
    // sector codes; otherwise a caller with access to another sector's item
    // could distinguish a supplier-sector mismatch from a missing grant.
    this._sector(ctx,supplier.sector_code);
    if(!Array.isArray(d.lines)||!d.lines.length||d.lines.length>100) throw new Error('INVALID_ORDER_LINES');
    const currency=String(d.currency||'USD').toUpperCase(),t=stamp(),id=makeId('po'),number=text(d.poNumber||('PO-'+Date.now()),60).toUpperCase();
    let subtotal=0,sectorCode=null; const prepared=[];
    for(const line of d.lines){
      const item=this._item(ctx,line.itemId); this._sector(ctx,item.sector_code);
      if(sectorCode && sectorCode!==item.sector_code) throw new Error('PURCHASE_ORDER_CROSS_SECTOR_FORBIDDEN');
      sectorCode=item.sector_code;
      const qty=positive(line.quantity),cost=nonnegative(line.unitCost);subtotal+=qty*cost;prepared.push({itemId:line.itemId,qty,cost});
    }
    if(!sectorCode || supplier.sector_code!==sectorCode) throw new Error('PURCHASE_ORDER_SUPPLIER_SECTOR_MISMATCH');
    this.db.prepare("INSERT INTO sc_purchase_orders (id,organization_id,po_number,supplier_id,status,currency,expected_delivery_at,notes,subtotal,created_by,approved_by,created_at,updated_at,sector_code) VALUES (?,?,?,?,'draft',?,?,?,?,?,NULL,?,?,?)")
      .run(id,ctx.organizationId,number,d.supplierId,currency,d.expectedDeliveryAt||null,String(d.notes||'').slice(0,4000),subtotal,ctx.userId,t,t,sectorCode);
    for(const line of prepared)this.db.prepare('INSERT INTO sc_purchase_order_lines (id,organization_id,purchase_order_id,item_id,quantity_ordered,quantity_received,unit_cost,currency,created_at) VALUES (?,?,?,?,?,0,?,?,?)').run(makeId('pol'),ctx.organizationId,id,line.itemId,line.qty,line.cost,currency,t);
      return this.db.prepare('SELECT * FROM sc_purchase_orders WHERE id=? AND organization_id=?').get(id,ctx.organizationId);
    });
  }
  listPurchaseOrders(ctx) {
    const sectors=this._authorizedSectorCodes(ctx); if(!sectors.length) return [];
    return this.db.prepare(`SELECT p.*,s.name supplier_name,(SELECT COUNT(*) FROM sc_purchase_order_lines l JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id AND i.sector_binding_status='assigned' AND i.sector_code=p.sector_code WHERE l.purchase_order_id=p.id AND l.organization_id=p.organization_id) line_count FROM sc_purchase_orders p JOIN sc_suppliers s ON s.id=p.supplier_id AND s.organization_id=p.organization_id AND s.sector_code=p.sector_code WHERE p.organization_id=? AND p.sector_code IN (${sectors.map(()=>'?').join(',')}) ORDER BY p.created_at DESC LIMIT 200`).all(ctx.organizationId,...sectors);
  }
  purchaseOrderDetails(ctx,poId) {
    const purchaseOrder=this.db.prepare('SELECT p.*,s.name supplier_name,s.supplier_code FROM sc_purchase_orders p JOIN sc_suppliers s ON s.id=p.supplier_id AND s.organization_id=p.organization_id AND s.sector_code=p.sector_code WHERE p.id=? AND p.organization_id=?').get(poId,ctx.organizationId);
    if(!purchaseOrder) throw this._tenantScopedNotFound(ctx,'purchase_order',poId,'PURCHASE_ORDER_NOT_FOUND');
    this._sector(ctx,purchaseOrder.sector_code);
    this._assertPurchaseOrderSector(ctx,purchaseOrder);
    const lines=this.db.prepare(`SELECT l.*,i.sku,i.name item_name,i.unit_code FROM sc_purchase_order_lines l JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id JOIN sc_purchase_orders p ON p.id=l.purchase_order_id AND p.organization_id=l.organization_id AND p.sector_code=i.sector_code WHERE l.purchase_order_id=? AND l.organization_id=? AND i.sector_binding_status='assigned' ORDER BY i.sku`).all(poId,ctx.organizationId);
    return {purchaseOrder,lines};
  }
  approvePurchaseOrder(ctx,poId) {
    if(!['owner','admin'].includes(ctx.role)) throw new Error('FORBIDDEN');
    const po=this.db.prepare('SELECT p.*,s.sector_code supplier_sector_code FROM sc_purchase_orders p JOIN sc_suppliers s ON s.id=p.supplier_id AND s.organization_id=p.organization_id AND s.sector_code=p.sector_code WHERE p.id=? AND p.organization_id=?').get(poId,ctx.organizationId);
    if(!po) throw this._tenantScopedNotFound(ctx,'purchase_order',poId,'PURCHASE_ORDER_NOT_FOUND');
    this._sector(ctx,po.sector_code);
    this._assertPurchaseOrderSector(ctx,po);
    if(!['draft','submitted'].includes(po.status)) throw new Error('PURCHASE_ORDER_NOT_APPROVABLE');
    this.db.prepare("UPDATE sc_purchase_orders SET status='approved',approved_by=?,updated_at=? WHERE id=? AND organization_id=?").run(ctx.userId,stamp(),poId,ctx.organizationId);
    return this.db.prepare('SELECT * FROM sc_purchase_orders WHERE id=? AND organization_id=?').get(poId,ctx.organizationId);
  }
  receivePurchaseOrder(ctx,poId,d) {
    return this._atomic(()=>{
      const po=this.db.prepare('SELECT p.*,s.sector_code supplier_sector_code FROM sc_purchase_orders p JOIN sc_suppliers s ON s.id=p.supplier_id AND s.organization_id=p.organization_id AND s.sector_code=p.sector_code WHERE p.id=? AND p.organization_id=?').get(poId,ctx.organizationId);
      if(!po) throw this._tenantScopedNotFound(ctx,'purchase_order',poId,'PURCHASE_ORDER_NOT_RECEIVABLE');
      if(!['approved','partially_received'].includes(po.status)) throw new Error('PURCHASE_ORDER_NOT_RECEIVABLE');
      this._sector(ctx,po.sector_code);
      this._assertPurchaseOrderSector(ctx,po);
      const warehouse=this._warehouse(ctx,d.warehouseId);
      if(warehouse.sector_code!==po.sector_code) throw new Error('PURCHASE_ORDER_WAREHOUSE_SECTOR_MISMATCH');
      if(!Array.isArray(d.lines)||!d.lines.length||d.lines.length>100) throw new Error('INVALID_RECEIPT_LINES');
      const t=stamp(),receiptId=makeId('grn'),receiptNo=text(d.receiptNumber||('GRN-'+Date.now()),60).toUpperCase();
      this.db.prepare("INSERT INTO sc_goods_receipts (id,organization_id,receipt_number,purchase_order_id,warehouse_id,status,received_by,created_at) VALUES (?,?,?,?,?,'posted',?,?)").run(receiptId,ctx.organizationId,receiptNo,poId,warehouse.id,ctx.userId,t);
      for(const line of d.lines){
        const poLine=this.db.prepare('SELECT * FROM sc_purchase_order_lines WHERE id=? AND purchase_order_id=? AND organization_id=?').get(line.poLineId,poId,ctx.organizationId);
        if(!poLine) throw this._tenantScopedNotFound(ctx,'purchase_order_line',line.poLineId,'PURCHASE_ORDER_LINE_NOT_FOUND');
        const qty=positive(line.quantity); if(qty>Number(poLine.quantity_ordered)-Number(poLine.quantity_received)) throw new Error('RECEIPT_EXCEEDS_ORDER');
        const bin=this._bin(ctx,line.binId,warehouse.id),item=this._item(ctx,poLine.item_id);
        if(item.sector_code!==po.sector_code||item.sector_code!==warehouse.sector_code) throw new Error('PURCHASE_ORDER_ITEM_SECTOR_MISMATCH');
        const lot=this._resolveLot(ctx,item,{...line,quantity:qty,supplierId:po.supplier_id,unitCost:poLine.unit_cost,currency:po.currency});
        if(item.track_lot&&(!lot||!lot.lot_code)) throw new Error('LOT_TRACKING_REQUIRED');
        if(item.track_serial&&(!lot||!lot.serial_number||qty!==1)) throw new Error('SERIAL_TRACKING_REQUIRED');
        if(item.track_serial&&lot&&this._lotPhysicalOnHand(ctx,item.id,lot.id)>0) throw new Error('SERIAL_ALREADY_IN_STOCK');
        const received=this.db.prepare('UPDATE sc_purchase_order_lines SET quantity_received=quantity_received+? WHERE id=? AND organization_id=? AND quantity_received+?<=quantity_ordered').run(qty,poLine.id,ctx.organizationId,qty);
        if(received.changes!==1) throw new Error('RECEIPT_EXCEEDS_ORDER');
        this.db.prepare('INSERT INTO sc_goods_receipt_lines (id,organization_id,receipt_id,po_line_id,item_id,bin_id,quantity,lot_code,serial_number,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(makeId('grl'),ctx.organizationId,receiptId,poLine.id,poLine.item_id,bin?.id||null,qty,lot?.lot_code||null,lot?.serial_number||null,t);
        const bal=this.db.prepare('SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?)').get(ctx.organizationId,poLine.item_id,warehouse.id,bin?.id||null,bin?.id||null);
        if(bal)this.db.prepare('UPDATE sc_stock_balances SET on_hand=on_hand+?,updated_at=? WHERE id=? AND organization_id=?').run(qty,t,bal.id,ctx.organizationId);
        else this.db.prepare('INSERT INTO sc_stock_balances (id,organization_id,item_id,warehouse_id,bin_id,on_hand,reserved,updated_at) VALUES (?,?,?,?,?,?,0,?)').run(makeId('bal'),ctx.organizationId,poLine.item_id,warehouse.id,bin?.id||null,qty,t);
        const updated=this.db.prepare('SELECT * FROM sc_stock_balances WHERE organization_id=? AND item_id=? AND warehouse_id=? AND ((bin_id IS NULL AND CAST(? AS TEXT) IS NULL) OR bin_id=?)').get(ctx.organizationId,poLine.item_id,warehouse.id,bin?.id||null,bin?.id||null);
        const movementId=makeId('mov');
        this.db.prepare('INSERT INTO sc_stock_movements (id,organization_id,item_id,warehouse_id,bin_id,movement_type,quantity_delta,balance_after,lot_code,serial_number,reference_type,reference_id,unit_cost,currency,reason,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(movementId,ctx.organizationId,poLine.item_id,warehouse.id,bin?.id||null,'receipt',qty,updated.on_hand,lot?.lot_code||null,lot?.serial_number||null,'purchase_order',poId,poLine.unit_cost,po.currency,'Purchase order goods receipt',ctx.userId,t);
        this._appendLedger(ctx,{itemId:poLine.item_id,warehouseId:warehouse.id,binId:bin?.id||null,lotId:lot?.id||null,entryType:'receipt',quantityDelta:qty,balanceAfter:Number(updated.on_hand),referenceType:'purchase_order',referenceId:poId,idempotencyKey:'movement:'+movementId,payload:{movementId,receiptId,poLineId:poLine.id}});
      }
      const pending=this.db.prepare('SELECT COUNT(*) n FROM sc_purchase_order_lines WHERE purchase_order_id=? AND organization_id=? AND quantity_received<quantity_ordered').get(poId,ctx.organizationId).n;
      this.db.prepare('UPDATE sc_purchase_orders SET status=?,updated_at=? WHERE id=? AND organization_id=?').run(pending?'partially_received':'received',t,poId,ctx.organizationId);
      return this.db.prepare('SELECT * FROM sc_goods_receipts WHERE id=? AND organization_id=?').get(receiptId,ctx.organizationId);
    });
  }
  marketplaceCatalog(ctx,filters={}) {
    const sectors=this._commerceSectorCodes(ctx);
    if(!sectors.length) return [];
    const params=[ctx.organizationId],where=['i.organization_id=?','i.active=1','i.published=1',"i.sector_binding_status='assigned'"];
    where.push('i.sector_code IN ('+sectors.map(()=>'?').join(',')+')');
    params.push(...sectors);
    if(filters.sectorCode){
      const requested=String(filters.sectorCode).trim().toLowerCase();
      if(!sectors.includes(requested)) return [];
      where.push('i.sector_code=?');params.push(requested);
    }
    if(filters.categoryCode){where.push('i.category_code=?');params.push(String(filters.categoryCode).toLowerCase());}
    if(filters.search){where.push('(LOWER(i.name) LIKE ? OR LOWER(i.sku) LIKE ?)');const q='%'+String(filters.search).toLowerCase().slice(0,80)+'%';params.push(q,q);}
    const warehouseIds=Array.isArray(ctx.allowedWarehouseIds)
      ? [...new Set(ctx.allowedWarehouseIds.map(value=>String(value||'').trim()).filter(Boolean))]
      : this._authorizedWarehouses(ctx).map(row=>row.id);
    const stockQuantity=warehouseIds.length
      ? `COALESCE((SELECT SUM(b.on_hand-b.reserved)
          FROM sc_stock_balances b
          JOIN sc_warehouses w ON w.id=b.warehouse_id AND w.organization_id=b.organization_id
          WHERE b.organization_id=i.organization_id AND b.item_id=i.id
            AND b.warehouse_id IN (${warehouseIds.map(()=>'?').join(',')})
            AND w.sector_code=i.sector_code AND w.site_id IS NOT NULL AND w.status='active'),0)`
      : '0';
    return this.db.prepare(`SELECT i.id,i.sku,i.name,i.description,i.sector_code,i.category_code,i.item_type,i.unit_code,i.currency,i.list_price,${stockQuantity} available_quantity FROM sc_items i WHERE ${where.join(' AND ')} ORDER BY i.name LIMIT 200`).all(...warehouseIds,...params);
  }
  _emitContractEvent(ctx,schemaFile,{aggregateType,aggregateId,data,causationId=null}){
    const fs=require('node:fs'),path=require('node:path');
    const schema=JSON.parse(fs.readFileSync(path.join(__dirname,'../contracts/events/v1',schemaFile),'utf8'));
    const dprops=schema.properties.data.properties||{};
    const required=schema.properties.data.required||[];
    const picked={};
    for(const k of required){
      let v=data[k];
      if(v===undefined||v===null||v==='') throw new Error('EVENT_CONTRACT_FIELD_MISSING:'+k);
      if(!Object.hasOwn(dprops,k)) throw new Error('EVENT_CONTRACT_FIELD_FORBIDDEN:'+k);
      const spec=dprops[k]||{};
      const types=Array.isArray(spec.type)?spec.type:[spec.type];
      if(types.includes('integer')) v=Math.round(Number(v));
      else if(types.includes('number')) v=Number(v);
      else if(types.includes('string')) v=String(v);
      if(Array.isArray(spec.enum)&&!spec.enum.includes(v)) throw new Error('EVENT_CONTRACT_ENUM_MISMATCH:'+k+'='+v);
      picked[k]=v;
    }
    const occurredAt=stamp();
    const envelope={eventId:makeId('evt'),eventType:schema.properties.eventType.const,schemaVersion:schema.properties.schemaVersion.const,occurredAt,tenantId:ctx.organizationId,aggregateId:String(aggregateId),correlationId:ctx.correlationId||('corr_'+aggregateId),causationId:causationId||null,producer:schema.properties.producer.const,data:picked};
    this.db.prepare('INSERT INTO integration_outbox (id,organization_id,event_key,event_type,aggregate_type,aggregate_id,actor_user_id,payload_json,status,attempts,last_error,created_at,updated_at,delivered_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(makeId('out'),ctx.organizationId,envelope.eventId,envelope.eventType,aggregateType,String(aggregateId),ctx.userId||null,JSON.stringify(envelope),'queued',0,null,occurredAt,occurredAt,null);
    return envelope.eventId;
  }
  createOrder(ctx,d,source='marketplace',customerId=null) {
    return this._atomic(()=>this._createOrderInner(ctx,d,source,customerId));
  }
  _createOrderInner(ctx,d,source='marketplace',customerId=null) {
    const cid=customerId||d.customerId; if(!cid||!this.db.prepare('SELECT id FROM customers WHERE id=? AND organization_id=? AND status=\'active\'').get(cid,ctx.organizationId)) throw new Error('CUSTOMER_NOT_FOUND');
    if(!Array.isArray(d.lines)||!d.lines.length||d.lines.length>50) throw new Error('INVALID_ORDER_LINES');
    const allowedSectorCodes=this._commerceSectorCodes(ctx);
    if(!allowedSectorCodes.length) throw this._forbidden();
    const currency=String(d.currency||'USD').toUpperCase(),prepared=[];let subtotal=0;
    for(const line of d.lines){
      const item=this.db.prepare("SELECT * FROM sc_items WHERE id=? AND organization_id=? AND active=1 AND published=1 AND sector_binding_status='assigned'").get(line.itemId,ctx.organizationId);
      if(!item) throw new Error('MARKETPLACE_ITEM_UNAVAILABLE');
      if(!allowedSectorCodes.includes(item.sector_code)){
        if(ctx.portalCustomerId) throw this._forbidden();
        this._sector(ctx,item.sector_code);
      }
      const qty=positive(line.quantity);
      if(source!=='admin' && line.supplierId) throw new Error('SUPPLIER_SELECTION_NOT_ALLOWED');
      let supplierId=null, price=Number(item.list_price);
      if(source==='admin' && line.supplierId) {
        const offer=this.db.prepare('SELECT * FROM sc_supplier_items WHERE organization_id=? AND item_id=? AND supplier_id=? AND active=1').get(ctx.organizationId,item.id,line.supplierId);
        if(!offer) throw new Error('SUPPLIER_OFFER_UNAVAILABLE');
        supplierId=offer.supplier_id;
        price=Number(offer.unit_price);
        if(qty<Number(offer.minimum_order_qty)) throw new Error('MINIMUM_ORDER_QUANTITY');
      }
      if(String(item.currency).toUpperCase()!==currency) throw new Error('ORDER_CURRENCY_MISMATCH');
      subtotal+=qty*price;prepared.push({item,qty,price,supplierId,currency:item.currency});
    }
    const tax=source==='admin'?nonnegative(d.tax??0):0,total=subtotal+tax,t=stamp(),id=makeId('ord'),number=text(d.orderNumber||('SO-'+Date.now()),60).toUpperCase();
    this.db.prepare('INSERT INTO sc_customer_orders (id,organization_id,order_number,customer_id,source,status,currency,subtotal,tax,total,requested_delivery_at,shipping_address_json,notes,created_by,created_at,updated_at) VALUES (?,?,?,?,?,\'submitted\',?,?,?,?,?,?,?,?,?,?)')
      .run(id,ctx.organizationId,number,cid,source,currency,subtotal,tax,total,d.requestedDeliveryAt||null,json(d.shippingAddress),String(d.notes||'').slice(0,2000),ctx.userId||null,t,t);
    for(const line of prepared)this.db.prepare('INSERT INTO sc_customer_order_lines (id,organization_id,order_id,item_id,supplier_id,quantity,unit_price,line_total,currency,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(makeId('ol'),ctx.organizationId,id,line.item.id,line.supplierId,line.qty,line.price,line.qty*line.price,line.currency,t);
    this.db.prepare('INSERT INTO sc_customer_order_events (id,organization_id,order_id,event_type,from_status,to_status,actor_type,actor_user_id,note,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(makeId('ordevt'),ctx.organizationId,id,'order_submitted',null,'submitted',source==='customer_portal'?'customer':'staff',ctx.userId||null,'Order submitted',json({source}),t);
    const ff=['delivery','pickup','service'];
    const requestedFulfillment=ff.includes(String(d.fulfillment||''))?String(d.fulfillment):'delivery';
    this._emitContractEvent(ctx,'commerce-order-submitted.v1.schema.json',{aggregateType:'customer_order',aggregateId:id,
      data:{orderId:id,customerReference:number,currency,totalAmount:Number(total.toFixed(2)),lineCount:prepared.length,requestedFulfillment}});
    return this.db.prepare('SELECT * FROM sc_customer_orders WHERE id=? AND organization_id=?').get(id,ctx.organizationId);
  }
  listOrders(ctx,customerId=null,allowedSectorCodes=null) {
    const sectors=allowedSectorCodes || this._commerceSectorCodes(ctx);
    if(!sectors.length) return [];
    const marks=sectors.map(()=>'?').join(',');
    const params=[ctx.organizationId,...sectors];
    const filter=customerId?' AND o.customer_id=?':'';
    if(customerId)params.push(customerId);
    return this.db.prepare(`SELECT o.*,c.name customer_name,(SELECT COUNT(*) FROM sc_customer_order_lines l WHERE l.order_id=o.id AND l.organization_id=o.organization_id) line_count
      FROM sc_customer_orders o
      JOIN customers c ON c.id=o.customer_id AND c.organization_id=o.organization_id
      WHERE o.organization_id=?
        AND EXISTS (SELECT 1 FROM sc_customer_order_lines l WHERE l.order_id=o.id AND l.organization_id=o.organization_id)
        AND NOT EXISTS (
          SELECT 1 FROM sc_customer_order_lines l
          LEFT JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id
          WHERE l.order_id=o.id AND l.organization_id=o.organization_id
            AND (i.id IS NULL OR i.sector_binding_status<>'assigned' OR i.sector_code NOT IN (${marks}))
        )${filter}
      ORDER BY o.created_at DESC LIMIT 200`).all(...params);
  }
  orderDetails(ctx,orderId,customerId=null,allowedSectorCodes=null) {
    const sectors=allowedSectorCodes || this._commerceSectorCodes(ctx);
    if(!sectors.length) throw new Error('ORDER_NOT_FOUND');
    const args=[orderId,ctx.organizationId];
    let ownerFilter='';
    if(customerId){ownerFilter=' AND o.customer_id=?';args.push(customerId);}
    const order=this.db.prepare('SELECT o.*,c.name customer_name FROM sc_customer_orders o JOIN customers c ON c.id=o.customer_id AND c.organization_id=o.organization_id WHERE o.id=? AND o.organization_id=?'+ownerFilter).get(...args);
    if(!order) throw new Error('ORDER_NOT_FOUND');
    const outsideScope=this.db.prepare(`SELECT 1
      FROM sc_customer_order_lines l
      LEFT JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id
      WHERE l.order_id=? AND l.organization_id=?
        AND (i.id IS NULL OR i.sector_binding_status<>'assigned' OR i.sector_code NOT IN (${sectors.map(()=>'?').join(',')}))
      LIMIT 1`).get(orderId,ctx.organizationId,...sectors);
    if(outsideScope) throw new Error('ORDER_NOT_FOUND');
    const lines=customerId
      ? this.db.prepare('SELECT l.id,l.item_id,l.quantity,l.unit_price,l.line_total,l.currency,i.sku,i.name item_name,i.item_type,i.unit_code FROM sc_customer_order_lines l JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id WHERE l.order_id=? AND l.organization_id=? ORDER BY i.sku').all(orderId,ctx.organizationId)
      : this.db.prepare('SELECT l.*,i.sku,i.name item_name,i.item_type,s.name supplier_name FROM sc_customer_order_lines l JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id LEFT JOIN sc_suppliers s ON s.id=l.supplier_id AND s.organization_id=l.organization_id WHERE l.order_id=? AND l.organization_id=? ORDER BY i.sku').all(orderId,ctx.organizationId);
    const shipment=this.db.prepare('SELECT carrier,tracking_number,tracking_url,shipment_status,shipped_at,delivered_at FROM sc_shipments WHERE order_id=? AND organization_id=?').get(orderId,ctx.organizationId)||null;
    const packages=this.db.prepare('SELECT id,package_number,weight_kg,dimensions_json,created_at FROM sc_customer_order_packages WHERE order_id=? AND organization_id=? ORDER BY created_at,id').all(orderId,ctx.organizationId);
    const cancellationRequests=this.db.prepare('SELECT id,status,reason,decision_reason,requested_at,reviewed_at FROM sc_customer_order_cancellation_requests WHERE organization_id=? AND order_id=? AND customer_id=? ORDER BY requested_at DESC').all(ctx.organizationId,orderId,customerId||order.customer_id);
    const reservations=customerId?[]:this.db.prepare(`SELECT r.id,r.item_id,r.warehouse_id,r.bin_id,r.lot_id,r.quantity,r.status,w.warehouse_code,b.bin_code,lot.lot_code,i.sku,i.name item_name,
      COALESCE((SELECT SUM(p.quantity) FROM sc_customer_order_picks p WHERE p.organization_id=r.organization_id AND p.reservation_id=r.id),0) picked_quantity
      FROM sc_stock_reservations r JOIN sc_items i ON i.id=r.item_id AND i.organization_id=r.organization_id
      JOIN sc_warehouses w ON w.id=r.warehouse_id AND w.organization_id=r.organization_id
      LEFT JOIN sc_bins b ON b.id=r.bin_id AND b.organization_id=r.organization_id
      LEFT JOIN sc_item_lots lot ON lot.id=r.lot_id AND lot.organization_id=r.organization_id
      WHERE r.organization_id=? AND r.reference_type='customer_order' AND r.reference_id=? ORDER BY r.id`).all(ctx.organizationId,orderId);

    for(const pack of packages) pack.lines=this.db.prepare('SELECT l.order_line_id,l.item_id,l.quantity,i.sku,i.name item_name FROM sc_customer_order_package_lines l JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id WHERE l.organization_id=? AND l.package_id=? ORDER BY i.sku').all(ctx.organizationId,pack.id);
    const events=customerId
      ? this.db.prepare('SELECT event_type,from_status,to_status,created_at FROM sc_customer_order_events WHERE order_id=? AND organization_id=? ORDER BY created_at').all(orderId,ctx.organizationId)
      : this.db.prepare('SELECT * FROM sc_customer_order_events WHERE order_id=? AND organization_id=? ORDER BY created_at').all(orderId,ctx.organizationId);
    return {order,lines,shipment,packages,reservations,cancellationRequests,events};
  }
  _orderRequiresShipment(orderId,organizationId) {
    const lines=this.db.prepare('SELECT DISTINCT i.item_type FROM sc_customer_order_lines l JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id WHERE l.order_id=? AND l.organization_id=?').all(orderId,organizationId);
    return lines.some(line=>!['service','digital'].includes(line.item_type));
  }

  _assertOrderPickingComplete(ctx,orderId) {
    if(!this._orderRequiresShipment(orderId,ctx.organizationId)) return;
    const done=this.db.prepare("SELECT id FROM sc_customer_order_events WHERE organization_id=? AND order_id=? AND event_type='picking_completed' LIMIT 1").get(ctx.organizationId,orderId);
    if(!done) throw new Error('PICKING_NOT_COMPLETE');
  }


  _assertOrderPackingComplete(ctx,orderId) {
    if(!this._orderRequiresShipment(orderId,ctx.organizationId)) return;
    const done=this.db.prepare("SELECT id FROM sc_customer_order_events WHERE organization_id=? AND order_id=? AND event_type='packing_completed' LIMIT 1").get(ctx.organizationId,orderId);
    if(!done) throw new Error('PACKING_NOT_COMPLETE');
    const expected=this.db.prepare(`SELECT l.id,l.quantity FROM sc_customer_order_lines l
      JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id
      WHERE l.organization_id=? AND l.order_id=? AND i.item_type NOT IN ('service','digital')`).all(ctx.organizationId,orderId);
    const valid=expected.length>0&&expected.every(line=>{
      const packed=Number(this.db.prepare('SELECT COALESCE(SUM(quantity),0) quantity FROM sc_customer_order_package_lines WHERE organization_id=? AND order_id=? AND order_line_id=?').get(ctx.organizationId,orderId,line.id)?.quantity||0);
      return Math.abs(packed-Number(line.quantity))<0.000001;
    });
    if(!valid) throw new Error('PACKING_QUANTITY_INCOMPLETE');
  }

  completeOrderPacking(ctx,orderId,d={}) {
    requireRole(ctx.role,'write');
    return this._atomic(()=>{
      this.orderDetails(ctx,orderId);
      const order=this.db.prepare('SELECT * FROM sc_customer_orders WHERE id=? AND organization_id=?').get(orderId,ctx.organizationId);
      if(!order)throw new Error('ORDER_NOT_FOUND');
      if(!['processing','ready_to_ship'].includes(order.status))throw new Error('INVALID_PACKING_STATE');
      this._assertOrderPickingComplete(ctx,orderId);
      const existing=this.db.prepare("SELECT id FROM sc_customer_order_events WHERE organization_id=? AND order_id=? AND event_type='packing_completed' LIMIT 1").get(ctx.organizationId,orderId);
      if(existing)return this.orderDetails(ctx,orderId);
      const packages=Array.isArray(d.packages)?d.packages:[];
      if(!packages.length||packages.length>50)throw new Error('INVALID_PACKAGE_COUNT');
      const expected=this.db.prepare(`SELECT l.id,l.item_id,l.quantity FROM sc_customer_order_lines l
        JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id
        WHERE l.organization_id=? AND l.order_id=? AND i.item_type NOT IN ('service','digital')`).all(ctx.organizationId,orderId);
      if(!expected.length)throw new Error('ORDER_REQUIRES_NO_PACKING');
      const packed=new Map(expected.map(line=>[line.id,0])),t=stamp(),packageIds=[];
      for(const pack of packages){
        const number=text(pack.packageNumber,80),weight=Number(pack.weightKg??0);
        if(!Number.isFinite(weight)||weight<0||weight>100000)throw new Error('INVALID_PACKAGE_WEIGHT');
        const dims=pack.dimensions||{};
        for(const key of ['lengthCm','widthCm','heightCm'])if(dims[key]!==undefined&&(!Number.isFinite(Number(dims[key]))||Number(dims[key])<=0||Number(dims[key])>100000))throw new Error('INVALID_PACKAGE_DIMENSIONS');
        if(!Array.isArray(pack.lines)||!pack.lines.length||pack.lines.length>100)throw new Error('PACKAGE_LINES_REQUIRED');
        const packageId=makeId('pkg');
        this.db.prepare('INSERT INTO sc_customer_order_packages (id,organization_id,order_id,package_number,weight_kg,dimensions_json,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)')
          .run(packageId,ctx.organizationId,orderId,number,weight,json(dims),ctx.userId,t);
        packageIds.push(packageId);
        for(const item of pack.lines){
          const lineId=String(item.orderLineId||''),qty=positive(item.quantity),line=expected.find(x=>x.id===lineId);
          if(!line)throw new Error('PACKAGE_ORDER_LINE_NOT_FOUND');
          packed.set(lineId,(packed.get(lineId)||0)+qty);
          if(packed.get(lineId)>Number(line.quantity)+0.000001)throw new Error('PACKED_QUANTITY_EXCEEDS_ORDER_LINE');
          this.db.prepare('INSERT INTO sc_customer_order_package_lines (id,organization_id,package_id,order_id,order_line_id,item_id,quantity,created_at) VALUES (?,?,?,?,?,?,?,?)')
            .run(makeId('pkgl'),ctx.organizationId,packageId,orderId,line.id,line.item_id,qty,t);
        }
      }
      if(expected.some(line=>Math.abs(Number(packed.get(line.id)||0)-Number(line.quantity))>0.000001))throw new Error('PACKING_QUANTITY_INCOMPLETE');
      const metadata={packageIds,packageCount:packageIds.length,packedLineCount:expected.length,correlationId:String(d.correlationId||orderId)};
      this.db.prepare('INSERT INTO sc_customer_order_events (id,organization_id,order_id,event_type,from_status,to_status,actor_type,actor_user_id,note,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .run(makeId('ordevt'),ctx.organizationId,orderId,'packing_completed',order.status,order.status,'staff',ctx.userId,String(d.note||'Packing completed').slice(0,500),json(metadata),t);
      return this.orderDetails(ctx,orderId);
    });
  }


  recordOrderPick(ctx,orderId,d={},idempotencyKey) {
    requireRole(ctx.role,'write');
    const key=text(idempotencyKey,200);
    if(!/^[A-Za-z0-9._:-]{8,255}$/.test(key))throw new Error('INVALID_IDEMPOTENCY_KEY');
    const lines=Array.isArray(d.lines)?d.lines:[];
    if(!lines.length||lines.length>100)throw new Error('INVALID_PICK_LINES');
    const request={lines:lines.map(line=>({reservationId:String(line.reservationId||''),quantity:Number(line.quantity)})).sort((a,b)=>a.reservationId.localeCompare(b.reservationId))};
    const digest=crypto.createHash('sha256').update(JSON.stringify(request)).digest('hex');
    return this._atomic(()=>{
      const order=this.db.prepare('SELECT * FROM sc_customer_orders WHERE id=? AND organization_id=?').get(orderId,ctx.organizationId);
      if(!order)throw new Error('ORDER_NOT_FOUND');
      if(!['accepted','processing'].includes(order.status))throw new Error('INVALID_PICKING_STATE');
      const prior=this.db.prepare('SELECT id,order_id,request_sha256 FROM sc_customer_order_pick_batches WHERE organization_id=? AND idempotency_key=?').get(ctx.organizationId,key);
      if(prior){if(prior.order_id!==orderId||prior.request_sha256!==digest)throw new Error('IDEMPOTENCY_KEY_REUSED');return this.orderDetails(ctx,orderId);}
      if(this.db.prepare("SELECT id FROM sc_customer_order_events WHERE organization_id=? AND order_id=? AND event_type='picking_completed' LIMIT 1").get(ctx.organizationId,orderId))throw new Error('PICKING_ALREADY_COMPLETED');
      const expected=this.db.prepare(`SELECT l.item_id,SUM(l.quantity) quantity
        FROM sc_customer_order_lines l JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id
        WHERE l.organization_id=? AND l.order_id=? AND i.item_type NOT IN ('service','digital')
        GROUP BY l.item_id`).all(ctx.organizationId,orderId);
      if(!expected.length)throw new Error('ORDER_REQUIRES_NO_PICKING');
      const batchId=makeId('pickbatch'),t=stamp();
      this.db.prepare('INSERT INTO sc_customer_order_pick_batches (id,organization_id,order_id,idempotency_key,request_sha256,picked_by,created_at) VALUES (?,?,?,?,?,?,?)')
        .run(batchId,ctx.organizationId,orderId,key,digest,ctx.userId,t);
      const itemTotals=new Map(expected.map(row=>[row.item_id,Number(row.quantity)]));
      for(const line of request.lines){
        const reservation=this.db.prepare(`SELECT * FROM sc_stock_reservations WHERE id=? AND organization_id=? AND reference_type='customer_order' AND reference_id=? AND status='active'`).get(line.reservationId,ctx.organizationId,orderId);
        if(!reservation)throw new Error('PICK_RESERVATION_NOT_ACTIVE');
        const qty=positive(line.quantity);
        const alreadyReservation=Number(this.db.prepare('SELECT COALESCE(SUM(quantity),0) quantity FROM sc_customer_order_picks WHERE organization_id=? AND reservation_id=?').get(ctx.organizationId,reservation.id).quantity);
        if(alreadyReservation+qty>Number(reservation.quantity)+0.000001)throw new Error('PICK_QUANTITY_EXCEEDS_RESERVATION');
        const alreadyItem=Number(this.db.prepare('SELECT COALESCE(SUM(quantity),0) quantity FROM sc_customer_order_picks WHERE organization_id=? AND order_id=? AND item_id=?').get(ctx.organizationId,orderId,reservation.item_id).quantity);
        const expectedQty=itemTotals.get(reservation.item_id);
        if(expectedQty===undefined||alreadyItem+qty>expectedQty+0.000001)throw new Error('PICK_QUANTITY_EXCEEDS_ORDER_LINE');
        this.db.prepare('INSERT INTO sc_customer_order_picks (id,organization_id,batch_id,order_id,reservation_id,item_id,quantity,picked_by,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(makeId('pick'),ctx.organizationId,batchId,orderId,reservation.id,reservation.item_id,qty,ctx.userId,t);
      }
      return this.orderDetails(ctx,orderId);
    });
  }

  completeOrderPicking(ctx,orderId,d={}) {
    requireRole(ctx.role,'write');
    return this._atomic(()=>{
      this.orderDetails(ctx,orderId);
      const order=this.db.prepare('SELECT * FROM sc_customer_orders WHERE id=? AND organization_id=?').get(orderId,ctx.organizationId);
      if(!order) throw new Error('ORDER_NOT_FOUND');
      if(!['accepted','processing','ready_to_ship'].includes(order.status)) throw new Error('INVALID_PICKING_STATE');
      const existing=this.db.prepare("SELECT id FROM sc_customer_order_events WHERE organization_id=? AND order_id=? AND event_type='picking_completed' LIMIT 1").get(ctx.organizationId,orderId);
      if(existing) return this.orderDetails(ctx,orderId);
      const t=stamp();
      if(this._orderRequiresShipment(orderId,ctx.organizationId)) {
        const reservations=this.db.prepare("SELECT id,item_id,quantity,warehouse_id,bin_id,lot_id FROM sc_stock_reservations WHERE organization_id=? AND reference_type='customer_order' AND reference_id=? AND status='active' ORDER BY id").all(ctx.organizationId,orderId);
        if(!reservations.length) throw new Error('PICKING_NO_ACTIVE_RESERVATIONS');
        const expected=this.db.prepare(`SELECT l.item_id,SUM(l.quantity) quantity
          FROM sc_customer_order_lines l JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id
          WHERE l.organization_id=? AND l.order_id=? AND i.item_type NOT IN ('service','digital') GROUP BY l.item_id`).all(ctx.organizationId,orderId);
        const picked=this.db.prepare('SELECT item_id,SUM(quantity) quantity FROM sc_customer_order_picks WHERE organization_id=? AND order_id=? GROUP BY item_id').all(ctx.organizationId,orderId);
        const pickedByItem=new Map(picked.map(row=>[row.item_id,Number(row.quantity)]));
        if(expected.some(row=>Math.abs(Number(row.quantity)-Number(pickedByItem.get(row.item_id)||0))>0.000001))throw new Error('PICKING_QUANTITY_INCOMPLETE');

        const meta={
          reservationIds:reservations.map(r=>r.id),
          lines:reservations.map(r=>({reservationId:r.id,itemId:r.item_id,quantity:Number(r.quantity),warehouseId:r.warehouse_id,binId:r.bin_id,lotId:r.lot_id})),
          correlationId:String(d.correlationId||orderId),
          note:String(d.note||'').slice(0,500)
        };
        this.db.prepare('INSERT INTO sc_customer_order_events (id,organization_id,order_id,event_type,from_status,to_status,actor_type,actor_user_id,note,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
          .run(makeId('ordevt'),ctx.organizationId,orderId,'picking_completed',order.status,order.status,'staff',ctx.userId,meta.note,json(meta),t);
      } else {
        this.db.prepare('INSERT INTO sc_customer_order_events (id,organization_id,order_id,event_type,from_status,to_status,actor_type,actor_user_id,note,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
          .run(makeId('ordevt'),ctx.organizationId,orderId,'picking_completed',order.status,order.status,'staff',ctx.userId,String(d.note||'digital_or_service').slice(0,500),json({correlationId:String(d.correlationId||orderId)}),t);
      }
      return this.orderDetails(ctx,orderId);
    });
  }

  _enqueueOrderShipped(ctx,order,shipmentMetadata,t) {
    const pickingEvent=this.db.prepare("SELECT metadata_json FROM sc_customer_order_events WHERE organization_id=? AND order_id=? AND event_type='picking_completed' ORDER BY created_at DESC, id DESC LIMIT 1").get(ctx.organizationId,order.id);
    let pickingMetadata={};
    try { pickingMetadata=JSON.parse(pickingEvent?.metadata_json||'{}'); } catch { pickingMetadata={}; }
    const correlationId=String(pickingMetadata.correlationId||order.id);
    const eventType='commerce.order.shipped.v1';
    const eventKey='commerce.order.shipped:'+order.id;
    const existing=this.db.prepare('SELECT id FROM integration_outbox WHERE organization_id=? AND event_key=? LIMIT 1').get(ctx.organizationId,eventKey);
    if(existing) return existing.id;
    const outboxId=makeId('out');
    const payload={
      schemaVersion:'commerce.order.shipped.v1',
      eventType,
      organizationId:ctx.organizationId,
      orderId:order.id,
      customerId:order.customer_id||null,
      status:'shipped',
      correlationId,
      shipment:shipmentMetadata||null,
      occurredAt:t
    };
    this.db.prepare("INSERT INTO integration_outbox (id,organization_id,event_key,event_type,aggregate_type,aggregate_id,actor_user_id,payload_json,status,attempts,last_error,created_at,updated_at,delivered_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .run(outboxId,ctx.organizationId,eventKey,eventType,'customer_order',order.id,ctx.userId,JSON.stringify(payload),'queued',0,null,t,t,null);
    this.db.prepare('INSERT INTO sc_customer_order_events (id,organization_id,order_id,event_type,from_status,to_status,actor_type,actor_user_id,note,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(makeId('ordevt'),ctx.organizationId,order.id,'shipment_notification_queued','ready_to_ship','shipped','system',ctx.userId,'shipment_outbox_queued',json({outboxId,eventType,correlationId}),t);
    return outboxId;
  }

  transitionOrder(ctx,orderId,d) {
    requireRole(ctx.role,'write');
    return this._atomic(()=>{
      // Authorize every order line before reserving, consuming, or exposing a transition.
      this.orderDetails(ctx,orderId);
      const order=this.db.prepare('SELECT * FROM sc_customer_orders WHERE id=? AND organization_id=?').get(orderId,ctx.organizationId);
      if(!order) throw new Error('ORDER_NOT_FOUND');
      const target=String(d.targetStatus||'');
      const lines=this.db.prepare('SELECT DISTINCT i.item_type FROM sc_customer_order_lines l JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id WHERE l.order_id=? AND l.organization_id=?').all(orderId,ctx.organizationId);
      const requiresShipment=lines.some(line=>!['service','digital'].includes(line.item_type));
      const allowed={submitted:['accepted','cancelled'],accepted:['processing','cancelled'],processing:['ready_to_ship','cancelled'],ready_to_ship:requiresShipment?['shipped']:['delivered'],shipped:['delivered'],delivered:[],cancelled:[]};
      if(!allowed[order.status]?.includes(target)) throw new Error('INVALID_ORDER_TRANSITION');
      if(target==='ready_to_ship' || target==='shipped') { this._assertOrderPickingComplete(ctx,orderId); this._assertOrderPackingComplete(ctx,orderId); }
      if(target==='accepted') this.reserveOrder(ctx,orderId);
      if(target==='cancelled') this.releaseOrderReservations(ctx,orderId);
      if(target==='shipped') this.consumeOrderReservations(ctx,orderId);
      const t=stamp(); let shipmentMetadata=null;
      if(target==='shipped') {
        const carrier=text(d.carrier,100),trackingNumber=text(d.trackingNumber,120); let trackingUrl=null;
        if(d.trackingUrl) {
          try { const u=new URL(String(d.trackingUrl)); if(u.protocol!=='https:'||u.username||u.password) throw new Error(); trackingUrl=u.toString(); }
          catch { throw new Error('INVALID_TRACKING_URL'); }
        }
        this.db.prepare('INSERT INTO sc_shipments (id,organization_id,order_id,carrier,tracking_number,tracking_url,shipment_status,shipped_at,delivered_at,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,\'in_transit\',?,NULL,?,?,?)')
          .run(makeId('ship'),ctx.organizationId,orderId,carrier,trackingNumber,trackingUrl,t,ctx.userId,t,t);
        shipmentMetadata={carrier,trackingNumber,trackingUrl};
        this._enqueueOrderShipped(ctx,order,shipmentMetadata,t);
      }
      if(target==='delivered'&&requiresShipment) {
        const updated=this.db.prepare("UPDATE sc_shipments SET shipment_status='delivered',delivered_at=?,updated_at=? WHERE order_id=? AND organization_id=? AND shipment_status='in_transit'").run(t,t,orderId,ctx.organizationId);
        if(updated.changes!==1) throw new Error('SHIPMENT_NOT_IN_TRANSIT');
      }
      const stateChange=this.db.prepare('UPDATE sc_customer_orders SET status=?,updated_at=? WHERE id=? AND organization_id=? AND status=?').run(target,t,orderId,ctx.organizationId,order.status);
      if(stateChange.changes!==1) throw new Error('ORDER_STATE_CHANGED');
      this.db.prepare('INSERT INTO sc_customer_order_events (id,organization_id,order_id,event_type,from_status,to_status,actor_type,actor_user_id,note,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .run(makeId('ordevt'),ctx.organizationId,orderId,'status_changed',order.status,target,'staff',ctx.userId,String(d.note||'').slice(0,500),json(shipmentMetadata||{}),t);
      return this.orderDetails(ctx,orderId);
    });
  }


  _assertOrderCancellationBeforePicking(ctx,orderId) {
    const picked=this.db.prepare("SELECT id FROM sc_customer_order_events WHERE organization_id=? AND order_id=? AND event_type='picking_completed' LIMIT 1").get(ctx.organizationId,orderId);
    const pickRows=Number(this.db.prepare('SELECT COUNT(*) n FROM sc_customer_order_picks WHERE organization_id=? AND order_id=?').get(ctx.organizationId,orderId).n);
    if(picked||pickRows>0)throw new Error('RETURN_AUTHORIZATION_REQUIRED');
  }



  storePortalDocument(raw,d={},key) {
    const p=this._portalScope(raw);
    return this.store.storePortalDocument({organizationId:p.organizationId,customerId:p.customerId,userId:null,role:'customer_portal'},d,key);
  }
  listPortalDocuments(raw) {
    const p=this._portalScope(raw);
    return this.store.listPortalDocuments({organizationId:p.organizationId,customerId:p.customerId,role:'customer_portal'});
  }
  portalDocument(raw,id) {
    const p=this._portalScope(raw);
    return this.store.getPortalDocument({organizationId:p.organizationId,customerId:p.customerId,role:'customer_portal'},id);
  }

  portalPreferences(raw) {
    const p=this._portalScope(raw);
    return this.db.prepare('SELECT in_app_enabled,email_enabled,sms_enabled,whatsapp_enabled,order_updates,service_updates,marketing_opt_in,updated_at FROM sc_customer_portal_preferences WHERE organization_id=? AND customer_id=?').get(p.organizationId,p.customerId)
      ||{in_app_enabled:1,email_enabled:0,sms_enabled:0,whatsapp_enabled:0,order_updates:1,service_updates:1,marketing_opt_in:0,updated_at:null};
  }
  updatePortalPreferences(raw,d={}) {
    const p=this._portalScope(raw),current=this.portalPreferences(raw);
    const fields=['in_app_enabled','email_enabled','sms_enabled','whatsapp_enabled','order_updates','service_updates','marketing_opt_in'];
    const next={};
    for(const field of fields){
      const value=d[field]===undefined?current[field]:d[field];
      if(![true,false,0,1].includes(value))throw new Error('INVALID_PORTAL_PREFERENCE');
      next[field]=value===true||value===1?1:0;
    }
    const t=stamp();
    this.db.prepare(`INSERT INTO sc_customer_portal_preferences (organization_id,customer_id,in_app_enabled,email_enabled,sms_enabled,whatsapp_enabled,order_updates,service_updates,marketing_opt_in,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(organization_id,customer_id) DO UPDATE SET in_app_enabled=excluded.in_app_enabled,email_enabled=excluded.email_enabled,sms_enabled=excluded.sms_enabled,whatsapp_enabled=excluded.whatsapp_enabled,order_updates=excluded.order_updates,service_updates=excluded.service_updates,marketing_opt_in=excluded.marketing_opt_in,updated_at=excluded.updated_at`)
      .run(p.organizationId,p.customerId,next.in_app_enabled,next.email_enabled,next.sms_enabled,next.whatsapp_enabled,next.order_updates,next.service_updates,next.marketing_opt_in,t);
    return this.portalPreferences(raw);
  }

  createPortalCancellationRequest(raw,orderId,d={},idempotencyKey) {
    const p=this._portalScope(raw),key=text(idempotencyKey,200),reason=text(d.reason,1000);
    if(!/^[A-Za-z0-9._:-]{8,255}$/.test(key))throw new Error('INVALID_IDEMPOTENCY_KEY');
    const digest=crypto.createHash('sha256').update(JSON.stringify({reason})).digest('hex');
    return this._atomic(()=>{
      const order=this.db.prepare('SELECT * FROM sc_customer_orders WHERE id=? AND organization_id=? AND customer_id=?').get(orderId,p.organizationId,p.customerId);
      if(!order)throw new Error('ORDER_NOT_FOUND');
      if(!['submitted','accepted','processing'].includes(order.status))throw new Error('ORDER_CANCELLATION_NOT_ALLOWED');
      this._assertOrderCancellationBeforePicking({organizationId:p.organizationId},orderId);
      if(order.invoice_id){
        const invoice=this.db.prepare('SELECT status,amount_paid FROM invoices WHERE id=? AND organization_id=? AND customer_id=?').get(order.invoice_id,p.organizationId,p.customerId);
        if(invoice&&Number(invoice.amount_paid)>0)throw new Error('REFUND_REQUIRED_BEFORE_CANCELLATION');
      }
      const prior=this.db.prepare('SELECT id,request_sha256 FROM sc_customer_order_cancellation_requests WHERE organization_id=? AND order_id=? AND customer_id=? AND idempotency_key=?').get(p.organizationId,orderId,p.customerId,key);
      if(prior){if(prior.request_sha256!==digest)throw new Error('IDEMPOTENCY_KEY_REUSED');return this._portalCancellationRequestById(p,prior.id);}
      const open=this.db.prepare("SELECT id FROM sc_customer_order_cancellation_requests WHERE organization_id=? AND order_id=? AND customer_id=? AND status='requested' LIMIT 1").get(p.organizationId,orderId,p.customerId);
      if(open)throw new Error('CANCELLATION_REQUEST_ALREADY_OPEN');
      const id=makeId('cancelreq'),t=stamp();
      this.db.prepare('INSERT INTO sc_customer_order_cancellation_requests (id,organization_id,order_id,customer_id,status,reason,decision_reason,idempotency_key,request_sha256,requested_at,reviewed_by,reviewed_at,created_at,updated_at) VALUES (?,?,?,?,\'requested\',?,?,?, ?,?,NULL,NULL,?,?)')
        .run(id,p.organizationId,orderId,p.customerId,reason,null,key,digest,t,t,t);
      this.db.prepare('INSERT INTO sc_customer_order_events (id,organization_id,order_id,event_type,from_status,to_status,actor_type,actor_user_id,note,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .run(makeId('ordevt'),p.organizationId,orderId,'cancellation_requested',order.status,order.status,'customer',null,reason,json({requestId:id}),t);
      return this._portalCancellationRequestById(p,id);
    });
  }

  _portalCancellationRequestById(p,id) {
    return this.db.prepare('SELECT id,order_id,status,reason,decision_reason,requested_at,reviewed_at FROM sc_customer_order_cancellation_requests WHERE id=? AND organization_id=? AND customer_id=?').get(id,p.organizationId,p.customerId)||null;
  }

  decideOrderCancellationRequest(ctx,requestId,d={}) {
    requireRole(ctx.role,'admin');
    const decision=String(d.decision||'');
    if(!['approved','rejected'].includes(decision))throw new Error('INVALID_CANCELLATION_DECISION');
    return this._atomic(()=>{
      const request=this.db.prepare('SELECT * FROM sc_customer_order_cancellation_requests WHERE id=? AND organization_id=?').get(requestId,ctx.organizationId);
      if(!request)throw new Error('CANCELLATION_REQUEST_NOT_FOUND');
      if(request.status!=='requested')throw new Error('CANCELLATION_REQUEST_ALREADY_DECIDED');
      const order=this.db.prepare('SELECT * FROM sc_customer_orders WHERE id=? AND organization_id=? AND customer_id=?').get(request.order_id,ctx.organizationId,request.customer_id);
      if(!order)throw new Error('ORDER_NOT_FOUND');
      if(decision==='approved'){
        if(!['submitted','accepted','processing'].includes(order.status))throw new Error('ORDER_CANCELLATION_NOT_ALLOWED');
        this._assertOrderCancellationBeforePicking(ctx,order.id);
        if(order.invoice_id){
          const invoice=this.db.prepare('SELECT status,amount_paid FROM invoices WHERE id=? AND organization_id=? AND customer_id=?').get(order.invoice_id,ctx.organizationId,request.customer_id);
          if(invoice&&Number(invoice.amount_paid)>0)throw new Error('REFUND_REQUIRED_BEFORE_CANCELLATION');
          if(invoice&&!['void','paid'].includes(invoice.status))this.store.updateInvoiceStatus(ctx,order.invoice_id,'void');
        }
        this.transitionOrder(ctx,order.id,{targetStatus:'cancelled',note:'Customer cancellation approved'});
      }
      const t=stamp(),note=String(d.reason||'').slice(0,1000);
      this.db.prepare('UPDATE sc_customer_order_cancellation_requests SET status=?,decision_reason=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE id=? AND organization_id=? AND status=\'requested\'')
        .run(decision,note||null,ctx.userId,t,t,requestId,ctx.organizationId);
      this.db.prepare('INSERT INTO sc_customer_order_events (id,organization_id,order_id,event_type,from_status,to_status,actor_type,actor_user_id,note,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .run(makeId('ordevt'),ctx.organizationId,order.id,'cancellation_'+decision,order.status,decision==='approved'?'cancelled':order.status,'staff',ctx.userId,note||('Cancellation '+decision),json({requestId}),t);
      return this.db.prepare('SELECT id,order_id,status,reason,decision_reason,requested_at,reviewed_at FROM sc_customer_order_cancellation_requests WHERE id=? AND organization_id=?').get(requestId,ctx.organizationId);
    });
  }

  createOrderInvoice(ctx,orderId,d={}) {
    requireRole(ctx.role,'write');
    return this._atomic(()=>{
      this.orderDetails(ctx,orderId);
      const order=this.db.prepare('SELECT * FROM sc_customer_orders WHERE id=? AND organization_id=?').get(orderId,ctx.organizationId);
      if(!order)throw new Error('ORDER_NOT_FOUND');
      if(order.invoice_id)return this.store.getInvoice(ctx,order.invoice_id);
      if(order.status==='cancelled')throw new Error('CANCELLED_ORDER_CANNOT_BE_INVOICED');
      if(order.status==='submitted')throw new Error('ORDER_NOT_ACCEPTED_FOR_INVOICE');
      const lines=this.db.prepare(`SELECT i.sku,i.name,l.quantity,l.unit_price
        FROM sc_customer_order_lines l JOIN sc_items i ON i.id=l.item_id AND i.organization_id=l.organization_id
        WHERE l.order_id=? AND l.organization_id=? ORDER BY l.id`).all(orderId,ctx.organizationId);
      if(!lines.length)throw new Error('ORDER_LINES_REQUIRED');
      const invoice=this.store.createInvoice(ctx,{customerId:order.customer_id,currency:order.currency,lines:lines.map(line=>({description:line.sku+' · '+line.name,quantity:Number(line.quantity),unitPrice:Number(line.unit_price)})),taxRate:Number(order.subtotal)>0?Number(order.tax)/Number(order.subtotal)*100:0,dueAt:d.dueAt||null,notes:'Commerce order '+order.order_number+(d.notes?' · '+String(d.notes).slice(0,500):'')});
      if(Math.abs(Number(invoice.total)-Number(order.total))>0.01)throw new Error('ORDER_INVOICE_TOTAL_MISMATCH');
      const issued=this.store.updateInvoiceStatus(ctx,invoice.id,'issued');
      const t=stamp();
      this.db.prepare('UPDATE sc_customer_orders SET invoice_id=?,updated_at=? WHERE id=? AND organization_id=? AND invoice_id IS NULL').run(invoice.id,t,orderId,ctx.organizationId);
      this.db.prepare('INSERT INTO sc_customer_order_events (id,organization_id,order_id,event_type,from_status,to_status,actor_type,actor_user_id,note,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .run(makeId('ordevt'),ctx.organizationId,orderId,'invoice_issued',order.status,order.status,'staff',ctx.userId,'Invoice '+issued.number+' issued',json({invoiceId:issued.id,invoiceNumber:issued.number,total:issued.total}),t);
      return issued;
    });
  }

  portalOrderDetails(raw,orderId) {
    const p=this._portalScope(raw);
    if(!p.sectorCodes.length) throw new Error('ORDER_NOT_FOUND');
    const details=this.orderDetails({organizationId:p.organizationId,portalCustomerId:p.customerId,allowedSectorCodes:p.sectorCodes},orderId,p.customerId,p.sectorCodes);
    details.notifications=this.db.prepare('SELECT id,event_type,title,body,correlation_id,created_at,read_at FROM sc_customer_portal_notifications WHERE organization_id=? AND customer_id=? AND order_id=? ORDER BY created_at DESC,id DESC LIMIT 50')
      .all(p.organizationId,p.customerId,orderId);
    if(details.order.invoice_id){
      const invoice=this.db.prepare('SELECT id,number,status,currency,total,amount_paid,due_at FROM invoices WHERE id=? AND organization_id=? AND customer_id=?').get(details.order.invoice_id,p.organizationId,p.customerId);
      if(invoice) invoice.lines=this.db.prepare('SELECT description,quantity,unit_price,line_total FROM invoice_lines WHERE invoice_id=? AND organization_id=? ORDER BY created_at,id').all(invoice.id,p.organizationId);
      details.invoice=invoice||null;
    }else details.invoice=null;
    return details;
  }
  portalCatalog(raw,filters={}) {
    const p=this._portalScope(raw);
    if(!p.sectorCodes.length) return [];
    return this.marketplaceCatalog({
      organizationId:p.organizationId,
      portalCustomerId:p.customerId,
      allowedSectorCodes:p.sectorCodes,
      allowedWarehouseIds:p.warehouseIds
    },filters);
  }
  createPortalOrder(raw,d,idempotencyKey=null) {
    const p=this._portalScope(raw);
    if(!p.sectorCodes.length) throw this._forbidden();
    if(!idempotencyKey) return this.createOrder({organizationId:p.organizationId,userId:null,portalCustomerId:p.customerId,allowedSectorCodes:p.sectorCodes},d,'customer_portal',p.customerId);
    const key=String(idempotencyKey).trim();
    if(!/^[A-Za-z0-9._:-]{8,255}$/.test(key)) throw new Error('INVALID_IDEMPOTENCY_KEY');
    const request={currency:String(d.currency||'USD').toUpperCase(),lines:(Array.isArray(d.lines)?d.lines:[]).map(line=>({itemId:String(line.itemId||''),quantity:Number(line.quantity)})),notes:String(d.notes||'').slice(0,2000),requestedDeliveryAt:d.requestedDeliveryAt||null,shippingAddress:d.shippingAddress||null,fulfillment:d.fulfillment||'delivery'};
    const digest=crypto.createHash('sha256').update(JSON.stringify(request)).digest('hex');
    return this._atomic(()=>{
      const prior=this.db.prepare('SELECT id,portal_request_sha256 FROM sc_customer_orders WHERE organization_id=? AND customer_id=? AND portal_idempotency_key=?').get(p.organizationId,p.customerId,key);
      if(prior){if(prior.portal_request_sha256!==digest)throw new Error('IDEMPOTENCY_KEY_REUSED');return this.db.prepare('SELECT * FROM sc_customer_orders WHERE id=? AND organization_id=?').get(prior.id,p.organizationId);}
      const order=this.createOrder({organizationId:p.organizationId,userId:null,portalCustomerId:p.customerId,allowedSectorCodes:p.sectorCodes},d,'customer_portal',p.customerId);
      const updated=this.db.prepare('UPDATE sc_customer_orders SET portal_idempotency_key=?,portal_request_sha256=? WHERE id=? AND organization_id=? AND portal_idempotency_key IS NULL').run(key,digest,order.id,p.organizationId);
      if(updated.changes!==1)throw new Error('ORDER_IDEMPOTENCY_STATE_CHANGED');
      return this.db.prepare('SELECT * FROM sc_customer_orders WHERE id=? AND organization_id=?').get(order.id,p.organizationId);
    });
  }
  portalOrders(raw) {
    const p=this._portalScope(raw);
    return this.listOrders({
      organizationId:p.organizationId,
      portalCustomerId:p.customerId,
      allowedSectorCodes:p.sectorCodes
    },p.customerId,p.sectorCodes);
  }
}

module.exports={EnterpriseSupplyChain};
