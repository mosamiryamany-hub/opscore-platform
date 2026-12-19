const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {Store}=require('../src/store');
const {verifySignature,stripePaymentProviderConfigured}=require('../src/stripe-billing');
const {createStripePaymentIntent}=require('../src/2026-intelligence');
function fixture(){const p=path.join(os.tmpdir(),`opscore-stripe-${crypto.randomUUID()}.db`);process.env.SQLITE_PATH=p;delete require.cache[require.resolve('../src/config')];delete require.cache[require.resolve('../src/db')];const d=require('../src/db').openDb();return {d,p};}
function close(f){f.d.close();for(const p of [f.p,`${f.p}-shm`,`${f.p}-wal`]){try{fs.unlinkSync(p)}catch{}}}
function signed(body,secret,t=Math.floor(Date.now()/1000)){const sig=crypto.createHmac('sha256',secret).update(`${t}.${body}`).digest('hex');return `t=${t},v1=${sig}`;}

test('payment provider requires both API and webhook credentials',()=>{
  assert.equal(stripePaymentProviderConfigured({}),false);
  assert.equal(stripePaymentProviderConfigured({STRIPE_SECRET_KEY:'sk_test_local'}),false);
  assert.equal(stripePaymentProviderConfigured({STRIPE_WEBHOOK_SECRET:'whsec_local'}),false);
  assert.equal(stripePaymentProviderConfigured({STRIPE_SECRET_KEY:'sk_test_local',STRIPE_WEBHOOK_SECRET:'whsec_local'}),true);
});

