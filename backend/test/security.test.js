const crypto=require('node:crypto'); const test=require('node:test'); const assert=require('node:assert/strict'); const fs=require('node:fs'); const os=require('node:os'); const path=require('node:path'); const {spawnSync}=require('node:child_process');
const {Store}=require('../src/store'); const {hashPassword,id,now,validateWebhookUrl,hashToken,hmacSha256,randomToken,tokenFingerprintMatches,legacyTokenFingerprint,tokenFingerprintCandidates}=require('../src/security');
function fixture(){const p=path.join(os.tmpdir(),`opscore-${crypto.randomUUID()}.db`);const old=process.env.SQLITE_PATH;process.env.SQLITE_PATH=p;delete require.cache[require.resolve('../src/config')];delete require.cache[require.resolve('../src/db')];const d=require('../src/db').openDb();if(old===undefined)delete process.env.SQLITE_PATH;else process.env.SQLITE_PATH=old;return {d,p};}
function close(f){f.d.close();for(const p of [f.p,`${f.p}-shm`,`${f.p}-wal`]){try{fs.unlinkSync(p)}catch{}}}

test('opaque tokens are generated from 256-bit CSPRNG bytes and remain distinct', () => {
  const tokens = Array.from({ length: 128 }, () => randomToken());
  assert.ok(tokens.every(token => /^[A-Za-z0-9_-]{43}$/.test(token)));
  assert.equal(new Set(tokens).size, tokens.length);
  assert.equal(hashToken(tokens[0]), hashToken(tokens[0]));
    assert.match(hashToken(tokens[0]), /^hmac1:[a-f0-9]{64}$/);
    assert.notEqual(hashToken(tokens[0]), crypto.createHash('sha256').update(tokens[0]).digest('hex'));
});

test('production token fingerprint key is mandatory, stable across instances and independent across keys', () => {
  const run = (key) => {
    const env = { ...process.env, NODE_ENV: 'production' };
    if (key === null) delete env.OPSC_TOKEN_FP_KEY;
    else env.OPSC_TOKEN_FP_KEY = key;
    return spawnSync(process.execPath, ['-e', "const { hashToken } = require('./src/security'); process.stdout.write(hashToken('fixture-opaque-token'));"], {
      cwd: path.resolve(__dirname, '..'),
      env,
      encoding: 'utf8'
    });
  };
  const keyA = '11'.repeat(32);
  const keyB = '22'.repeat(32);
  const first = run(keyA);
  const second = run(keyA);
  const rotated = run(keyB);
  const missing = run(null);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(second.status, 0, second.stderr);
  assert.equal(rotated.status, 0, rotated.stderr);
  assert.match(first.stdout, /^hmac1:[a-f0-9]{64}$/);
  assert.equal(first.stdout, second.stdout, 'replicas with the same key must derive identical fingerprints');
  assert.notEqual(first.stdout, rotated.stdout, 'changing the key changes fingerprints and therefore requires a migration');
  assert.notEqual(missing.status, 0, 'production must fail closed when the key is missing');
  assert.match(missing.stderr, /OPSC_TOKEN_FP_KEY_REQUIRED/);
});

test('operator-supplied webhook secret fingerprints use a keyed purpose-separated HMAC', () => {
  const key = 'unit-test-webhook-encryption-key';
  const secret = 'operator-supplied-webhook-signing-secret';
  const payload = 'opscore.webhook.secret-fingerprint.v1|' + secret;
  const actual = hmacSha256(key, payload);
  assert.equal(actual, crypto.createHmac('sha256', key).update(payload).digest('hex'));
  assert.notEqual(actual, crypto.createHash('sha256').update(secret).digest('hex'));
  assert.notEqual(actual, hmacSha256('different-encryption-key', payload));
});

