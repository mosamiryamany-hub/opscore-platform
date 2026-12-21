const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {DatabaseSync}=require('node:sqlite');

function waitForServer(child){
  return new Promise((resolve,reject)=>{
    let buf='';
    const onData=d=>{buf+=d.toString(); const m=buf.match(/OpsCore Starter: http:\/\/[^:]+:(\d+)/); if(m){cleanup();resolve(Number(m[1]));}};
    const onErr=e=>{cleanup();reject(e)};
    const onExit=code=>{cleanup();reject(new Error(`server exited ${code}: ${buf}`));};
    const cleanup=()=>{child.stdout.off('data',onData);child.off('error',onErr);child.off('exit',onExit)};
    child.stdout.on('data',onData);child.once('error',onErr);child.once('exit',onExit);
  });
}
function cookieFrom(setCookie){return String(setCookie||'').split(';')[0];}

test('customer invitation issuance is guarded by the server-side admin scope',()=>{
  const source=fs.readFileSync(path.join(__dirname,'..','src','server.js'),'utf8');
  const start=source.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/portal/access')");
  const end=source.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/work-order-signoffs')",start);
  assert.ok(start>=0&&end>start,'portal access route must exist');
  const route=source.slice(start,end);
  assert.match(route,/requireScope\(c,\s*'admin'\)/);
  assert.doesNotMatch(route,/requireScope\(c,\s*'write'\)/);
});

