'use strict';

/**
 * OpsCore Phase 3 — Unified World Model & Operational Intelligence
 *
 * Pure tenant-scoped projection over existing authoritative tables.
 * No parallel entity registry, no new migrations, no new HTTP routes.
 * Extends the Phase 1/2 world-model graph with operational state,
 * relationship expansion, event correlation, impact analysis, and
 * map-ready operational points for the Phase 2 projection adapter.
 */

const { requireRole } = require('./rbac');

const SCHEMA_VERSION = 'opscore.world-model.operational.v3';

const ENTITY_TYPES = Object.freeze([
  'tenant',
  'customer',
  'site',
  'facility',
  'warehouse',
  'store',
  'asset',
  'work_order',
  'order',
  'shipment',
  'technician',
  'appointment',
  'geofence',
  'risk',
  'event',
  'action',
  'evidence'
]);

const RELATIONSHIP_TYPES = Object.freeze([
  'site_for_customer',
  'asset_located_at_site',
  'work_order_for_customer',
  'work_order_at_site',
  'work_order_on_asset',
  'work_order_assigned_to_technician',
  'appointment_for_work_order',
  'appointment_assigned_to_technician',
  'warehouse_at_site',
  'order_for_customer',
  'shipment_fulfills_order',
  'event_affects_asset',
  'event_affects_work_order',
  'risk_impacts_site',
  'evidence_supports_work_order',
  'spatial_feature_of_entity'
]);

function clampLimit(raw, fallback = 100, max = 250) {
  const n = Number(raw);
  if (!Number.isInteger(n)) return fallback;
  return Math.min(max, Math.max(1, n));
}

function tableExists(db, name) {
  if (!db || !name) return false;
  try {
    if (db.engine === 'postgres') {
      const row = db.prepare(
        'SELECT to_regclass(?) AS reg'
      ).get(`public.${name}`);
      return Boolean(row && row.reg);
    }
    const row = db.prepare(
      "SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name=? LIMIT 1"
    ).get(name);
    return Boolean(row);
  } catch {
    return false;
  }
}

function safeAll(db, sql, params) {
  try {
    return db.prepare(sql).all(...params);
  } catch {
    return [];
  }
}

function worldNode(type, row, attributes = {}) {
  return {
    id: `${type}:${String(row.id)}`,
    type,
    sourceId: String(row.id),
    attributes
  };
}

function unifiedState({ status, observedAt, source, confidence = 1, version = 1, extras = {} }) {
  return {
    currentState: status == null || status === '' ? 'unknown' : String(status),
    lastObservedAt: observedAt || null,
    sourceOfTruth: source,
    confidence: Number.isFinite(Number(confidence)) ? Number(confidence) : 1,
    version: Number.isInteger(Number(version)) ? Number(version) : 1,
    ...extras
  };
}

