'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const web = path.join(__dirname, '..', 'web');
const read = name => fs.readFileSync(path.join(web, name), 'utf8');

test('customer service portal is service-first and no longer embeds commerce widgets', () => {
  const html = read('portal.html');
  const js = read('portal.js');
  assert.match(html, /Customer Service Portal/);
  assert.match(html, /workOrders/);
  assert.match(html, /appointments/);
  for (const id of ['catalogGrid', 'cartLines', 'placeOrder', 'portalOrders', 'portalOrderDetails']) {
    assert.doesNotMatch(html, new RegExp('id="' + id + '"'));
  }
  assert.doesNotMatch(js, /\/api\/v1\/portal\/(catalog|orders)/);
  assert.match(js, /\/api\/v1\/portal\/overview/);
});

test('commerce store owns catalogue, basket and customer order presentation', () => {
  const html = read('store.html');
  const js = read('store.js');
  for (const id of ['catalogGrid', 'cartLines', 'placeOrder', 'portalOrders', 'portalOrderDetails']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(js, /\/api\/v1\/portal\/catalog/);
  assert.match(js, /\/api\/v1\/portal\/orders/);
  assert.match(js, /Idempotency-Key/);
  assert.match(js, /data\.notifications/);
  assert.match(js, /Shipment notifications/);
  assert.doesNotMatch(js, /\/api\/v1\/supply\//);
  assert.match(html, /Commerce Store|OPSCORE COMMERCE/);
  assert.doesNotMatch(html, /Warehouse Operations|cycle count/i);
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
  for (const name of ['portal.js', 'store.js', 'supply-chain.js', 'customer-admin.js']) {
    assert.doesNotThrow(() => new vm.Script(read(name), { filename: name }), name);
  }
});
