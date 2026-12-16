const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {assertOidcTransaction, MAX_AGE_MS} = require('../src/oidc-transaction');
const origin = 'https://tenant.example';
const now = 1700000000000;
const pending = {state:'state', nonce:'N'.repeat(43), verifier:'V'.repeat(43), provider:'google', serverOrigin:origin, createdAt:now};
test('each allowed provider accepts only a valid current-origin callback', () => {
 for(const provider of ['google','apple','microsoft','github']) assert.equal(assertOidcTransaction({...pending,provider},'state',origin,now+1),true);
});
test('mismatched state, old/future transactions and changed server fail closed', () => {
 assert.throws(()=>assertOidcTransaction(pending,'wrong',origin,now),/STATE_MISMATCH/);
 for(const createdAt of [undefined,now+1,now-MAX_AGE_MS-1]) assert.throws(()=>assertOidcTransaction({...pending,createdAt},'state',origin,now),/EXPIRED/);
 assert.throws(()=>assertOidcTransaction(pending,'state','https://other.example',now),/ORIGIN_CHANGED/);
 assert.throws(()=>assertOidcTransaction({...pending,provider:'untrusted'},'state',origin,now),/PROVIDER_INVALID/);
 for(const key of ['verifier','nonce']) assert.throws(()=>assertOidcTransaction({...pending,[key]:''},'state',origin,now),/TRANSACTION_INVALID/);
});
function eventId(Crypto) {
 const file=path.resolve(__dirname,'../src/id.js');
 const body=fs.readFileSync(file,'utf8').replace(/^import[^\n]+\n/,'').replace('export function clientEventId','function clientEventId');
 return new Function('Crypto',body+'; return clientEventId();')(Crypto);
}
test('actual client event code prefers Expo randomUUID and uses CSPRNG-only fallback',()=>{
 assert.equal(eventId({randomUUID:()=> '11111111-1111-4111-8111-111111111111'}),'mob_11111111-1111-4111-8111-111111111111');
 let calls=0;
 const id=eventId({getRandomValues:bytes=>{calls++; bytes.fill(0xFF);return bytes;}});
 assert.equal(calls,1);assert.equal(id,'mob_ffffffff-ffff-4fff-bfff-ffffffffffff');
 assert.throws(()=>eventId({}),/SECURE_RANDOM_GENERATOR_UNAVAILABLE/);
 assert.throws(()=>eventId({getRandomValues:()=>{throw new Error('native RNG failed')}}),/native RNG failed/);
});
test('callback origin/expiry checks precede token exchange; no token logging or plaintext transaction storage',()=>{
 const s=fs.readFileSync(path.resolve(__dirname,'../src/components/LoginGate.js'),'utf8');
 assert.ok(s.indexOf('assertOidcTransaction(pending,')<s.indexOf('const result = await api.oidcMobileExchange('));
 assert.doesNotMatch(s,/console\.(?:log|debug|info|warn|error)\(|AsyncStorage/);
 assert.match(s,/SecureStore\.WHEN_UNLOCKED_THIS_DEVICE_ONLY/);
 assert.match(s,/SecureStore\.deleteItemAsync\(OIDC_PENDING_KEY/);
});
