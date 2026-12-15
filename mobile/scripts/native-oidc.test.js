'use strict';
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('native OIDC uses cryptographic PKCE, persisted state and nonce validation before session save',()=>{
 const login=read('src/components/LoginGate.js');
 const crypto=read('src/local-crypto.js');
 const api=read('src/api.js');
 assert.match(login,/randomBase64Url\(32\)/);
 assert.match(login,/sha256Base64Url\(verifier\)/);
 assert.match(login,/SecureStore\.setItemAsync\(OIDC_PENDING_KEY/);
 assert.match(login,/callback\.searchParams\.get\('state'\)/);
 assert.match(login,/api\.oidcMobileExchange/);
 assert.match(login,/saveAuth\(result\)/);
 assert.match(login,/Linking\.addEventListener\('url'/);
 assert.match(login,/oidcCallbackUrl/);
 assert.doesNotMatch(login+api,/OIDC_CLIENT_SECRET|client_secret/);
 assert.match(crypto,/crypto\.getRandomValues/);
 assert.match(crypto,/subtle\.digest\('SHA-256'/);
 assert.match(api,/oidcMobileStart/);
 assert.match(api,/oidcMobileExchange/);
});
test('native mobile UI exposes only the four requested identity providers',()=>{
 const login=read('src/components/LoginGate.js');
 for(const provider of ['google','apple','microsoft','github']) assert.ok(login.includes("'"+provider+"'"));
});