function install(Store) {
  const p = Store.prototype;

  p.worldModelEntityCatalog = function worldModelEntityCatalog() {
    return {
      schemaVersion: SCHEMA_VERSION,
      entityTypes: ENTITY_TYPES.slice(),
      relationshipTypes: RELATIONSHIP_TYPES.slice(),
      projection: 'read-only-over-existing-domain-tables',
      migrations: 'none-required-for-phase3-projection'
    };
  };

  /**
   * Extended operational world-model graph (Phase 3).
   * Backward-compatible shape: { schemaVersion, organizationId, nodes, edges, truncated, counts }.
   */
  p.worldModelOperationalGraph = function worldModelOperationalGraph(ctx, opts = {}) {
    requireRole(ctx.role, 'read');
    const limit = clampLimit(opts.limit, 100, 250);
    const includeState = opts.includeState !== false;
    const nodes = [];
    const edges = [];
    const nodeSet = new Set();
    const edgeSet = new Set();
    let truncated = false;

    const fetch = (sql, params = [ctx.organizationId]) => {
      const rows = safeAll(this.db, sql, [...params, limit + 1]);
      if (rows.length > limit) truncated = true;
      return rows.slice(0, limit);
    };

    const addNode = (type, row, attributes, state) => {
      const node = worldNode(type, row, attributes);
      if (includeState && state) node.state = state;
      if (!nodeSet.has(node.id)) {
        nodeSet.add(node.id);
        nodes.push(node);
      }
      return node.id;
    };

    const addEdge = (type, from, to) => {
      if (!from || !to || !nodeSet.has(from) || !nodeSet.has(to)) return;
      const key = `${type}:${from}:${to}`;
      if (edgeSet.has(key)) return;
      edgeSet.add(key);
      edges.push({ id: key, type, from, to });
    };

    // Tenant node (synthetic, not a DB row registry)
    addNode(
      'tenant',
      { id: ctx.organizationId },
      { kind: 'organization' },
      unifiedState({
        status: 'active',
        observedAt: null,
        source: 'memberships',
        confidence: 1,
        version: 1
      })
    );

    const customers = fetch(
      'SELECT id,name,status,created_at,updated_at FROM customers WHERE organization_id=? ORDER BY id LIMIT ?'
    );
    const sites = fetch(
      'SELECT id,name,customer_id,latitude,longitude,created_at,updated_at FROM sites WHERE organization_id=? ORDER BY id LIMIT ?'
    );
    const assets = fetch(
      'SELECT id,name,asset_type,status,site_id,created_at,updated_at FROM assets WHERE organization_id=? ORDER BY id LIMIT ?'
    );
    const workOrders = fetch(
      'SELECT id,number,title,status,priority,customer_id,site_id,asset_id,assigned_to,created_at,updated_at FROM work_orders WHERE organization_id=? ORDER BY id LIMIT ?'
    );
    const users = fetch(
      `SELECT u.id, m.role
         FROM users u
         JOIN memberships m ON m.user_id=u.id
        WHERE m.organization_id=?
        ORDER BY u.id LIMIT ?`
    );
    const appointments = fetch(
      'SELECT id,work_order_id,technician_id,status,start_at,end_at,created_at,updated_at FROM appointments WHERE organization_id=? ORDER BY id LIMIT ?'
    );
    const geofences = fetch(
      'SELECT id,name,enabled,created_at,updated_at FROM geofences WHERE organization_id=? ORDER BY id LIMIT ?'
    );

    const customerIds = new Map(
      customers.map((r) => [
        r.id,
        addNode(
          'customer',
          r,
          { name: r.name, status: r.status },
          unifiedState({
            status: r.status,
            observedAt: r.updated_at || r.created_at,
            source: 'customers',
            version: 1
          })
        )
      ])
    );
    const siteIds = new Map(
      sites.map((r) => [
        r.id,
        addNode(
          'site',
          r,
          {
            name: r.name,
            hasCoordinates: r.latitude != null && r.longitude != null
          },
          unifiedState({
            status: 'active',
            observedAt: r.updated_at || r.created_at,
            source: 'sites',
            version: 1
          })
        )
      ])
    );
    const assetIds = new Map(
      assets.map((r) => [
        r.id,
        addNode(
          'asset',
          r,
          { name: r.name, assetType: r.asset_type, status: r.status },
          unifiedState({
            status: r.status,
            observedAt: r.updated_at || r.created_at,
            source: 'assets',
            version: 1
          })
        )
      ])
    );
    const workOrderIds = new Map(
      workOrders.map((r) => [
        r.id,
        addNode(
          'work_order',
          r,
          {
            number: r.number,
            title: r.title,
            status: r.status,
            priority: r.priority
          },
          unifiedState({
            status: r.status,
            observedAt: r.updated_at || r.created_at,
            source: 'work_orders',
            version: 1
          })
        )
      ])
    );
    const techIds = new Map(
      users.map((r) => [
        r.id,
        addNode(
          'technician',
          r,
          { role: r.role || null },
          unifiedState({
            status: 'active',
            observedAt: null,
            source: 'memberships',
            version: 1
          })
        )
      ])
    );
    const appointmentIds = new Map(
      appointments.map((r) => [
        r.id,
        addNode(
          'appointment',
          r,
          { status: r.status, startAt: r.start_at, endAt: r.end_at },
          unifiedState({
            status: r.status,
            observedAt: r.updated_at || r.created_at,
            source: 'appointments',
            version: 1
          })
        )
      ])
    );
    for (const r of geofences) {
      addNode(
        'geofence',
        r,
        { name: r.name, enabled: Boolean(r.enabled) },
        unifiedState({
          status: r.enabled ? 'enabled' : 'disabled',
          observedAt: r.updated_at || r.created_at,
          source: 'geofences',
          version: 1
        })
      );
    }

    for (const row of sites) {
      addEdge('site_for_customer', siteIds.get(row.id), customerIds.get(row.customer_id));
    }
    for (const row of assets) {
      addEdge('asset_located_at_site', assetIds.get(row.id), siteIds.get(row.site_id));
    }
    for (const row of workOrders) {
      const id = workOrderIds.get(row.id);
      addEdge('work_order_for_customer', id, customerIds.get(row.customer_id));
      addEdge('work_order_at_site', id, siteIds.get(row.site_id));
      addEdge('work_order_on_asset', id, assetIds.get(row.asset_id));
      addEdge('work_order_assigned_to_technician', id, techIds.get(row.assigned_to));
    }
    for (const row of appointments) {
      const id = appointmentIds.get(row.id);
      addEdge('appointment_for_work_order', id, workOrderIds.get(row.work_order_id));
      addEdge('appointment_assigned_to_technician', id, techIds.get(row.technician_id));
    }

    // Supply-chain warehouses / orders / shipments when tables exist
    if (tableExists(this.db, 'sc_warehouses')) {
      const warehouses = fetch(
        "SELECT id,name,warehouse_code,site_id,status,updated_at,created_at FROM sc_warehouses WHERE organization_id=? ORDER BY id LIMIT ?"
      );
      for (const row of warehouses) {
        const id = addNode(
          'warehouse',
          row,
          { name: row.name, code: row.warehouse_code, status: row.status },
          unifiedState({
            status: row.status,
            observedAt: row.updated_at || row.created_at,
            source: 'sc_warehouses',
            version: 1
          })
        );
        if (row.site_id) addEdge('warehouse_at_site', id, siteIds.get(row.site_id));
      }
    }

    if (tableExists(this.db, 'sc_customer_orders')) {
      const orders = fetch(
        'SELECT id,status,customer_id,updated_at,created_at FROM sc_customer_orders WHERE organization_id=? ORDER BY id LIMIT ?'
      );
      for (const row of orders) {
        const id = addNode(
          'order',
          row,
          { status: row.status },
          unifiedState({
            status: row.status,
            observedAt: row.updated_at || row.created_at,
            source: 'sc_customer_orders',
            version: 1
          })
        );
        if (row.customer_id) addEdge('order_for_customer', id, customerIds.get(row.customer_id));
      }
    }

    if (tableExists(this.db, 'sc_shipments')) {
      const shipments = fetch(
        'SELECT id,status,order_id,updated_at,created_at FROM sc_shipments WHERE organization_id=? ORDER BY id LIMIT ?'
      );
      for (const row of shipments) {
        const id = addNode(
          'shipment',
          row,
          { status: row.status },
          unifiedState({
            status: row.status,
            observedAt: row.updated_at || row.created_at,
            source: 'sc_shipments',
            version: 1
          })
        );
        if (row.order_id) {
          const orderNode = `order:${row.order_id}`;
          if (nodeSet.has(orderNode)) addEdge('shipment_fulfills_order', id, orderNode);
        }
      }
    }

    // Activity-derived events (correlation seeds, not a second event store)
    if (tableExists(this.db, 'activity_log')) {
      const events = fetch(
        `SELECT id,entity_type,entity_id,event_type,message,created_at
           FROM activity_log
          WHERE organization_id=?
          ORDER BY created_at DESC LIMIT ?`
      );
      for (const row of events) {
        const id = addNode(
          'event',
          row,
          {
            eventType: row.event_type,
            entityType: row.entity_type,
            message: String(row.message || '').slice(0, 160)
          },
          unifiedState({
            status: row.event_type || 'recorded',
            observedAt: row.created_at,
            source: 'activity_log',
            version: 1
          })
        );
        if (row.entity_type === 'asset' && row.entity_id) {
          addEdge('event_affects_asset', id, `asset:${row.entity_id}`);
        }
        if (row.entity_type === 'work_order' && row.entity_id) {
          addEdge('event_affects_work_order', id, `work_order:${row.entity_id}`);
        }
      }
    }

    const counts = nodes.reduce((acc, n) => {
      acc[n.type] = (acc[n.type] || 0) + 1;
      return acc;
    }, {});

    return {
      schemaVersion: SCHEMA_VERSION,
      organizationId: ctx.organizationId,
      nodes,
      edges,
      truncated,
      counts,
      relationshipTypes: RELATIONSHIP_TYPES.slice(),
      entityTypes: ENTITY_TYPES.slice()
    };
  };

  /**
   * Live operational state for one typed entity (source-of-truth row).
   */
  p.worldModelEntityState = function worldModelEntityState(ctx, { entityType, entityId } = {}) {
    requireRole(ctx.role, 'read');
    const type = String(entityType || '').trim().toLowerCase();
    const id = String(entityId || '').trim();
    if (!type || !id) {
      throw Object.assign(new Error('WORLD_MODEL_ENTITY_REF_REQUIRED'), { status: 422 });
    }
    if (!ENTITY_TYPES.includes(type) && type !== 'customer' && type !== 'user') {
      throw Object.assign(new Error('WORLD_MODEL_ENTITY_TYPE_UNSUPPORTED'), { status: 422 });
    }

    const org = ctx.organizationId;
    let row = null;
    let source = null;

    if (type === 'site') {
      row = this.db.prepare(
        'SELECT id,name,customer_id,latitude,longitude,updated_at,created_at FROM sites WHERE id=? AND organization_id=?'
      ).get(id, org);
      source = 'sites';
    } else if (type === 'asset') {
      row = this.db.prepare(
        'SELECT id,name,asset_type,status,site_id,updated_at,created_at FROM assets WHERE id=? AND organization_id=?'
      ).get(id, org);
      source = 'assets';
    } else if (type === 'work_order') {
      row = this.db.prepare(
        'SELECT id,number,title,status,priority,customer_id,site_id,asset_id,assigned_to,updated_at,created_at FROM work_orders WHERE id=? AND organization_id=?'
      ).get(id, org);
      source = 'work_orders';
    } else if (type === 'customer') {
      row = this.db.prepare(
        'SELECT id,name,status,updated_at,created_at FROM customers WHERE id=? AND organization_id=?'
      ).get(id, org);
      source = 'customers';
    } else if (type === 'appointment') {
      row = this.db.prepare(
        'SELECT id,work_order_id,technician_id,status,start_at,end_at,updated_at,created_at FROM appointments WHERE id=? AND organization_id=?'
      ).get(id, org);
      source = 'appointments';
    } else if (type === 'warehouse' && tableExists(this.db, 'sc_warehouses')) {
      row = this.db.prepare(
        'SELECT id,name,warehouse_code,site_id,status,updated_at,created_at FROM sc_warehouses WHERE id=? AND organization_id=?'
      ).get(id, org);
      source = 'sc_warehouses';
    } else if (type === 'order' && tableExists(this.db, 'sc_customer_orders')) {
      row = this.db.prepare(
        'SELECT id,status,customer_id,updated_at,created_at FROM sc_customer_orders WHERE id=? AND organization_id=?'
      ).get(id, org);
      source = 'sc_customer_orders';
    }

    if (!row) {
      throw Object.assign(new Error('WORLD_MODEL_ENTITY_NOT_FOUND'), { status: 404 });
    }

    const history = tableExists(this.db, 'activity_log')
      ? safeAll(
        this.db,
        `SELECT id,event_type,message,created_at
           FROM activity_log
          WHERE organization_id=? AND entity_type=? AND entity_id=?
          ORDER BY created_at DESC LIMIT 20`,
        [org, type === 'work_order' ? 'work_order' : type, id]
      )
      : [];

    return {
      schemaVersion: SCHEMA_VERSION,
      organizationId: org,
      entity: {
        id: `${type}:${id}`,
        type,
        sourceId: id,
        attributes: row
      },
      state: unifiedState({
        status: row.status || 'active',
        observedAt: row.updated_at || row.created_at || null,
        source,
        version: 1
      }),
      history: history.map((h) => ({
        id: h.id,
        eventType: h.event_type,
        message: String(h.message || '').slice(0, 160),
        at: h.created_at
      }))
    };
  };

  /**
   * Correlate recent operational events for a tenant without inventing causality.
   */
  p.worldModelCorrelateEvents = function worldModelCorrelateEvents(ctx, opts = {}) {
    requireRole(ctx.role, 'read');
    const limit = clampLimit(opts.limit, 50, 200);
    const org = ctx.organizationId;
    const activity = tableExists(this.db, 'activity_log')
      ? safeAll(
        this.db,
        `SELECT id,entity_type,entity_id,event_type,message,created_at
           FROM activity_log
          WHERE organization_id=?
          ORDER BY created_at DESC LIMIT ?`,
        [org, limit]
      )
      : [];
    const outbox = tableExists(this.db, 'integration_outbox')
      ? safeAll(
        this.db,
        `SELECT id,event_type,aggregate_type,aggregate_id,status,created_at,updated_at
           FROM integration_outbox
          WHERE organization_id=?
          ORDER BY created_at DESC LIMIT ?`,
        [org, limit]
      )
      : [];

    const byEntity = new Map();
    const push = (key, item) => {
      if (!byEntity.has(key)) byEntity.set(key, []);
      byEntity.get(key).push(item);
    };

    for (const row of activity) {
      const key = `${row.entity_type || 'unknown'}:${row.entity_id || 'none'}`;
      push(key, {
        channel: 'activity_log',
        id: row.id,
        eventType: row.event_type,
        at: row.created_at,
        message: String(row.message || '').slice(0, 160)
      });
    }
    for (const row of outbox) {
      const key = `${row.aggregate_type || 'unknown'}:${row.aggregate_id || 'none'}`;
      push(key, {
        channel: 'integration_outbox',
        id: row.id,
        eventType: row.event_type,
        status: row.status,
        at: row.created_at
      });
    }

    const clusters = [...byEntity.entries()]
      .filter(([, items]) => items.length > 0)
      .map(([entityKey, items]) => ({
        entityKey,
        count: items.length,
        channels: [...new Set(items.map((i) => i.channel))],
        latestAt: items.map((i) => i.at).filter(Boolean).sort((a, b) => String(a).localeCompare(String(b))).slice(-1)[0] || null,
        items: items.slice(0, 20)
      }))
      .sort((a, b) => b.count - a.count);

    return {
      schemaVersion: SCHEMA_VERSION,
      organizationId: org,
      semantics: 'Temporal co-occurrence clusters over activity_log and integration_outbox; not statistical causality.',
      activityCount: activity.length,
      outboxCount: outbox.length,
      clusters: clusters.slice(0, limit),
      idempotencyNote: 'Outbox rows remain the durable delivery log; this projection never rewrites them.'
    };
  };

  /**
   * Impact analysis: directed walk from a seed node across relationship edges.
   */
  p.worldModelImpactAnalysis = function worldModelImpactAnalysis(ctx, opts = {}) {
    requireRole(ctx.role, 'read');
    const seedType = String(opts.seedType || opts.entityType || '').trim().toLowerCase();
    const seedId = String(opts.seedId || opts.entityId || '').trim();
    if (!seedType || !seedId) {
      throw Object.assign(new Error('WORLD_MODEL_IMPACT_SEED_REQUIRED'), { status: 422 });
    }
    const depth = Math.min(6, Math.max(1, Number(opts.depth) || 3));
    const limit = clampLimit(opts.limit, 100, 250);
    const graph = this.worldModelOperationalGraph(ctx, { limit, includeState: true });
    const seed = `${seedType}:${seedId}`;
    if (!graph.nodes.some((n) => n.id === seed)) {
      throw Object.assign(new Error('WORLD_MODEL_IMPACT_SEED_NOT_FOUND'), { status: 404 });
    }

    const adjacency = new Map();
    for (const edge of graph.edges) {
      if (!adjacency.has(edge.from)) adjacency.set(edge.from, []);
      if (!adjacency.has(edge.to)) adjacency.set(edge.to, []);
      adjacency.get(edge.from).push({ peer: edge.to, type: edge.type, direction: 'out' });
      adjacency.get(edge.to).push({ peer: edge.from, type: edge.type, direction: 'in' });
    }

    const visited = new Map();
    const queue = [{ id: seed, depth: 0, via: null }];
    visited.set(seed, { depth: 0, via: null, edgeType: null });
    while (queue.length) {
      const current = queue.shift();
      if (current.depth >= depth) continue;
      for (const link of adjacency.get(current.id) || []) {
        if (visited.has(link.peer)) continue;
        visited.set(link.peer, {
          depth: current.depth + 1,
          via: current.id,
          edgeType: link.type,
          direction: link.direction
        });
        queue.push({ id: link.peer, depth: current.depth + 1 });
      }
    }

    const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
    const impacted = [...visited.entries()]
      .filter(([id]) => id !== seed)
      .map(([id, meta]) => ({
        id,
        type: nodeById.get(id)?.type || id.split(':')[0],
        depth: meta.depth,
        via: meta.via,
        edgeType: meta.edgeType,
        direction: meta.direction,
        state: nodeById.get(id)?.state || null,
        attributes: nodeById.get(id)?.attributes || null
      }))
      .sort((a, b) => a.depth - b.depth || a.id.localeCompare(b.id));

    return {
      schemaVersion: SCHEMA_VERSION,
      organizationId: ctx.organizationId,
      seed: { id: seed, type: seedType, sourceId: seedId },
      depth,
      impactedCount: impacted.length,
      impacted,
      truncated: graph.truncated,
      semantics: 'Deterministic graph walk over FK-derived edges; not a probabilistic risk model.'
    };
  };

  /**
   * Map bridge: operational points from world-model nodes that carry coordinates.
   * Output is shaped for Phase 2 projectOperationalCollection({ sites, workOrders, spatialFeatures }).
   */
  p.worldModelMapBridge = function worldModelMapBridge(ctx, opts = {}) {
    requireRole(ctx.role, 'read');
    const limit = clampLimit(opts.limit, 200, 1000);
    const org = ctx.organizationId;
    const sites = safeAll(
      this.db,
      `SELECT id,name,latitude,longitude
         FROM sites
        WHERE organization_id=? AND latitude IS NOT NULL AND longitude IS NOT NULL
        ORDER BY id LIMIT ?`,
      [org, limit]
    ).map((r) => ({
      id: r.id,
      name: r.name,
      latitude: r.latitude,
      longitude: r.longitude,
      status: 'active',
      entityType: 'site'
    }));

    const workOrders = safeAll(
      this.db,
      `SELECT w.id,w.number,w.title,w.status,w.priority,s.latitude,s.longitude
         FROM work_orders w
         JOIN sites s ON s.id=w.site_id AND s.organization_id=w.organization_id
        WHERE w.organization_id=? AND s.latitude IS NOT NULL AND s.longitude IS NOT NULL
        ORDER BY w.id LIMIT ?`,
      [org, limit]
    ).map((r) => ({
      id: r.id,
      number: r.number,
      title: r.title,
      status: r.status,
      priority: r.priority,
      latitude: r.latitude,
      longitude: r.longitude,
      entityType: 'work_order'
    }));

    const assets = safeAll(
      this.db,
      `SELECT a.id,a.name,a.status,a.asset_type,s.latitude,s.longitude
         FROM assets a
         JOIN sites s ON s.id=a.site_id AND s.organization_id=a.organization_id
        WHERE a.organization_id=? AND s.latitude IS NOT NULL AND s.longitude IS NOT NULL
        ORDER BY a.id LIMIT ?`,
      [org, limit]
    ).map((r) => ({
      id: r.id,
      name: r.name,
      status: r.status,
      kind: r.asset_type,
      latitude: r.latitude,
      longitude: r.longitude,
      entityType: 'asset'
    }));

    return {
      schemaVersion: SCHEMA_VERSION,
      organizationId: org,
      sites,
      assets,
      workOrders,
      counts: {
        sites: sites.length,
        assets: assets.length,
        workOrders: workOrders.length
      },
      note: 'Coordinate-bearing operational records for Phase 2 map projection; tenant filtered.'
    };
  };

  // Enhance legacy worldModelGraph when Phase 3 is installed: keep API, add operational fields optionally
  const prior = p.worldModelGraph;
  p.worldModelGraph = function worldModelGraph(ctx, opts = {}) {
    if (opts.phase === 3 || opts.operational === true || opts.includeState === true) {
      return this.worldModelOperationalGraph(ctx, opts);
    }
    if (typeof prior === 'function') {
      return prior.call(this, ctx, opts);
    }
    return this.worldModelOperationalGraph(ctx, opts);
  };

  return p;
}

module.exports = {
  install,
  SCHEMA_VERSION,
  ENTITY_TYPES,
  RELATIONSHIP_TYPES,
  tableExists,
  unifiedState
};
