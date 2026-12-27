const fs = require('node:fs');
const path = require('node:path');
// Source-derived route inventory. It intentionally does not invent payload schemas.
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'src', 'server.js'), 'utf8');
const lines = src.split(/\n/);
const EXACT = /if\s*\(\s*req\.method\s*===\s*'(GET|POST|PUT|PATCH|DELETE)'\s*&&\s*url\.pathname\s*===\s*'([^']+)'\s*\)/;
const MATCH = /const\s+(\w+)\s*=\s*url\.pathname\.match\(\/\^(.+?)\$\/\);/;
const METHOD = /req\.method\s*===\s*'(GET|POST|PUT|PATCH|DELETE)'/g;
const SCOPE = /requireScope\s*\(\s*c\s*,\s*'(admin|write|read)'\s*\)/g;
// assertAdmin() is the session-role guard used by admin graders that do not sit
// behind requireScope(c, ...); recording it as admin scope keeps the inventory
// from reporting a mutating route as unscoped.
const ADMIN_GUARD = /assertAdmin\s*\(/;
const routes = [];
// Explicit dynamic handlers implemented via partPath (not url.pathname === / match).
// Keep these synchronized with backend/src/server.js work-order-parts / work-orders parts routes.
for (const row of [
  {method:'POST',route:'/api/v1/work-order-parts/{id}/consume',auth:'required',scope:'write'},
  {method:'POST',route:'/api/v1/work-order-parts/{id}/release',auth:'required',scope:'write'},
  {method:'POST',route:'/api/v1/work-order-parts/{id}/return',auth:'required',scope:'write'},
  {method:'GET',route:'/api/v1/work-orders/{id}/parts',auth:'required',scope:'read'},
  // Public basemap resource proxy: constrained paths and fixed upstream hosts only; it carries no tenant data.
  {method:'GET',route:'/api/v1/map/upstream/{resource}',auth:'public',scope:null}
]) routes.push(row);

function classifyAuth(route) {
  if (route === '/api/health' || route === '/api/openapi.json' ||
      route === '/api/verify/database' ||
      route === '/api/verify/database-security' ||
      route === '/api/verify/deployment') return 'public';
  if (route === '/api/v1/portal/access') return 'required';
  // Store and customer portal session APIs require the portal session cookie.
  if (route.startsWith('/api/v1/commerce/store/')) return 'customer-cookie';
  // Stripe publishable-key metadata is intentionally public; it contains no tenant or secret data.
  if (route === '/api/v1/portal/billing/config') return 'public';
  if (route === '/api/v1/map/basemap-config') return 'public';
  if (route === '/api/v1/map/basemap-style') return 'public';
  if (route.startsWith('/api/v1/map/upstream/')) return 'public';
  if (route.startsWith('/api/v1/auth/otp/')) return 'public/scoped';
  // Token exchange remains public/scoped; all other portal routes need a customer session.
  if (route === '/api/v1/portal/exchange') return 'public/scoped';
  if (route.startsWith('/api/v1/portal/')) return 'customer-cookie';
  if (route.startsWith('/api/v1/auth/')) return 'public/scoped';
  return 'required';
}
function normalizeRegex(raw, variableName = '') {
  let r = raw.replaceAll('\\/', '/').replaceAll('\\.', '.');
  const parameterNames = {
    webhookReplay: 'deliveryId',
    disableSector: 'sectorCode',
    itemMapping: 'itemId',
    supplierMapping: 'supplierId',
    purchaseOrderMapping: 'purchaseOrderId',
    warehouseMapping: 'warehouseId',
    revokeSectorGrant: 'grantId'
  };
  const parameterName = parameterNames[variableName] || 'id';
  r = r.replace(/\(\[\^\/\]\+\)/g, `{${parameterName}}`);
  r = r.replace(/\(\d\+\)/g, '{index}');
  r = r.replace(/\([^()]+\|[^()]+\)/g, '{param}');
  if (variableName === 'disableSectorSite') r = r.replace('{id}/{id}', '{sectorCode}/{siteId}');
  return '/' + r.replace(/^\//, '');
}
function isRouteSelector(line) {
  return EXACT.test(line) || /^\s*const\s+\w+\s*=\s*url\.pathname\.match\(/.test(line);
}
function nextRouteMatchIndex(start) {
  for (let j=start+1;j<lines.length;j++) if (isRouteSelector(lines[j])) return j;
  return lines.length;
}
function blockFrom(start) {
  return lines.slice(start,nextRouteMatchIndex(start)).join(' ');
}
for (let i=0;i<lines.length;i++) {
  const line=lines[i];
  const exact=line.match(EXACT);
  if (exact) {
    const method=exact[1], route=exact[2], block=blockFrom(i,12);
    const scopes=[...block.matchAll(SCOPE)].map(x=>x[1]);
    routes.push({method,route,auth:classifyAuth(route),scope:scopes[0]||(route.startsWith('/api/v1/admin/sectors/')?'admin':null)||(ADMIN_GUARD.test(block)?'admin':null),sourceLine:i+1});
    continue;
  }
  const match=line.match(MATCH);
  if (!match) continue;
  const block=blockFrom(i,30);
  const methods=[...block.matchAll(METHOD)].map(x=>x[1]);
  const scopes=[...block.matchAll(SCOPE)].map(x=>x[1]);
  const normalizedRoute = normalizeRegex(match[2], match[1]);
  for (const method of [...new Set(methods)]) {
    routes.push({method,route:normalizedRoute,auth:classifyAuth(normalizedRoute),scope:scopes[0]||(normalizedRoute.startsWith('/api/v1/admin/sectors/')?'admin':null)||(ADMIN_GUARD.test(block)?'admin':null),sourceLine:i+1,patternVariable:match[1]});
  }
}
const seen=new Set();
const unique=routes.filter(r=>{const k=`${r.method} ${r.route}`;if(seen.has(k))return false;seen.add(k);return true;}).sort((a,b)=>a.route.localeCompare(b.route)||a.method.localeCompare(b.method));
const outputPath = process.env.OPSC_API_INVENTORY_PATH ? path.resolve(process.env.OPSC_API_INVENTORY_PATH) : path.join(root,'docs','API_INVENTORY.json');
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath,JSON.stringify({routeCount:unique.length,routePatternInventory:'source-derived.v3',routes:unique},null,2)+'\n');
console.log(JSON.stringify({routeCount:unique.length,path:path.relative(root,outputPath) || outputPath},null,2));
