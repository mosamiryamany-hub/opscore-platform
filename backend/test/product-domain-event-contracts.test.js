'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../contracts/events/v1');
const contracts=[
  {file:'wms-inventory-availability.changed.v1.schema.json',type:'wms.inventory.availability.changed.v1',producer:'warehouse-intelligence',forbidden:['warehouseId','binId','supplierCost','ledgerRows']},
  {file:'commerce-order-submitted.v1.schema.json',type:'commerce.order.submitted.v1',producer:'global-commerce',forbidden:['warehouseId','binId','supplierCost','stockBalance','inventoryLedger']},
  {file:'customer-case-opened.v1.schema.json',type:'customer.case.opened.v1',producer:'customer-experience',forbidden:['warehouseId','binId','inventoryLedger','supplierCost','paymentToken']}
];
test('each module event has a versioned tenant-bound envelope',()=>{
  for(const c of contracts){
    const schema=JSON.parse(fs.readFileSync(path.join(root,c.file),'utf8'));
    assert.equal(schema.$schema,'https://json-schema.org/draft/2020-12/schema');
    assert.equal(schema.additionalProperties,false);
    for(const field of ['eventId','eventType','schemaVersion','occurredAt','tenantId','aggregateId','correlationId','causationId','producer','data']){
      assert.ok(schema.required.includes(field),c.file+' missing '+field);
    }
    assert.equal(schema.properties.eventType.const,c.type);
    assert.equal(schema.properties.producer.const,c.producer);
    assert.equal(schema.properties.schemaVersion.const,'1.0.0');
    assert.equal(schema.properties.data.additionalProperties,false);
    for(const field of c.forbidden) assert.equal(Object.hasOwn(schema.properties.data.properties,field),false,c.file+' leaks '+field);
  }
});
test('the three module event contracts have distinct owners and event names',()=>{
  const schemas=contracts.map(c=>JSON.parse(fs.readFileSync(path.join(root,c.file),'utf8')));
  assert.equal(new Set(schemas.map(s=>s.properties.producer.const)).size,3);
  assert.equal(new Set(schemas.map(s=>s.properties.eventType.const)).size,3);
});

test('WMS, Commerce and Customer Experience expose distinct OpenAPI module surfaces under one OpsCore product',()=>{
  const specs=[
    ['warehouse-intelligence.openapi.json','warehouse-intelligence','__Host-opscore_session'],
    ['global-commerce.openapi.json','global-commerce','__Host-opscore_session'],
    ['customer-experience.openapi.json','customer-experience','__opscore_portal']
  ].map(([file,product,cookie])=>{
    const spec=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../contracts/openapi/v1',file),'utf8'));
    assert.equal(spec.openapi,'3.1.0');
    assert.equal(spec['x-product-id'],product);
    assert.equal(spec['x-implementation-status'],'shared-runtime-compatibility-contract');
    assert.ok(Object.keys(spec.paths).length>0);
    const schemes=Object.values(spec.components.securitySchemes);
    assert.ok(schemes.some(s=>s.type==='apiKey'&&s.in==='cookie'&&s.name===cookie));
    return spec;
  });
  assert.notDeepEqual(specs[2].components.securitySchemes.customerPortalSession,
    specs[0].components.securitySchemes.employeeSession);
  assert.ok(specs[0].paths['/supply/stock/ledger']);
  assert.ok(specs[1].paths['/marketplace/orders']);
  assert.ok(specs[2].paths['/portal/orders']);
});


test('Customer Experience OpenAPI covers the protected portal route inventory',()=>{
  const spec=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../contracts/openapi/v1/customer-experience.openapi.json'),'utf8'));
  const {SAFE_SCOPED_ROUTE_PROBES,SPECIAL_REQUIRED_ROUTE_PROBES}=require('../src/production-api-route-acceptance-policy');
  const routes={...SAFE_SCOPED_ROUTE_PROBES,...SPECIAL_REQUIRED_ROUTE_PROBES};
  for(const [routeKey] of Object.entries(routes)){
    const match=routeKey.match(/^(GET|POST|PATCH|PUT|DELETE) (.+)$/);
    if(!match||!match[2].startsWith('/api/v1/portal/'))continue;
    const openApiPath=match[2].replace(/^\/api\/v1/,'').replace(/:([A-Za-z][A-Za-z0-9_]*)/g,'{$1}');
    assert.ok(spec.paths[openApiPath], 'Portal route missing from OpenAPI: '+routeKey);
    assert.ok(spec.paths[openApiPath][match[1].toLowerCase()], 'Portal method missing from OpenAPI: '+routeKey);
  }
});


test('WMS and Commerce OpenAPI cover their legacy compatibility and lifecycle routes',()=>{
  const wms=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../contracts/openapi/v1/warehouse-intelligence.openapi.json'),'utf8'));
  const commerce=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../contracts/openapi/v1/global-commerce.openapi.json'),'utf8'));
  const expectedWms=[
    ['GET','/inventory'],['GET','/inventory/ledger'],['POST','/inventory/receive'],
    ['POST','/inventory/ledger/adjust'],['POST','/work-order-parts/reserve'],
    ['POST','/work-order-parts/{id}/consume'],['POST','/work-order-parts/{id}/release'],
    ['POST','/work-order-parts/{id}/return'],['GET','/work-orders/{id}/parts'],
    ['GET','/supply/legacy-parts/reconciliation'],['POST','/supply/legacy-parts/item-mappings'],
    ['POST','/supply/legacy-parts/item-mappings/{id}/revoke'],
    ['POST','/supply/legacy-parts/location-mappings'],
    ['POST','/supply/legacy-parts/location-mappings/{id}/revoke']
  ];
  for(const [method,pathName] of expectedWms)
    assert.ok(wms.paths[pathName]?.[method.toLowerCase()], 'WMS contract missing '+method+' '+pathName);
  for(const [method,pathName] of [
    ['GET','/marketplace/orders/{id}'],['POST','/marketplace/orders/{id}/transition']
  ]) assert.ok(commerce.paths[pathName]?.[method.toLowerCase()], 'Commerce contract missing '+method+' '+pathName);
});
