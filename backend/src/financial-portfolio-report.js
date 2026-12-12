'use strict';

const { requireRole } = require('./rbac');

function clean(value) {
  return String(value ?? '').trim();
}

function validDate(value, code, inclusiveEnd = false) {
  if (value == null || value === '') return null;
  const raw = String(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(code);
  if (inclusiveEnd && /^\\d{4}-\\d{2}-\\d{2}$/.test(raw)) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date.toISOString();
}use strict';

const { requireRole } = require('./rbac');

function clean(value) {
  return String(value ?? '').trim();
}

function validDate(value, code) {
  if (value == null || value === '') return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(code);
  if (/^\\d{4}-\\d{2}-\\d{2}$/.test(String(value))) {\n    if (code && value === filtersDateSentinel) return date.toISOString();\n  }\n  return date.toISOString();
}

function round(value) {
  return Number(value.toFixed(2));
}

function aggregate(rows, key, label) {
  const groups = new Map();
  for (const row of rows) {
    const id = row[key] || null;
    const name = row[label] || (id ? 'Unknown' : 'Unassigned');
    const groupKey = id || '__unassigned__';
    if (!groups.has(groupKey)) groups.set(groupKey, {
      id, name, workOrders: 0, financiallyComplete: 0,
      revenue: 0, totalCost: 0, margin: 0, incomplete: 0
    });
    const group = groups.get(groupKey);
    group.workOrders += 1;
    if (!row.complete) {
      group.incomplete += 1;
      continue;
    }
    group.financiallyComplete += 1;
    group.revenue += row.revenue;
    group.totalCost += row.totalCost;
    group.margin += row.margin;
  }
  return [...groups.values()].map(group => ({
    ...group,
    revenue: group.financiallyComplete ? round(group.revenue) : null,
    totalCost: group.financiallyComplete ? round(group.totalCost) : null,
    margin: group.financiallyComplete ? round(group.margin) : null,
    marginPercent: group.financiallyComplete && group.revenue !== 0
      ? round(group.margin / group.revenue * 100) : null
  })).sort((a, b) => (b.margin ?? -Infinity) - (a.margin ?? -Infinity));
}

function install(Store) {
  Store.prototype.financialPortfolioReport = function (ctx, filters = {}) {
    requireRole(ctx.role, 'read');
    const from = validDate(filters.from, 'INVALID_FINANCIAL_REPORT_DATE');
    const to = validDate(filters.to, 'INVALID_FINANCIAL_REPORT_DATE', true);
    if (from && to && from > to) throw new Error('INVALID_FINANCIAL_REPORT_RANGE');

    const where = ['w.organization_id=?'];
    const args = [ctx.organizationId];
    if (filters.customerId) { where.push('w.customer_id=?'); args.push(clean(filters.customerId)); }
    if (filters.siteId) { where.push('w.site_id=?'); args.push(clean(filters.siteId)); }
    if (filters.status) {
      const status = clean(filters.status);
      if (!['open', 'in_progress', 'blocked', 'completed', 'cancelled'].includes(status))
        throw new Error('INVALID_FINANCIAL_REPORT_STATUS');
      where.push('w.status=?'); args.push(status);
    }
    if (from) { where.push('w.created_at>=?'); args.push(from); }
    if (to) { where.push('w.created_at<=?'); args.push(to); }
    const limit = filters.limit == null ? 500 : Number(filters.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 2000)
      throw new Error('INVALID_FINANCIAL_REPORT_LIMIT');

    const records = this.db.prepare(
      `SELECT w.id,w.number,w.title,w.status,w.customer_id,c.name customer_name,
              w.site_id,s.name site_name,w.created_at,w.updated_at
       FROM work_orders w
       LEFT JOIN customers c ON c.id=w.customer_id AND c.organization_id=w.organization_id
       LEFT JOIN sites s ON s.id=w.site_id AND s.organization_id=w.organization_id
       WHERE ${where.join(' AND ')}
       ORDER BY w.created_at DESC,w.id
       LIMIT ?`
    ).all(...args, limit);

    const rows = records.map(record => ({
      ...record,
      ...this.workOrderValue(ctx, record.id)
    }));
    const complete = rows.filter(row => row.complete);
    const incomplete = rows.length - complete.length;
    const revenue = complete.reduce((sum, row) => sum + row.revenue, 0);
    const totalCost = complete.reduce((sum, row) => sum + row.totalCost, 0);
    const margin = revenue - totalCost;
    const settings = this.getFinancialSettings(ctx);

    return {
      schemaVersion: 'opscore.financial-portfolio-report.v1',
      currency: settings.currency,
      filters: { customerId: filters.customerId || null, siteId: filters.siteId || null,
        status: filters.status || null, from, to, limit },
      coverage: {
        workOrders: rows.length,
        financiallyComplete: complete.length,
        incomplete,
        completenessPercent: rows.length ? round(complete.length / rows.length * 100) : 0,
        truncatedAtLimit: rows.length === limit
      },
      totals: {
        revenue: complete.length ? round(revenue) : null,
        totalCost: complete.length ? round(totalCost) : null,
        margin: complete.length ? round(margin) : null,
        marginPercent: complete.length && revenue !== 0 ? round(margin / revenue * 100) : null
      },
      byCustomer: aggregate(rows, 'customer_id', 'customer_name'),
      bySite: aggregate(rows, 'site_id', 'site_name'),
      rows,
      provenance: {
        sourceTables: ['work_orders', 'work_order_financials', 'operational_financial_settings',
          'time_entries', 'work_order_parts', 'parts'],
        calculation: 'Uses persisted buyer-entered revenue, configured labor rate, stopped time entries, and consumed parts with known unit cost. Incomplete work orders are excluded from monetary totals and counted separately.',
        externalCostsIncluded: false,
        forecastIncluded: false
      },
      note: 'This is an operational contribution view, not a statutory accounting ledger. Travel, overhead, tax, depreciation, and unrecorded costs are not inferred.'
    };
  };
}

module.exports = { install };