test('invoice payment actor policy distinguishes human actions from signed Stripe webhooks',()=>{
  const f=fixture();
  try{
    const store=new Store(f.d,{sessionTtlHours:24});
    store.bootstrap({orgName:'Payment Actor Policy',email:'actor-owner@example.com',password:'Actor-policy-strong-2026'});
    const owner=store.login('actor-owner@example.com','Actor-policy-strong-2026');
    const customer=store.createCustomer(owner,{name:'Actor Policy Buyer'});
    const invoice=store.createInvoice(owner,{customerId:customer.id,currency:'USD',lines:[{description:'Actor policy invoice',quantity:1,unitPrice:12.5}]});
    f.d.prepare("UPDATE invoices SET status='issued' WHERE id=? AND organization_id=?").run(invoice.id,owner.organizationId);

    const nonHumanApiContext={...owner,userId:null,source:'api'};
    assert.throws(()=>store.recordInvoicePayment(nonHumanApiContext,invoice.id,12.5,{source:'local_manual'}),/PAYMENT_ACTOR_REQUIRED/);
    assert.throws(()=>store.recordInvoicePayment(nonHumanApiContext,invoice.id,12.5,{source:'stripe',providerReference:'pi_unverified',idempotencyKey:'evt_unverified'}),/STRIPE_WEBHOOK_ACTOR_REQUIRED/);

    const webhookContext={...owner,userId:null,role:'admin',source:'stripe_webhook'};
    const settled=store.recordInvoicePayment(webhookContext,invoice.id,12.5,{source:'stripe',providerReference:'pi_verified',idempotencyKey:'evt_verified'});
    assert.equal(settled.status,'paid');
    const payment=f.d.prepare('SELECT source,actor_user_id,provider_reference,idempotency_key FROM invoice_payments WHERE organization_id=? AND invoice_id=?').get(owner.organizationId,invoice.id);
    assert.deepEqual({...payment},{source:'stripe',actor_user_id:null,provider_reference:'pi_verified',idempotency_key:'evt_verified'});
    const reconciliation=f.d.prepare("SELECT payload_json,created_by FROM operational_jobs WHERE organization_id=? AND queue_name='billing' AND job_type='invoice_reconciliation' AND entity_type='invoice' AND entity_id=? ORDER BY created_at DESC LIMIT 1").get(owner.organizationId,invoice.id);
    assert.ok(reconciliation,'Stripe settlement must enqueue invoice reconciliation');
    assert.equal(JSON.parse(reconciliation.payload_json).provider,'stripe');
    assert.equal(reconciliation.created_by,null,'system reconciliation work must not invent a human creator');
    assert.throws(()=>f.d.prepare('INSERT INTO invoice_payments(id,organization_id,invoice_id,amount,source,provider_reference,idempotency_key,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run('pay_invalid_null_human',owner.organizationId,invoice.id,1,'local_manual',null,'raw-null-human-key',null,new Date().toISOString()),/CHECK constraint failed/);
  }finally{close(f);}
});

test('Stripe reconciliation can persist a provider-system run without a fabricated user',async()=>{
  const f=fixture();
  const previousKey=process.env.STRIPE_SECRET_KEY;
  const previousFetch=global.fetch;
  try{
    const store=new Store(f.d,{sessionTtlHours:24});
    store.bootstrap({orgName:'Stripe Reconciliation Actor',email:'recon-owner@example.com',password:'Reconciliation-strong-2026'});
    const owner=store.login('recon-owner@example.com','Reconciliation-strong-2026');
    const customer=store.createCustomer(owner,{name:'Reconciliation Buyer'});
    const invoice=store.createInvoice(owner,{customerId:customer.id,currency:'USD',lines:[{description:'Reconciliation actor invoice',quantity:1,unitPrice:18}]});
    f.d.prepare("UPDATE invoices SET status='issued' WHERE id=? AND organization_id=?").run(invoice.id,owner.organizationId);

    process.env.STRIPE_SECRET_KEY='sk_test_reconciliation';
    global.fetch=async(url,options)=>{
      assert.match(String(url),/^https:\/\/api\.stripe\.com\/v1\/payment_intents\?/);
      assert.equal(options.headers.authorization,'Bearer sk_test_reconciliation');
      return {ok:true,json:async()=>({data:[],has_more:false})};
    };
    const systemContext={organizationId:owner.organizationId,userId:null,role:'admin',worker:true,source:'operational_worker'};
    const report=await store.reconcileCommercialStripe(systemContext,{});
    assert.equal(report.provider,'stripe');
    assert.equal(report.matchedCount,1);
    assert.equal(report.mismatchCount,0);
    const run=f.d.prepare('SELECT provider,created_by,status FROM payment_reconciliation_runs WHERE id=?').get(report.id);
    assert.deepEqual({...run},{provider:'stripe',created_by:null,status:'completed'});
    assert.throws(()=>f.d.prepare('INSERT INTO payment_reconciliation_runs(id,organization_id,provider,scope_json,matched_count,mismatch_count,unmatched_count,report_json,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run('recon_invalid_local_system',owner.organizationId,'local','{}',0,0,0,'{}','completed',null,new Date().toISOString()),/CHECK constraint failed/);
  }finally{
    if(previousKey===undefined)delete process.env.STRIPE_SECRET_KEY;else process.env.STRIPE_SECRET_KEY=previousKey;
    global.fetch=previousFetch;
    close(f);
  }
});

test('payment intent creation is disabled unless signed settlement is configured',async()=>{
  const previousKey=process.env.STRIPE_SECRET_KEY;
  const previousWebhook=process.env.STRIPE_WEBHOOK_SECRET;
  try {
    process.env.STRIPE_SECRET_KEY='sk_test_local_only';
    delete process.env.STRIPE_WEBHOOK_SECRET;
    await assert.rejects(
      createStripePaymentIntent({}, {organizationId:'org_test'}, 'invoice_test', 'idempotency-test-123'),
      /PAYMENT_PROVIDER_DISABLED/
    );
  } finally {
    if(previousKey===undefined) delete process.env.STRIPE_SECRET_KEY; else process.env.STRIPE_SECRET_KEY=previousKey;
    if(previousWebhook===undefined) delete process.env.STRIPE_WEBHOOK_SECRET; else process.env.STRIPE_WEBHOOK_SECRET=previousWebhook;
  }
});

test('Stripe PaymentIntent provider idempotency is stable across portal retry keys',async()=>{
  const previousKey=process.env.STRIPE_SECRET_KEY,previousWebhook=process.env.STRIPE_WEBHOOK_SECRET,previousFetch=global.fetch;
  const headers=[];
  try{
    process.env.STRIPE_SECRET_KEY='sk_test_idempotency';
    process.env.STRIPE_WEBHOOK_SECRET='whsec_idempotency';
    global.fetch=async(_url,options)=>{
      headers.push(options.headers['Idempotency-Key']);
      return {ok:true,json:async()=>({id:'pi_same_invoice',client_secret:'pi_secret_test',status:'requires_payment_method',amount:1234,currency:'usd'})};
    };
    const invoice={id:'inv_same',organization_id:'org_same',number:'INV-1',currency:'USD',total:12.34,amount_paid:0,status:'issued'};
    const fakeStore={getInvoice:()=>invoice};
    const ctx={organizationId:'org_same',role:'viewer'};
    await createStripePaymentIntent(fakeStore,ctx,'inv_same','portal-key-first-123');
    await createStripePaymentIntent(fakeStore,ctx,'inv_same','portal-key-second-456');
    assert.equal(headers.length,2);
    assert.equal(headers[0],headers[1]);
    const expected='opscore:'+crypto.createHmac('sha256','sk_test_idempotency')
      .update('org_same|inv_same|USD|1234').digest('hex');
    assert.equal(headers[0],expected);
  }finally{
    global.fetch=previousFetch;
    if(previousKey===undefined)delete process.env.STRIPE_SECRET_KEY;else process.env.STRIPE_SECRET_KEY=previousKey;
    if(previousWebhook===undefined)delete process.env.STRIPE_WEBHOOK_SECRET;else process.env.STRIPE_WEBHOOK_SECRET=previousWebhook;
  }
});

test('Stripe signature verification rejects bad and stale signatures',()=>{const body='{"id":"evt_test"}',secret='whsec_test_secret';assert.equal(verifySignature(body,signed(body,secret),secret),true);assert.throws(()=>verifySignature(body,signed(body,'wrong'),secret),/STRIPE_SIGNATURE_INVALID/);assert.throws(()=>verifySignature(body,signed(body,secret,Math.floor(Date.now()/1000)-301),secret),/STRIPE_SIGNATURE_EXPIRED/);});

test('Stripe routes explicitly disable payment operations when provider credentials are absent',async()=>{
  const {spawn}=require('node:child_process');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'opscore-payment-disabled-'));
  const db=path.join(dir,'disabled.sqlite');
  const port=39000+Math.floor(Math.random()*3000);
  const child=spawn(process.execPath,['src/server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,NODE_ENV:'test',HOST:'127.0.0.1',PORT:String(port),SQLITE_PATH:db,STRIPE_SECRET_KEY:'',STRIPE_WEBHOOK_SECRET:''},stdio:['ignore','pipe','pipe']});
  try {
    await new Promise((resolve,reject)=>{let output='';const onData=chunk=>{output+=chunk.toString();if(output.includes(`OpsCore Starter: http://127.0.0.1:${port}`)){child.stdout.off('data',onData);resolve();}};child.stdout.on('data',onData);child.once('exit',code=>reject(new Error(`server exited ${code}: ${output}`)));});
    const base=`http://127.0.0.1:${port}`;
    const webhook=await fetch(base+'/api/v1/billing/stripe/webhook',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
    assert.equal(webhook.status,409);
    assert.deepEqual(await webhook.json(),{error:{code:'PAYMENT_PROVIDER_DISABLED'}});
    let response=await fetch(base+'/api/v1/auth/bootstrap',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({orgName:'Disabled Payment Tenant',email:'disabled@example.com',password:'Disabled-strong-pass-2026'})});
    assert.equal(response.status,201);
    response=await fetch(base+'/api/v1/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'disabled@example.com',password:'Disabled-strong-pass-2026'})});
    const cookie=response.headers.get('set-cookie').split(';')[0];
    const link=await fetch(base+'/api/v1/billing/stripe/link',{method:'POST',headers:{origin:base,'content-type':'application/json',cookie},body:JSON.stringify({stripeCustomerId:'cus_MUST_NOT_LINK'})});
    assert.equal(link.status,409);
    assert.deepEqual(await link.json(),{error:{code:'PAYMENT_PROVIDER_DISABLED'}});
  } finally {
    child.kill('SIGTERM');
    await new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve)});
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('Stripe subscription webhook state sync is idempotent and tenant-bound',()=>{const f=fixture(),s=new Store(f.d,{sessionTtlHours:24});try{s.bootstrap({orgName:'Tenant A',email:'owner@example.com',password:'Owner-strong-pass-2026'});const owner=s.login('owner@example.com','Owner-strong-pass-2026');s.setEntitlements(owner,{plan:'free',limits:{workOrders:5}});s.linkStripeCustomer(owner,{stripeCustomerId:'cus_ABC123'});const sub={id:'sub_ABC123',customer:'cus_ABC123',status:'active',metadata:{opscore_organization_id:owner.organizationId,opscore_plan:'pro',opscore_limits_json:JSON.stringify({workOrders:100,apiCalls:10000})},items:{data:[{price:{id:'price_PRO',lookup_key:'pro'}}]}};const first=s.applyStripeSubscription('evt_1','customer.subscription.updated',sub,200);assert.equal(first.duplicate,false);assert.equal(s.stripeBilling(owner).status,'active');assert.equal(s.stripeBilling(owner).plan,'pro');assert.equal(s.getEntitlements(owner).limits.workOrders,100);const dup=s.applyStripeSubscription('evt_1','customer.subscription.updated',sub,200);assert.deepEqual(dup,{duplicate:true,eventId:'evt_1'});assert.throws(()=>s.applyStripeSubscription('evt_1','customer.subscription.updated',{...sub,id:'sub_OTHER'},200),/STRIPE_SUBSCRIPTION_MISMATCH/);const stale={...sub,status:'past_due',metadata:{...sub.metadata,opscore_plan:'old'}};assert.equal(s.applyStripeSubscription('evt_old','customer.subscription.updated',stale,199).stale,true);assert.equal(s.stripeBilling(owner).status,'active');const unknown={...sub,id:'sub_UNKNOWN',customer:'cus_UNKNOWN',metadata:{opscore_organization_id:'org_does_not_exist',opscore_plan:'evil'}};const deleted={...sub,status:'canceled',metadata:{...sub.metadata}};const del=s.applyStripeSubscription('evt_2','customer.subscription.deleted',deleted,201);assert.equal(del.active,false);assert.equal(s.getEntitlements(owner).plan,'inactive');assert.deepEqual(s.getEntitlements(owner).limits,{});assert.throws(()=>s.applyStripeSubscription('evt_3','customer.subscription.updated',unknown),/STRIPE_ORGANIZATION_UNRESOLVED/);}finally{close(f)}});

test('Stripe customer cannot be linked to two organizations',()=>{const f=fixture(),s=new Store(f.d,{sessionTtlHours:24});try{s.bootstrap({orgName:'Tenant Alpha',email:'a@example.com',password:'A-strong-pass-2026'});const a=s.login('a@example.com','A-strong-pass-2026');const org2='org_'+crypto.randomUUID(),user2='usr_'+crypto.randomUUID(),t=new Date().toISOString();f.d.prepare('INSERT INTO organizations VALUES (?,?,?)').run(org2,'B',t);f.d.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(user2,'b@example.com',require('../src/security').hashPassword('B-strong-pass-2026'),'active',t);f.d.prepare('INSERT INTO memberships VALUES (?,?,?,?)').run(user2,org2,'owner',t);const b=s.login('b@example.com','B-strong-pass-2026');s.linkStripeCustomer(a,{stripeCustomerId:'cus_SHARED'});assert.throws(()=>s.linkStripeCustomer(b,{stripeCustomerId:'cus_SHARED'}),/STRIPE_CUSTOMER_ALREADY_LINKED/);}finally{close(f)}});


test('Stripe webhook route performs real HTTP signature verification and updates tenant state',async()=>{
  const {spawn}=require('node:child_process');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'opscore-stripe-http-')); const db=path.join(dir,'billing.sqlite'); const port=34000+Math.floor(Math.random()*5000); const secret='whsec_http_test_secret';
  const child=spawn(process.execPath,['src/server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,NODE_ENV:'test',HOST:'127.0.0.1',PORT:String(port),SQLITE_PATH:db,STRIPE_SECRET_KEY:'sk_test_http_test_key',STRIPE_WEBHOOK_SECRET:secret,STRIPE_WEBHOOK_TOLERANCE_SECONDS:'300'},stdio:['ignore','pipe','pipe']});
  try{
    await new Promise((resolve,reject)=>{let b='';const d=x=>{b+=x.toString();if(b.includes(`OpsCore Starter: http://127.0.0.1:${port}`)){child.stdout.off('data',d);resolve()}};child.stdout.on('data',d);child.once('exit',c=>reject(new Error(`server exited ${c}: ${b}`)));});
    const base=`http://127.0.0.1:${port}`; const req=async(pathname,opts={})=>{const headers={origin:base,...opts.headers||{}};const r=await fetch(base+pathname,{...opts,headers});const data=await r.json().catch(()=>null);return {r,data}};
    let x=await req('/api/v1/auth/bootstrap',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({orgName:'Stripe HTTP Tenant',email:'owner@example.com',password:'Owner-strong-pass-2026'})}); assert.equal(x.r.status,201);
    x=await req('/api/v1/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'owner@example.com',password:'Owner-strong-pass-2026'})}); const cookie=x.r.headers.get('set-cookie').split(';')[0];
    x=await req('/api/v1/billing/stripe/link',{method:'POST',headers:{'content-type':'application/json',cookie},body:JSON.stringify({stripeCustomerId:'cus_HTTP123'})}); assert.equal(x.r.status,200);
    const event={id:'evt_http_1',type:'customer.subscription.updated',created:200,data:{object:{id:'sub_HTTP123',customer:'cus_HTTP123',status:'active',metadata:{opscore_plan:'pro',opscore_limits_json:JSON.stringify({workOrders:25})},items:{data:[{price:{id:'price_HTTP',lookup_key:'pro'}}]}}}}; const raw=JSON.stringify(event);
    x=await req('/api/v1/billing/stripe/webhook',{method:'POST',headers:{'content-type':'application/json','stripe-signature':signed(raw,secret)},body:raw}); assert.equal(x.r.status,200); assert.equal(x.data.received,true);
    x=await req('/api/v1/billing/stripe',{headers:{cookie}}); assert.equal(x.r.status,200); assert.equal(x.data.status,'active'); assert.equal(x.data.plan,'pro');
    const bad=await req('/api/v1/billing/stripe/webhook',{method:'POST',headers:{'content-type':'application/json','stripe-signature':signed(raw,'bad')},body:raw}); assert.equal(bad.r.status,400); assert.equal(bad.data.error.code,'STRIPE_SIGNATURE_INVALID');
  } finally { child.kill('SIGTERM'); await new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve)}); fs.rmSync(dir,{recursive:true,force:true}); }
});

test('Stripe succeeded payment webhook retries return 200 without double-settling the invoice',async()=>{
  const {spawn}=require('node:child_process');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'opscore-stripe-payment-replay-'));
  const db=path.join(dir,'payment.sqlite');
  const port=35000+Math.floor(Math.random()*4000);
  const secret='whsec_payment_replay_test';
  let setupDb;
  const previousSqlite=process.env.SQLITE_PATH;
  try{
    process.env.SQLITE_PATH=db;
    delete require.cache[require.resolve('../src/config')];
    delete require.cache[require.resolve('../src/db')];
    setupDb=require('../src/db').openDb(db);
    const store=new Store(setupDb,{sessionTtlHours:24});
    store.bootstrap({orgName:'Stripe Replay Tenant',email:'replay-owner@example.com',password:'Replay-strong-pass-2026'});
    const owner=store.login('replay-owner@example.com','Replay-strong-pass-2026');
    const customer=store.createCustomer(owner,{name:'Replay Buyer'});
    const invoice=store.createInvoice(owner,{customerId:customer.id,currency:'USD',lines:[{description:'WMS order',quantity:1,unitPrice:12.5}]});
    setupDb.prepare("UPDATE invoices SET status='issued' WHERE id=? AND organization_id=?").run(invoice.id,owner.organizationId);
    setupDb.close();
    setupDb=null;

    const child=spawn(process.execPath,['src/server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,NODE_ENV:'test',HOST:'127.0.0.1',PORT:String(port),SQLITE_PATH:db,STRIPE_SECRET_KEY:'sk_test_replay',STRIPE_WEBHOOK_SECRET:secret,STRIPE_WEBHOOK_TOLERANCE_SECONDS:'300'},stdio:['ignore','pipe','pipe']});
    try{
      await new Promise((resolve,reject)=>{let output='';const onData=chunk=>{output+=chunk.toString();if(output.includes(`OpsCore Starter: http://127.0.0.1:${port}`)){child.stdout.off('data',onData);resolve();}};child.stdout.on('data',onData);child.once('exit',code=>reject(new Error(`server exited ${code}: ${output}`)));});
      const mismatchEvent={id:'evt_payment_amount_mismatch',type:'payment_intent.succeeded',created:Math.floor(Date.now()/1000),data:{object:{id:'pi_wrong_amount',status:'succeeded',amount:1000,amount_received:1000,currency:'usd',metadata:{opscore_organization_id:owner.organizationId,opscore_invoice_id:invoice.id}}}};
      const mismatchRaw=JSON.stringify(mismatchEvent);
      const mismatch=await fetch(`http://127.0.0.1:${port}/api/v1/billing/stripe/webhook`,{method:'POST',headers:{'content-type':'application/json','stripe-signature':signed(mismatchRaw,secret)},body:mismatchRaw});
      assert.equal(mismatch.status,409,'a valid Stripe signature must not authorize a partial or mismatched invoice amount');
      const afterMismatch=require('../src/db').openDb(db);
      try {
        const unchanged=afterMismatch.prepare('SELECT amount_paid,status FROM invoices WHERE id=? AND organization_id=?').get(invoice.id,owner.organizationId);
        assert.equal(Number(unchanged.amount_paid),0);
        assert.equal(unchanged.status,'issued');
        assert.equal(Number(afterMismatch.prepare('SELECT COUNT(*) n FROM invoice_payments WHERE organization_id=? AND invoice_id=?').get(owner.organizationId,invoice.id).n),0);
      } finally { afterMismatch.close(); }

      const event={id:'evt_payment_replay_1',type:'payment_intent.succeeded',created:Math.floor(Date.now()/1000),data:{object:{id:'pi_replay_123',status:'succeeded',amount:1250,amount_received:1250,currency:'usd',metadata:{opscore_organization_id:owner.organizationId,opscore_invoice_id:invoice.id}}}};
      const raw=JSON.stringify(event);
      const send=()=>fetch(`http://127.0.0.1:${port}/api/v1/billing/stripe/webhook`,{method:'POST',headers:{'content-type':'application/json','stripe-signature':signed(raw,secret)},body:raw});
      const first=await send(); const firstBody=await first.json();
      assert.equal(first.status,200,JSON.stringify(firstBody)); assert.equal(firstBody.settled,true); assert.equal(firstBody.duplicate,undefined);
      const replay=await send(); const replayBody=await replay.json();
      assert.equal(replay.status,200); assert.equal(replayBody.settled,true); assert.equal(replayBody.duplicate,true);
      const verifyDb=require('../src/db').openDb(db);
      try{
        const row=verifyDb.prepare('SELECT amount_paid,status FROM invoices WHERE id=? AND organization_id=?').get(invoice.id,owner.organizationId);
        assert.equal(Number(row.amount_paid),12.5); assert.equal(row.status,'paid');
        assert.equal(Number(verifyDb.prepare('SELECT COUNT(*) n FROM invoice_payments WHERE organization_id=? AND invoice_id=?').get(owner.organizationId,invoice.id).n),1);
        assert.equal(verifyDb.prepare('SELECT actor_user_id FROM invoice_payments WHERE organization_id=? AND invoice_id=?').get(owner.organizationId,invoice.id).actor_user_id,null,'Stripe webhook settlement is a system actor, not a fabricated human action');
      }finally{verifyDb.close();}
    }finally{
      child.kill('SIGTERM');
      await new Promise(resolve=>{if(child.exitCode!==null)return resolve();child.once('exit',resolve);});
    }
  }finally{
    if(setupDb)setupDb.close();
    if(previousSqlite===undefined)delete process.env.SQLITE_PATH;else process.env.SQLITE_PATH=previousSqlite;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('Stripe webhook cannot claim a tenant through untrusted metadata or replace a linked identity',()=>{const f=fixture(),s=new Store(f.d,{sessionTtlHours:24});try{s.bootstrap({orgName:'Tenant A',email:'owner@example.com',password:'Owner-strong-pass-2026'});const owner=s.login('owner@example.com','Owner-strong-pass-2026');s.setEntitlements(owner,{plan:'free',limits:{workOrders:5}});s.linkStripeCustomer(owner,{stripeCustomerId:'cus_SAFE'});const forged={id:'sub_FORGED',customer:'cus_SAFE',status:'active',metadata:{opscore_organization_id:'wrong-org',opscore_plan:'evil',opscore_limits_json:JSON.stringify({workOrders:999999})},items:{data:[{price:{id:'price_x',lookup_key:'pro'}}]}};assert.throws(()=>s.applyStripeSubscription('evt_forged','customer.subscription.updated',forged,300),/STRIPE_ORGANIZATION_UNRESOLVED/);const other={id:'sub_OTHER',customer:'cus_OTHER',status:'active',metadata:{opscore_organization_id:owner.organizationId},items:{data:[{price:{id:'price_x',lookup_key:'pro'}}]}};assert.throws(()=>s.applyStripeSubscription('evt_other','customer.subscription.updated',other,301),/STRIPE_ORGANIZATION_UNRESOLVED/);assert.equal(s.stripeBilling(owner).stripeCustomerId,'cus_SAFE');assert.throws(()=>s.applyStripeSubscription('evt_bad_time','customer.subscription.updated',{id:'sub_SAFE',customer:'cus_SAFE',status:'active'},-1),/STRIPE_EVENT_INVALID_TIMESTAMP/);}finally{close(f)}});

test('Stripe invoice events cannot resurrect or downgrade subscription state',()=>{const f=fixture(),s=new Store(f.d,{sessionTtlHours:24});try{s.bootstrap({orgName:'Invoice Tenant',email:'invoice@example.com',password:'Invoice-strong-pass-2026'});const owner=s.login('invoice@example.com','Invoice-strong-pass-2026');s.linkStripeCustomer(owner,{stripeCustomerId:'cus_INV123'});const sub={id:'sub_INV123',customer:'cus_INV123',status:'canceled',metadata:{opscore_plan:'pro',opscore_limits_json:JSON.stringify({workOrders:10})},items:{data:[{price:{id:'price_INV',lookup_key:'pro'}}]}};s.applyStripeSubscription('evt_sub_cancel','customer.subscription.deleted',sub,500);assert.equal(s.stripeBilling(owner).status,'canceled');const paid=s.applyStripeInvoice('evt_invoice_paid','invoice.paid',{id:'in_INV123',customer:'cus_INV123',subscription:'sub_INV123'},501);assert.equal(paid.paymentStatus,'paid');assert.equal(s.stripeBilling(owner).status,'canceled');const failed=s.applyStripeInvoice('evt_invoice_failed','invoice.payment_failed',{id:'in_INV124',customer:'cus_INV123',subscription:'sub_INV123'},502);assert.equal(failed.paymentStatus,'failed');assert.equal(s.stripeBilling(owner).status,'canceled');}finally{close(f)}});
