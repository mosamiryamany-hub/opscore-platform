'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const web = path.join(__dirname, '..', 'web');
const read = name => fs.readFileSync(path.join(web, name), 'utf8');

test('customer portal owns order history and service workflows without embedding checkout', () => {
  const html = read('portal.html');
  const js = read('portal.js');
  assert.match(html, /Customer Service Portal/);
  assert.match(html, /workOrders/);
  assert.match(html, /appointments/);
  assert.match(html, /id="portalOrders"/);
  assert.match(html, /id="portalOrderDetails"/);
  assert.match(js, /data-view-order/);
  assert.match(js, /data-start-payment/);
  for (const id of ['catalogGrid', 'cartLines', 'placeOrder']) {
    assert.doesNotMatch(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /id="portalOrders"/);
  assert.match(html, /id="portalOrderDetails"/);
  assert.match(js, /\/api\/v1\/portal\/orders/);
  assert.match(js, /\/api\/v1\/portal\/overview/);
});

test('commerce store owns catalogue, basket and checkout; customer order management belongs to the portal', () => {
  const html = read('store.html');
  const js = read('store.js');
  for (const id of ['catalogGrid', 'cartLines', 'placeOrder']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(js, /\/api\/v1\/commerce\/store\/catalog/);
  assert.match(js, /\/api\/v1\/commerce\/store\/orders/);
  assert.doesNotMatch(js, /\/api\/v1\/portal\/store\//);
  assert.match(js, /Idempotency-Key/);
  assert.doesNotMatch(js, /portalOrders|portalOrderDetails|data-view-order|data-start-payment/);
  assert.match(html, /href="\/portal\.html#orders"/);
  assert.doesNotMatch(js, /\/api\/v1\/supply\//);
  assert.match(html, /Commerce Store|OPSCORE COMMERCE/);
  assert.doesNotMatch(html, /Inventory item|Stock adjustment|Inter-warehouse transfer|Cycle counts/i,
    'Store must not embed warehouse operations controls; cross-module navigation is allowed');
  const server = read('../src/server.js');
  const inventory = JSON.parse(fs.readFileSync(path.join(__dirname, '../docs/API_INVENTORY.json'), 'utf8'));
  for (const [method, route] of [['GET', '/api/v1/commerce/store/catalog'], ['POST', '/api/v1/commerce/store/orders']]) {
    const entry = inventory.routes.find(item => item.method === method && item.route === route);
    assert.ok(entry, 'source-derived API inventory must include ' + method + ' ' + route);
    assert.equal(entry.auth, 'customer-cookie');
  }
  const openapi = JSON.parse(fs.readFileSync(path.join(__dirname, '../docs/openapi.json'), 'utf8'));
  for (const [method, route] of [['GET', '/api/v1/commerce/store/catalog'], ['POST', '/api/v1/commerce/store/orders']]) {
    assert.deepEqual(openapi.paths[route][method.toLowerCase()].security, [{ customerSessionCookie: [] }]);
  }
  assert.equal(openapi.components.securitySchemes.customerSessionCookie.in, 'cookie');
  assert.equal(openapi.components.securitySchemes.customerSessionCookie.name, '__opscore_portal');
  assert.match(js, /error\.message !== 'PORTAL_TOKEN_INVALID'/);
  assert.match(js, /api\('\/api\/v1\/portal\/overview'\)/);
  assert.match(server, /Path=\/api\/v1\//);
  }
  assert.equal(inventory.routeCount, inventory.routes.length, 'API inventory route count must match its rows');
  assert.match(server, /\/api\/v1\/commerce\/store\/catalog/);
  assert.match(server, /\/api\/v1\/commerce\/store\/orders/);
  assert.match(server, /\/api\/v1\/portal\/store\/catalog/);
  assert.match(server, /\/api\/v1\/portal\/store\/orders/);
});

test('home page presents Warehouse, Commerce Store and Customer Portal as three peer products', () => {
  const html = read('index.html');
  assert.match(html, /href="\/supply-chain\.html"/);
  assert.match(html, /href="\/store\.html"/);
  assert.match(html, /href="\/portal\.html"/);
  assert.match(html, /href="\/order-fulfillment\.html"/);
  assert.match(html, /Warehouse Operations/);
  assert.match(html, /Commerce Store/);
  assert.match(html, /Customer Service Portal/);
  assert.match(html, /Order Fulfillment/);
  assert.doesNotMatch(html, />Supply Chain</);
});

test('order fulfillment is a WMS desk and does not embed storefront controls', () => {
  const html = read('order-fulfillment.html');
  const js = read('order-fulfillment.js');
  assert.match(html, /Order [Ff]ulfillment/);
  assert.match(js, /\/api\/v1\/marketplace\/orders/);
  assert.doesNotMatch(html, /catalogGrid|cartLines|placeOrder/);
  assert.doesNotMatch(js, /\/api\/v1\/commerce\/catalog/);
  assert.doesNotMatch(js, /\/api\/v1\/portal\/catalog/);
  assert.doesNotMatch(js, /\/api\/v1\/commerce\//, 'fulfillment must consume WMS orders, not Store checkout APIs');
});

test('warehouse console does not expose commerce publishing or customer invitation controls', () => {
  const html = read('supply-chain.html');
  const js = read('supply-chain.js');
  assert.match(html, /Warehouse Operations/);
  assert.doesNotMatch(html, /Fulfilment queue|Customer sales orders|tab-sales/);
  assert.doesNotMatch(html, /name="published"/);
  assert.doesNotMatch(html, /name="listPrice"/);
  assert.doesNotMatch(html, /portalInviteForm|tab-customers/);
  assert.doesNotMatch(js, /portalInviteForm|portalCustomer|data-copy-portal/);
  assert.match(js, /\/api\/v1\/supply\/warehouses/);
  assert.doesNotMatch(js, /\/api\/v1\/marketplace\/orders/);
  assert.doesNotMatch(js, /\/api\/v1\/commerce\//, 'WMS must not own Store commerce endpoints');
});

test('customer invitation administration is a separate privileged employee surface', () => {
  const html = read('customer-admin.html');
  const js = read('customer-admin.js');
  assert.match(html, /Customer Access Administration/);
  assert.match(html, /inviteForm/);
  assert.match(js, /CUSTOMER_ACCESS_ADMIN_ROLE_REQUIRED/);
  assert.match(js, /\/api\/v1\/portal\/access/);
  assert.match(js, /\/portal\.html\?token=/);
});

test('all separated frontend scripts parse without executing browser code', () => {
  for (const name of ['portal.js', 'store.js', 'supply-chain.js', 'order-fulfillment.js', 'customer-admin.js']) {
    assert.doesNotThrow(() => new vm.Script(read(name), { filename: name }), name);
  }
});

test('browser acceptance script parses after adding keyboard tab coverage', () => {
  const script = fs.readFileSync(path.join(__dirname, '../scripts/ui-browser-audit.js'), 'utf8');
  assert.doesNotThrow(() => new vm.Script(script, { filename: 'ui-browser-audit.js' }));
  for (const marker of ['warehouse-tab-arrow-right', 'warehouse-tab-end', 'warehouse-tab-home', 'shared-surface-state-runtime-missing']) {
    assert.ok(script.includes(marker), 'browser acceptance is missing ' + marker);
  }
});