test('opaque-token hashing and signed-context HMAC helpers preserve their exact purpose',()=>{
  const token=crypto.randomBytes(32).toString('base64url');
  const secret=Buffer.from('application-hmac-key-fixture');
  const payload='signed-tenant-context-fixture';
  assert.match(hashToken(token),/^hmac1:[a-f0-9]{64}$/);
    assert.notEqual(hashToken(token),crypto.createHash('sha256').update(token).digest('hex'));
    assert.equal(tokenFingerprintMatches(token, hashToken(token)), true);
    assert.equal(tokenFingerprintMatches('other', hashToken(token)), false);
    assert.equal(tokenFingerprintMatches(token, legacyTokenFingerprint(token)), true);
    const candidates = tokenFingerprintCandidates(token);
    assert.match(candidates[0], /^hmac1:[a-f0-9]{64}$/);
    assert.equal(candidates[1], legacyTokenFingerprint(token));
  assert.equal(hmacSha256(secret,payload),crypto.createHmac('sha256',secret).update(payload).digest('hex'));
});

test('tenant isolation, viewer write denial, expanded work order, activity and comment',()=>{const f=fixture(),s=new Store(f.d,{sessionTtlHours:24});const a=s.bootstrap({orgName:'Tenant A',email:'a@example.com',password:'A-strong-pass-2026'}),sa=s.login('a@example.com','A-strong-pass-2026');const bOrg=id('org'),bUser=id('usr'),t=now();f.d.prepare('INSERT INTO organizations VALUES (?,?,?)').run(bOrg,'Tenant B',t);f.d.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(bUser,'b@example.com',hashPassword('B-strong-pass-2026'),'active',t);f.d.prepare('INSERT INTO memberships VALUES (?,?,?,?)').run(bUser,bOrg,'owner',t);const sb=s.login('b@example.com','B-strong-pass-2026');const c=s.createCustomer(sa,{name:'Customer A'});const site=s.createSite(sa,{name:'Site A',customerId:c.id,latitude:29.9,longitude:31.2});const wo=s.createWorkOrder(sa,{title:'Install service',customerId:c.id,siteId:site.id,priority:'high',teamName:'Team 1'});assert.equal(wo.number,'WO-000001');assert.equal(wo.customer_name,'Customer A');assert.equal(s.listWorkOrders(sa).length,1);assert.equal(s.listWorkOrders(sb).length,0);s.addComment(sa,wo.id,'Field note');assert.equal(s.getWorkOrder(sa,wo.id).comments.length,1);assert.ok(s.listActivity(sa).length>=3);assert.throws(()=>s.createWorkOrder({...sa,role:'viewer'},{title:'blocked'}),/FORBIDDEN/);close(f);});

test('invitation flow creates a real membership',()=>{const f=fixture(),s=new Store(f.d,{sessionTtlHours:24});s.bootstrap({orgName:'Tenant',email:'owner@example.com',password:'Owner-strong-pass-2026'});const so=s.login('owner@example.com','Owner-strong-pass-2026');const inv=s.inviteMember(so,{email:'member@example.com',role:'member'});const out=s.acceptInvitation(inv.inviteToken,{password:'Member-strong-pass-2026',name:'Member'});assert.equal(out.organizationId,so.organizationId);const mem=s.listMembers(so);assert.equal(mem.filter(x=>x.email==='member@example.com').length,1);assert.equal(mem.find(x=>x.email==='member@example.com').role,'member');close(f);});

test('local attachment stores bytes and immutable digest metadata',()=>{const dir=path.join(os.tmpdir(),`opscore-files-${crypto.randomUUID()}`);process.env.OPSC_REPOSITORY_PATH=dir;const f=fixture(),s=new Store(f.d,{sessionTtlHours:24});s.bootstrap({orgName:'Tenant',email:'owner@example.com',password:'Owner-strong-pass-2026'});const so=s.login('owner@example.com','Owner-strong-pass-2026');const wo=s.createWorkOrder(so,{title:'Evidence'});const content=Buffer.from('real attachment content');const a=s.storeAttachment(so,{workOrderId:wo.id,fileName:'evidence.txt',mediaType:'text/plain',contentBase64:content.toString('base64')});assert.equal(a.bytes,content.length);assert.equal(s.listAttachments(so,'work_order',wo.id).length,1);const read=s.readAttachment(so,a.id);assert.deepEqual(fs.readFileSync(read.path),content);close(f);fs.rmSync(dir,{recursive:true,force:true});delete process.env.OPSC_REPOSITORY_PATH;});

