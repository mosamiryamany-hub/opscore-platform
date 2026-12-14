'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Store } = require('../src/store');
const { openDb } = require('../src/db');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-financial-portfolio-'));
  return { dir, db: openDb(path.join(dir, 'test.sqlite')) };
}
function close(f) {
  try { f.db.close(); } catch {}
  fs.rmSync(f.dir, { recursive: true, force: true });
}
function owner(store, email = 'owner@example.com') {
  store.bootstrap({ orgName: 'Portfolio', email, password: 'Strong-pass-2026' });
  return store.login(email, 'Strong-pass-2026');
}

test('financial portfolio report aggregates only complete persisted tenant financials', () => {
  const f = fixture(), store = new Store(f.db, { sessionTtlHours: 24 });
  try {
    const ctx = owner(store);
    const customer = store.createCustomer(ctx, { name: 'Acme' });
    const site = store.createSite(ctx, { customerId: customer.id, name: 'Plant A' });
    const complete = store.createWorkOrder(ctx, {
      title: 'Completed service', customerId: customer.id, siteId: site.id
    });
    const incomplete = store.createWorkOrder(ctx, {
      title: 'Unpriced service', customerId: customer.id, siteId: site.id
    });
    store.setFinancialSettings(ctx, { currency: 'USD', laborCostPerHour: 20 });
    store.setWorkOrderFinancials(ctx, complete.id, { laborHours: 2, revenue: 100 });
    store.setWorkOrderFinancials(ctx, incomplete.id, { revenue: 50 });

    const report = store.financialPortfolioReport(ctx, { customerId: customer.id });
    assert.equal(report.schemaVersion, 'opscore.financial-portfolio-report.v1');
    assert.equal(report.currency, 'USD');
    assert.equal(report.coverage.workOrders, 2);
    assert.equal(report.coverage.financiallyComplete, 1);
    assert.equal(report.coverage.incomplete, 1);
    assert.equal(report.totals.revenue, 100);
    assert.equal(report.totals.totalCost, 40);
    assert.equal(report.totals.margin, 60);
    assert.equal(report.totals.marginPercent, 60);
    assert.equal(report.byCustomer[0].name, 'Acme');
    assert.equal(report.bySite[0].name, 'Plant A');
    assert.equal(report.provenance.externalCostsIncluded, false);
    assert.equal(report.provenance.forecastIncluded, false);
    const today = new Date().toISOString().slice(0, 10);
    const sameDay = store.financialPortfolioReport(ctx, { from: today, to: today });
    assert.equal(sameDay.coverage.workOrders, 2, 'date-only end filter includes the full UTC day');
    assert.match(report.note, /not a statutory accounting ledger/);
  } finally { close(f); }
});


test('financial portfolio truncation is true only when an extra work order exists', () => {
  const f = fixture(), store = new Store(f.db, { sessionTtlHours: 24 });
  try {
    const ctx = owner(store);
    store.createWorkOrder(ctx, { title: 'First work order' });
    store.createWorkOrder(ctx, { title: 'Second work order' });

    const exactLimit = store.financialPortfolioReport(ctx, { limit: 2 });
    assert.equal(exactLimit.coverage.workOrders, 2);
    assert.equal(exactLimit.rows.length, 2);
    assert.equal(exactLimit.coverage.truncatedAtLimit, false,
      'exactly two matching rows must not be reported as truncated');

    store.createWorkOrder(ctx, { title: 'Third work order' });
    const truncated = store.financialPortfolioReport(ctx, { limit: 2 });
    assert.equal(truncated.coverage.workOrders, 2);
    assert.equal(truncated.rows.length, 2);
    assert.equal(truncated.coverage.truncatedAtLimit, true,
      'a third matching row beyond the requested limit must be reported as truncated');
  } finally { close(f); }
});


test('financial portfolio report is tenant scoped and validates filters', () => {
  const f = fixture(), store = new Store(f.db, { sessionTtlHours: 24 });
  try {
    const a = owner(store, 'a@example.com');
    const customer = store.createCustomer(a, { name: 'Private customer' });
    const workOrder = store.createWorkOrder(a, { title: 'Private work', customerId: customer.id });
    store.setFinancialSettings(a, { currency: 'EUR', laborCostPerHour: 10 });
    store.setWorkOrderFinancials(a, workOrder.id, { laborHours: 1, revenue: 30 });

    const otherOrg = 'org_portfolio_other', otherUser = 'usr_portfolio_other';
    const now = new Date().toISOString();
    f.db.prepare('INSERT INTO organizations VALUES (?,?,?)').run(otherOrg, 'Other', now);
    f.db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(otherUser, 'b@example.com',
      require('../src/security').hashPassword('Strong-pass-2026'), 'active', now);
    f.db.prepare('INSERT INTO memberships VALUES (?,?,?,?)').run(otherUser, otherOrg, 'owner', now);
    const b = store.login('b@example.com', 'Strong-pass-2026');
    const report = store.financialPortfolioReport(b);
    assert.equal(report.coverage.workOrders, 0);
    assert.equal(report.totals.revenue, null);
    assert.throws(() => store.financialPortfolioReport(a, { from: 'not-a-date' }),
      /INVALID_FINANCIAL_REPORT_DATE/);
    assert.throws(() => store.financialPortfolioReport(a, { from: '2026-02-30' }),
      /INVALID_FINANCIAL_REPORT_DATE/);
    assert.throws(() => store.financialPortfolioReport(a, { from: '2026-12-02', to: '2026-12-01' }),
      /INVALID_FINANCIAL_REPORT_RANGE/);
    assert.throws(() => store.financialPortfolioReport(a, { limit: 2001 }),
      /INVALID_FINANCIAL_REPORT_LIMIT/);
    assert.throws(() => store.financialPortfolioReport(a, { status: 'unknown' }),
      /INVALID_FINANCIAL_REPORT_STATUS/);
  } finally { close(f); }
});


test('financial portfolio is opt-in on the existing authenticated operations cockpit route', () => {
  const serverSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'server.js'), 'utf8');
  assert.match(serverSource, /url\.pathname === '\/api\/v1\/operations\/cockpit'/);
  assert.match(serverSource, /includeFinancialPortfolio/);
  assert.doesNotMatch(serverSource, /url\.pathname === '\/api\/v1\/financial-portfolio'/);
});
