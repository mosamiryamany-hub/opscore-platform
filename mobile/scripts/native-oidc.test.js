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
 assert.match(login,/provider: pending\.provider/);
 assert.match(login,/pending\.state = start\.state/);
 assert.match(login,/state: pending\.state/);
 assert.match(login,/OIDC_APPROVAL_RESUME_KEY/);
 assert.match(login,/result\?\.approvalRequired === true/);
 assert.match(login,/token: result\.resumeToken, provider: pending\.provider, expiresAt: result\.expiresAt/);
 assert.match(login,/approvalState\.provider === pending\.provider/);
 assert.match(login,/SecureStore\.WHEN_UNLOCKED_THIS_DEVICE_ONLY/);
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


// Execute the provenance suite from a real extracted buyer-archive fixture. The
// fixture deliberately omits .git; this catches accidental Git-only assumptions
// instead of merely testing the conditional branch in the source checkout.
if (process.env.OPSCORE_GITLESS_ARCHIVE_CHILD !== '1') {
 test('extracted gitless buyer archive executes native OIDC and SBOM provenance suite',()=>{
  const os=require('node:os');
  const {spawnSync}=require('node:child_process');
  const repoRoot=path.resolve(__dirname,'../..');
  const archiveRoot=fs.mkdtempSync(path.join(os.tmpdir(),'opscore-buyer-gitless-'));
  const requiredFiles=[
   'mobile/src/components/LoginGate.js',
   'mobile/src/local-crypto.js',
   'mobile/src/db.js',
   'mobile/src/id.js',
   'mobile/src/sync.js',
   'mobile/src/api.js',
   'mobile/App.js',
   'mobile/docs/M1_DEVICE_ACCEPTANCE.md',
   'mobile/package.json',
   'mobile/package-lock.json',
   'mobile/app.json',
   'mobile/scripts/native-oidc.test.js',
   'backend/src/server.js',
   'docs/sbom/opscore-v0.11.62.cyclonedx.json',
   'docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json',
   '.github/workflows/mobile-ios-archive-validation.yml',
   '.github/workflows/mobile-android-commercial-release.yml',
   '.github/workflows/mobile-android-preview-apk.yml',
   '.github/workflows/mobile-team3-acceptance.yml'
  ];
  try{
   for(const relative of requiredFiles){
    const source=path.join(repoRoot,relative);
    const target=path.join(archiveRoot,relative);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.copyFileSync(source,target);
   }
   assert.equal(fs.existsSync(path.join(archiveRoot,'.git')),false,'buyer archive fixture must not contain Git metadata');
   // Strip parent node:test worker context so the child process actually executes
   // the suite instead of exiting with only a recursive-run warning.
   const childEnv={...process.env,OPSCORE_GITLESS_ARCHIVE_CHILD:'1'};
   for (const key of Object.keys(childEnv)) {
    if (/^NODE_TEST/i.test(key) || key === 'TAP') delete childEnv[key];
   }
   const child=spawnSync(process.execPath,['--test','mobile/scripts/native-oidc.test.js'],{
    cwd:archiveRoot,
    encoding:'utf8',
    env:childEnv
   });
   assert.equal(child.status,0,'gitless extracted archive test suite failed:\\n'+child.stdout+'\\n'+child.stderr);
   const output=child.stdout+'\n'+child.stderr;
   assert.match(output,/(?:^|\n)(?:#|ℹ)\s*fail 0(?:\n|$)/m);
   assert.match(output,/(?:^|\n)(?:#|ℹ)\s*pass [1-9]/m);
  }finally{
   fs.rmSync(archiveRoot,{recursive:true,force:true});
  }
 });
}