test('api keys, scopes, revocation, entitlements and usage are real and tenant-scoped',()=>{const f=fixture(),s=new Store(f.d,{sessionTtlHours:24});s.bootstrap({orgName:'Tenant',email:'owner@example.com',password:'Owner-strong-pass-2026'});const owner=s.login('owner@example.com','Owner-strong-pass-2026');const key=s.createApiKey(owner,{name:'integration',scopes:['read','write']});assert.match(key.secret,/^[A-Za-z0-9_-]{80,}$/);const api=s.authenticateApiKey(key.secret);assert.equal(api.organizationId,owner.organizationId);assert.deepEqual(api.scopes,['read','write']);assert.throws(()=>s.createApiKey(owner,{name:'bad',scopes:['invalid']}),/INVALID_API_KEY/);s.setEntitlements(owner,{plan:'pro',limits:{workOrders:100,apiCalls:10000}});assert.equal(s.getEntitlements(owner).plan,'pro');assert.equal(s.incrementUsage(owner,'api_calls',2).quantity,2); assert.throws(()=>s.incrementUsage(owner,'api_calls',9999),/ENTITLEMENT_LIMIT_EXCEEDED/); assert.throws(()=>s.setEntitlements(owner,{plan:'bad',limits:{apiCalls:-1}}),/INVALID_ENTITLEMENTS/);s.revokeApiKey(owner,key.id);assert.equal(s.authenticateApiKey(key.secret),null);close(f);});

test('legacy SHA-256 token fingerprints remain usable during the HMAC format migration', () => {
  const f = fixture();
  const s = new Store(f.d, { sessionTtlHours: 24 });
  try {
    s.bootstrap({ orgName: 'Legacy token compatibility', email: 'owner@example.com', password: 'Owner-strong-pass-2026' });
    const owner = s.login('owner@example.com', 'Owner-strong-pass-2026');

    // Session rows issued before the format change remain resolvable and revocable.
    f.d.prepare('UPDATE sessions SET token_hash=? WHERE id=?')
      .run(legacyTokenFingerprint(owner.token), owner.sessionId);
    assert.equal(s.session(owner.token)?.userId, owner.userId);

    // Existing API keys are still accepted without writing the legacy fingerprint again.
    const key = s.createApiKey(owner, { name: 'legacy integration', scopes: ['read'] });
    f.d.prepare('UPDATE api_keys SET key_hash=? WHERE id=?')
      .run(legacyTokenFingerprint(key.secret), key.id);
    assert.equal(s.authenticateApiKey(key.secret)?.apiKeyId, key.id);

    // Invitation acceptance can consume a token stored using the previous fingerprint.
    const invitation = s.inviteMember(owner, { email: 'legacy-member@example.com', role: 'member' });
    f.d.prepare('UPDATE invitations SET token_hash=? WHERE id=?')
      .run(legacyTokenFingerprint(invitation.inviteToken), invitation.id);
    const accepted = s.acceptInvitation(invitation.inviteToken, { password: 'Member-strong-pass-2026', name: 'Legacy Member' });
    assert.equal(accepted.organizationId, owner.organizationId);

    // One-time customer portal exchange accepts a legacy token, then rotates to a new HMAC token.
    const customer = s.createCustomer(owner, { name: 'Legacy portal customer' });
    const portal = s.createPortalAccess(owner, { customerId: customer.id, ttlHours: 24 });
    f.d.prepare('UPDATE portal_access_tokens SET token_hash=? WHERE id=?')
      .run(legacyTokenFingerprint(portal.token), portal.id);
    const exchanged = s.exchangePortalAccess(portal.token);
    assert.equal(s.portalContext(exchanged.token)?.customerId, customer.id);

    // Password-reset validation uses the fingerprint version that actually matched the row.
    const reset = s.createPasswordReset(owner, accepted.userId);
    f.d.prepare('UPDATE password_reset_tokens SET token_hash=? WHERE id=?')
      .run(legacyTokenFingerprint(reset.resetToken), reset.id);
    assert.deepEqual(s.resetPassword(reset.resetToken, 'Member-reset-pass-2026'), { reset: true });
    assert.ok(s.login('legacy-member@example.com', 'Member-reset-pass-2026'));
    assert.deepEqual(s.logout(owner.token), { loggedOut: true });
    assert.equal(s.session(owner.token), null);
  } finally {
    close(f);
  }
});

