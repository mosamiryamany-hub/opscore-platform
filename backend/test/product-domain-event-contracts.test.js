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
test('each product event has a versioned tenant-bound envelope',()=>{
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
test('the three product event contracts have distinct owners and event names',()=>{
  const schemas=contracts.map(c=>JSON.parse(fs.readFileSync(path.join(root,c.file),'utf8')));
  assert.equal(new Set(schemas.map(s=>s.properties.producer.const)).size,3);
  assert.equal(new Set(schemas.map(s=>s.properties.eventType.const)).size,3);
});
