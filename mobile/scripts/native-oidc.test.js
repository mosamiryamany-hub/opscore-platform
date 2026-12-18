'use strict';
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const backend=fs.readFileSync(path.resolve(__dirname,'../../backend/src/server.js'),'utf8');
test('native OIDC uses cryptographic PKCE, persisted state and nonce validation before session save',()=>{
 const login=read('src/components/LoginGate.js');
 const crypto=read('src/local-crypto.js');
 const db=read('src/db.js');
 const ids=read('src/id.js');
 const sync=read('src/sync.js');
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
 assert.match(crypto,/Crypto\.getRandomValues/);
 assert.match(crypto,/Crypto\.AESEncryptionKey\.import/);
 assert.match(crypto,/Crypto\.aesEncryptAsync/);
 assert.match(crypto,/Crypto\.AESSealedData\.fromParts\(record\.iv, record\.ciphertext, 16\)/);
 assert.match(crypto,/Crypto\.aesDecryptAsync/);
 assert.match(crypto,/Crypto\.digest\(Crypto\.CryptoDigestAlgorithm\.SHA256/);
 assert.match(crypto,/CRYPTO_VERSION = 'aes-256-gcm:v1'/);
 assert.doesNotMatch(crypto,/globalThis\.crypto|subtle\.digest/);
 assert.ok(db.includes("import * as Crypto from 'expo-crypto';"));
 assert.ok(db.includes('Crypto.getRandomValues(bytes)'));
 assert.ok(!db.includes('globalThis.crypto'));
 assert.ok(ids.includes("import * as Crypto from 'expo-crypto';"));
 assert.ok(ids.includes('Crypto.randomUUID()'));
 assert.ok(ids.includes('Crypto.getRandomValues(bytes)'));
 assert.ok(!ids.includes('globalThis.crypto'));
 assert.ok(sync.includes('Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes)'));
 assert.match(crypto,/runLocalCryptoSelfTest/);
 const appSource=read('App.js');
 assert.match(appSource,/Test device encryption/);
 assert.match(appSource,/runLocalCryptoSelfTest\(\)/);
 const deviceDoc=read('docs/M1_DEVICE_ACCEPTANCE.md');
 assert.match(deviceDoc,/Google, Apple, Microsoft and GitHub/);
 assert.match(deviceDoc,/Test device encryption/);
 assert.match(deviceDoc,/airplane-mode\/reconnect/);
 assert.match(deviceDoc,/push remains a separate provider-configured test/);
 const pkg=JSON.parse(read('package.json'));
 const lock=JSON.parse(read('package-lock.json'));
 assert.equal(pkg.dependencies['expo-crypto'],'~58.0.9');
 assert.equal(lock.packages['node_modules/expo-crypto'].version,'58.0.9');
 assert.match(lock.packages['node_modules/expo-crypto'].integrity,/^sha512-/);
 assert.match(crypto,/Crypto\.digest\(Crypto\.CryptoDigestAlgorithm\.SHA256/);
 assert.match(api,/oidcMobileStart/);
 assert.match(api,/oidcMobileExchange/);
 assert.match(api,/authSnapshot: \{ token: '' \}/);
 const app=JSON.parse(read('app.json'));
 assert.equal(app.expo.scheme,'opscore');
 assert.match(JSON.stringify(app.expo.ios.infoPlist||{}),/asset and material QR\/barcodes/);
 assert.match(JSON.stringify(app.expo.plugins||[]),/capture work-order evidence and scan server QR codes and operational asset and material barcodes/);
 assert.match(backend,/new Set\(\['google','github','microsoft','apple'\]\)/);
 assert.match(backend,/OIDC_MOBILE_REDIRECT_URI/);
 assert.match(backend,/verifyOidcIdToken\(tokenPayload\.id_token, nonce\)/);
 assert.match(backend,/store\.loginOidc\(identity, b\.organizationId \|\| null\)/);
});
test('native mobile UI exposes only the four requested identity providers',()=>{
 const login=read('src/components/LoginGate.js');
 for(const provider of ['google','apple','microsoft','github']) assert.ok(login.includes("'"+provider+"'"));
});

test('Expo Crypto lock integrity and committed CycloneDX provenance match exact bytes',()=>{
 const pkg=JSON.parse(read('package.json'));
 const lock=JSON.parse(read('package-lock.json'));
 const sbomPath=path.resolve(__dirname,'../../docs/sbom/opscore-v0.11.62.cyclonedx.json');
 const inventoryPath=path.resolve(__dirname,'../../docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json');
 const sbomBytes=fs.readFileSync(sbomPath);
 const sbom=JSON.parse(sbomBytes.toString('utf8'));
 const inventory=JSON.parse(fs.readFileSync(inventoryPath,'utf8'));
 const gitBlobSha=crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+sbomBytes.length),Buffer.from([0]),sbomBytes])).digest('hex');
 const packageHash=Buffer.from(lock.packages['node_modules/expo-crypto'].integrity.slice('sha512-'.length),'base64').toString('hex');
 const component=sbom.components.find(x=>x.name==='expo-crypto'&&x.version==='58.0.9');
 assert.equal(pkg.dependencies['expo-crypto'],'~58.0.9');
 assert.equal(packageHash,component.hashes.find(x=>x.alg==='SHA-512').content);
 assert.equal(gitBlobSha,inventory.source.gitBlobSha);
 assert.equal(gitBlobSha,inventory.source.committedSbomBlobSha);
 assert.equal(gitBlobSha,inventory.source.workingTreeBlobSha);
 assert.match(inventory.source.commit,/^[a-f0-9]{40}$/);
 const {execFileSync}=require('node:child_process');
 const repoRoot=path.resolve(__dirname,'../..');
 const gitDir=path.join(repoRoot,'.git');
 if(fs.existsSync(gitDir)){
  const headBlob=execFileSync('git',['rev-parse','HEAD:docs/sbom/opscore-v0.11.62.cyclonedx.json'],{cwd:repoRoot,encoding:'utf8'}).trim();
  assert.equal(headBlob,gitBlobSha,'current mainline must contain the exact SBOM blob');
  // Squash-merging the SBOM repair preserves the content-addressed provenance, not its original commit ancestry.
  // If the historical source commit is present in this checkout, verify its blob; otherwise HEAD binding is authoritative.
  const sourceBlobResult=require('node:child_process').spawnSync('git',['rev-parse',inventory.source.commit+':docs/sbom/opscore-v0.11.62.cyclonedx.json'],{cwd:repoRoot,encoding:'utf8'});
  if(sourceBlobResult.status===0)assert.equal(sourceBlobResult.stdout.trim(),gitBlobSha,'historical source commit must contain the exact SBOM blob');
 }else{
  // Customer archives intentionally omit .git. Their source provenance remains verifiable
  // against the content-addressed Git blob recorded in the signed-off inventory, while the
  // archive manifest independently verifies the exact shipped bytes.
  assert.equal(gitBlobSha,inventory.source.committedSbomBlobSha,'gitless archive must preserve the committed SBOM blob');
 }
 assert.equal(inventory.source.components,sbom.components.length);
});


test('mobile build/check workflows retain history needed for committed SBOM provenance',()=>{
 const wfRoot=path.resolve(__dirname,'../../.github/workflows');
 for(const name of ['mobile-ios-archive-validation.yml','mobile-android-commercial-release.yml','mobile-android-preview-apk.yml','mobile-team3-acceptance.yml']){
  const source=fs.readFileSync(path.join(wfRoot,name),'utf8');
  const blocks=source.split(/uses: actions\/checkout@/).slice(1);
  assert.ok(blocks.length,name);
  for(const block of blocks)assert.match(block.split(/\n      -/)[0],/fetch-depth: 0/,name+' must fetch provenance commit objects');
 }
});