test('customer portal bootstrap works through the real HTTP route and establishes scoped HttpOnly cookie',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'opscore-portal-http-'));
  const db=path.join(dir,'portal.sqlite');
  const port=32000+Math.floor(Math.random()*10000);
  const child=spawn(process.execPath,['src/server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,NODE_ENV:'test',PORT:String(port),HOST:'127.0.0.1',SQLITE_PATH:db,OPSC_REPOSITORY_PATH:path.join(dir,'files')},stdio:['ignore','pipe','pipe']});
  try{
    await waitForServer(child);
    const base=`http://127.0.0.1:${port}`;
    const req=async(pathname,opts={})=>{const r=await fetch(base+pathname,{...opts,headers:{origin:base,...(opts.body?{'content-type':'application/json'}:{}),...(opts.headers||{})}});const data=await r.json().catch(()=>null);return {r,data};};
    let x=await req('/api/v1/auth/bootstrap',{method:'POST',body:JSON.stringify({orgName:'Portal E2E',email:'owner@example.com',password:'Strong-pass-2026'})});assert.equal(x.r.status,201);
    x=await req('/api/v1/auth/login',{method:'POST',body:JSON.stringify({email:'owner@example.com',password:'Strong-pass-2026'})});assert.equal(x.r.status,200);const adminCookie=cookieFrom(x.r.headers.get('set-cookie'));assert.match(adminCookie,/^__Host-opscore_session=/);
    x=await req('/api/v1/customers',{method:'POST',headers:{cookie:adminCookie},body:JSON.stringify({name:'E2E Customer'})});assert.equal(x.r.status,201);const customer=x.data;
    x=await req('/api/v1/portal/access',{method:'POST',headers:{cookie:adminCookie},body:JSON.stringify({customerId:customer.id,ttlHours:1})});assert.equal(x.r.status,201);const bootstrapToken=x.data.token;assert.ok(bootstrapToken);
    x=await req('/api/v1/portal/exchange',{method:'POST',body:JSON.stringify({token:bootstrapToken})});assert.equal(x.r.status,200);assert.deepEqual(x.data,{ok:true,expiresAt:x.data.expiresAt});const portalCookie=cookieFrom(x.r.headers.get('set-cookie'));assert.match(portalCookie,/^__opscore_portal=/);assert.match(x.r.headers.get('set-cookie'),/HttpOnly/);assert.match(x.r.headers.get('set-cookie'),/Path=\/api\/v1\//);assert.match(x.r.headers.get('set-cookie'),/Path=\/api\/v1\/portal/);assert.match(x.r.headers.get('set-cookie'),/__opscore_portal=; Max-Age=0/);assert.match(x.r.headers.get('set-cookie'),/SameSite=Strict/);
    // Every customer-cookie write must authenticate before idempotency/body validation.
    for (const [route, body] of [
      ['/api/v1/portal/cases', {}],
      ['/api/v1/portal/cases/00000000-0000-4000-8000-000000000000/messages', {}],
      ['/api/v1/portal/documents', {}],
      ['/api/v1/portal/orders/00000000-0000-4000-8000-000000000000/cancellation-request', {}],
      ['/api/v1/portal/orders/00000000-0000-4000-8000-000000000000/payment-intent', {}]
    ]) {
      const unauthenticated = await req(route, { method: 'POST', headers: { 'idempotency-key': 'portal-auth-boundary-test' }, body: JSON.stringify(body) });
      assert.equal(unauthenticated.r.status, 401, route + ' must reject before request validation');
      assert.equal(unauthenticated.data.error.code, 'PORTAL_TOKEN_INVALID');
    }
    x=await req('/api/v1/portal/overview',{headers:{cookie:portalCookie}});assert.equal(x.r.status,200);assert.equal(x.data.customer.id,customer.id);assert.equal(x.data.customer.name,'E2E Customer');assert.match(x.r.headers.get('set-cookie'),/Path=\/api\/v1\//);assert.match(x.r.headers.get('set-cookie'),/Path=\/api\/v1\/portal/);
    // Billing configuration is customer-scoped; unauthenticated callers must not enumerate Stripe configuration.
    x=await req('/api/v1/portal/billing/config');assert.equal(x.r.status,401);
    x=await req('/api/v1/portal/billing/config',{headers:{cookie:portalCookie}});assert.equal(x.r.status,200);assert.equal(typeof x.data.enabled,'boolean');
    // Canonical Commerce Store API and the backwards-compatible legacy path
    // must share the same tenant-scoped HttpOnly customer session.
    x=await req('/api/v1/commerce/store/catalog');assert.equal(x.r.status,401);
    x=await req('/api/v1/commerce/store/catalog',{headers:{cookie:portalCookie}});assert.equal(x.r.status,200);assert.ok(Array.isArray(x.data));
    const legacyCatalog=await req('/api/v1/portal/store/catalog',{headers:{cookie:portalCookie}});assert.equal(legacyCatalog.r.status,200);assert.deepEqual(legacyCatalog.data,x.data);
    x=await req('/api/v1/commerce/store/orders',{method:'POST',headers:{cookie:portalCookie},body:JSON.stringify({currency:'USD',lines:[]})});assert.equal(x.r.status,400);assert.equal(x.data.error.code,'IDEMPOTENCY_KEY_REQUIRED');
    x=await req('/api/v1/portal/store/orders',{method:'POST',headers:{cookie:portalCookie},body:JSON.stringify({currency:'USD',lines:[]})});assert.equal(x.r.status,400);assert.equal(x.data.error.code,'IDEMPOTENCY_KEY_REQUIRED');

    const nativeAccess=await req('/api/v1/portal/access',{method:'POST',headers:{cookie:adminCookie},body:JSON.stringify({customerId:customer.id,ttlHours:1})});assert.equal(nativeAccess.r.status,201);
    const nativeExchange=await req('/api/v1/portal/exchange',{method:'POST',headers:{'x-opscore-native-client':'1'},body:JSON.stringify({token:nativeAccess.data.token})});assert.equal(nativeExchange.r.status,200);assert.equal(nativeExchange.data.ok,true);assert.equal(Object.hasOwn(nativeExchange.data,'accessToken'),false);assert.match(nativeExchange.r.headers.get('set-cookie'),/HttpOnly/);
    const nativePortalCookie=cookieFrom(nativeExchange.r.headers.get('set-cookie'));
    x=await req('/api/v1/portal/overview',{headers:{cookie:nativePortalCookie}});assert.equal(x.r.status,200);assert.equal(x.data.customer.id,customer.id);
    x=await req('/api/v1/portal/logout',{method:'POST',headers:{cookie:nativePortalCookie}});assert.equal(x.r.status,200);assert.equal(x.data.revoked,true);assert.match(x.r.headers.get('set-cookie'),/Max-Age=0/);
    x=await req('/api/v1/portal/overview',{headers:{cookie:nativePortalCookie}});assert.equal(x.r.status,401);
    x=await req('/api/v1/portal/exchange',{method:'POST',body:JSON.stringify({token:bootstrapToken})});assert.equal(x.r.status,401);assert.equal(x.data.error.code,'PORTAL_TOKEN_INVALID');
    x=await req('/api/v1/portal/overview');assert.equal(x.r.status,401);assert.equal(x.data.error.code,'PORTAL_TOKEN_INVALID');
  } finally {
    child.kill('SIGTERM');
    await new Promise(resolve=>{if(child.exitCode!==null)return resolve(); child.once('exit',resolve);});
    fs.rmSync(dir,{recursive:true,force:true});
  }
});


test('customer invitation issuance rejects an authenticated non-admin session over real HTTP',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'opscore-portal-nonadmin-http-'));
  const db=path.join(dir,'portal.sqlite');
  const port=32000+Math.floor(Math.random()*10000);
  const child=spawn(process.execPath,['src/server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,NODE_ENV:'test',PORT:String(port),HOST:'127.0.0.1',SQLITE_PATH:db,OPSC_REPOSITORY_PATH:path.join(dir,'files')},stdio:['ignore','pipe','pipe']});
  try{
    await waitForServer(child);
    const base=`http://127.0.0.1:${port}`;
    const req=async(pathname,opts={})=>{const r=await fetch(base+pathname,{...opts,headers:{origin:base,...(opts.body?{'content-type':'application/json'}:{}),...(opts.headers||{})}});const data=await r.json().catch(()=>null);return {r,data};};
    const email='nonadmin@example.com';
    const password='Strong-pass-2026';
    let x=await req('/api/v1/auth/bootstrap',{method:'POST',body:JSON.stringify({orgName:'Portal Nonadmin E2E',email,password})});
    assert.equal(x.r.status,201);
    const dbHandle=new DatabaseSync(db);
    try{
      dbHandle.prepare("UPDATE memberships SET role='member' WHERE user_id=(SELECT id FROM users WHERE email=?)").run(email);
    }finally{dbHandle.close();}
    x=await req('/api/v1/auth/login',{method:'POST',body:JSON.stringify({email,password})});
    assert.equal(x.r.status,200);
    const memberCookie=cookieFrom(x.r.headers.get('set-cookie'));
    assert.match(memberCookie,/^__Host-opscore_session=/);
    x=await req('/api/v1/portal/access',{method:'POST',headers:{cookie:memberCookie},body:JSON.stringify({customerId:'customer-not-created',ttlHours:1})});
    assert.equal(x.r.status,403);
    assert.equal(x.data.error.code,'FORBIDDEN');
  }finally{
    child.kill('SIGTERM');
    await new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve);});
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