test('webhook target guard rejects hexadecimal IPv4-mapped private IPv6 addresses',()=>{
 const {validateWebhookUrl,resolvePublicWebhookHost}=require('../src/security');
 assert.throws(()=>validateWebhookUrl('https://[::ffff:7f00:1]/hook'),/WEBHOOK_TARGET_FORBIDDEN/);
 assert.throws(()=>validateWebhookUrl('https://[::ffff:c0a8:1]/hook'),/WEBHOOK_TARGET_FORBIDDEN/);
 void resolvePublicWebhookHost;
});

test('custom fields, saved views, sessions and soft delete/restore',()=>{const f=fixture(),s=new Store(f.d,{sessionTtlHours:24});s.bootstrap({orgName:'Tenant',email:'owner@example.com',password:'Owner-strong-pass-2026'});const owner=s.login('owner@example.com','Owner-strong-pass-2026');const c=s.createCustomer(owner,{name:'Acme'});const cf=s.createCustomField(owner,{entityType:'customer',key:'segment',label:'Segment',fieldType:'select',options:['enterprise','smb']});s.setCustomFieldValue(owner,{entityType:'customer',entityId:c.id,fieldId:cf.id,value:'enterprise'});assert.equal(s.customFieldValues(owner,'customer',c.id)[0].value_text,'enterprise');const v=s.createSavedView(owner,{name:'Enterprise customers',entityType:'customers',filters:{segment:'enterprise'},columns:['name','email']});assert.equal(s.listSavedViews(owner,'customers')[0].id,v.id);assert.equal(s.listSessions(owner).length,1);s.softDelete(owner,'customer',c.id);assert.equal(s.listCustomers(owner).length,0);assert.equal(s.deleted(owner,'customer').length,1);s.restore(owner,'customer',c.id);assert.equal(s.listCustomers(owner).length,1);close(f);});


test('login performs password work even when the account is unknown',()=>{
  const f=fixture(),s=new Store(f.d,{sessionTtlHours:24});
  try {
    s.bootstrap({orgName:'Timing',email:'real@example.com',password:'Real-strong-pass-2026'});
    const samplesMissing=[],samplesWrong=[];
    for(let i=0;i<4;i++){
      const t0=process.hrtime.bigint(); assert.throws(()=>s.login(`missing-${i}-${crypto.randomUUID()}@example.com`,'Wrong-strong-pass-2026'),/INVALID_CREDENTIALS/); samplesMissing.push(Number(process.hrtime.bigint()-t0));
      const t1=process.hrtime.bigint(); assert.throws(()=>s.login('real@example.com','Wrong-strong-pass-2026'),/INVALID_CREDENTIALS/); samplesWrong.push(Number(process.hrtime.bigint()-t1));
    }
    const median=a=>{const x=[...a].sort((m,n)=>m-n);return x[Math.floor(x.length/2)]};
    const ratio=median(samplesMissing)/median(samplesWrong);
    assert.ok(ratio>0.35&&ratio<2.8,`timing ratio ${ratio}`);
  } finally { close(f); }
});

test('webhook SSRF guard blocks TEST-NET-1 address space',()=>{ assert.throws(()=>validateWebhookUrl('https://192.0.2.1/hook'),/WEBHOOK_TARGET_FORBIDDEN/); });


test('interactive auth provider gate ignores legacy AUTH_MODE values and stays local', () => {
  const { authProviderGate } = require('../src/security');
  const original = process.env.AUTH_MODE;
  try {
    for (const mode of ['local', 'email_otp', 'oidc', 'hybrid', 'OIDC', 'unexpected', '']) {
      if (mode === '') delete process.env.AUTH_MODE;
      else process.env.AUTH_MODE = mode;
      assert.equal(authProviderGate(), 'local', 'AUTH_MODE=' + mode + ' must not re-enable a retired provider');
    }
  } finally {
    if (original === undefined) delete process.env.AUTH_MODE;
    else process.env.AUTH_MODE = original;
  }
});
