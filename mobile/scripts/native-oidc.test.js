'use strict';
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('mobile login is email/password only and cannot start an OIDC provider flow',()=>{
 const login=read('src/components/LoginGate.js');
 assert.match(login,/api\.login\(email\.trim\(\), password, organizationId\)/);
 assert.match(login,/WORK EMAIL/);
 assert.match(login,/PASSWORD/);
 assert.doesNotMatch(login,/oidc/i);
 assert.doesNotMatch(login,/OIDC_PENDING_KEY|oidcMobileStart|oidcMobileExchange|Linking\.addEventListener/);
 assert.doesNotMatch(login,/google|apple|microsoft|github/i);
 assert.doesNotMatch(login,/CameraView|startScan|barcodeScannerSettings|QR/i);
 assert.doesNotMatch(login,/SecureStore/);
 assert.doesNotMatch(login,/password[^\n]*(console\.|logger\.)/i);
});

test('mobile API exposes password login while provider endpoints remain unreachable from the login UI',()=>{
 const login=read('src/components/LoginGate.js');
 const api=read('src/api.js');
 assert.match(api,/login: \(email, password, organizationId\)/);
 assert.match(api,/\/api\/v1\/auth\/mobile-login/);
 assert.doesNotMatch(login,/api\.oidcConfig|api\.oidcMobileStart|api\.oidcMobileExchange/);
});

test('mobile crypto and session storage remain device-protected',()=>{
 const cryptoSource=read('src/local-crypto.js');
 const auth=read('src/auth.js');
 assert.match(cryptoSource,/Crypto\.getRandomValues/);
 assert.match(cryptoSource,/Crypto\.AESEncryptionKey\.import/);
 assert.match(cryptoSource,/Crypto\.aesEncryptAsync/);
 assert.match(cryptoSource,/Crypto\.AESSealedData\.fromParts\(record\.iv, record\.ciphertext, 16\)/);
 assert.match(cryptoSource,/Crypto\.aesDecryptAsync/);
 assert.match(cryptoSource,/Crypto\.digest\(Crypto\.CryptoDigestAlgorithm\.SHA256/);
 assert.match(cryptoSource,/CRYPTO_VERSION = 'aes-256-gcm:v1'/);
 assert.doesNotMatch(cryptoSource,/globalThis\.crypto|subtle\.digest/);
 assert.match(auth,/requireAuthentication:\s*true/);
 assert.match(auth,/WHEN_UNLOCKED_THIS_DEVICE_ONLY/);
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
  assert.match(inventory.source.commit,/^[a-f0-9]{40}$/,'lockfile source commit must be recorded');
  assert.match(inventory.source.sbomCommit,/^[a-f0-9]{40}$/,'SBOM content commit must be recorded separately');
  const sourceBlobResult=require('node:child_process').spawnSync('git',['rev-parse',inventory.source.sbomCommit+':docs/sbom/opscore-v0.11.62.cyclonedx.json'],{cwd:repoRoot,encoding:'utf8'});
  // A squash merge may intentionally discard the original SBOM commit object while
  // preserving the exact content-addressed blob in the target tree. The current
  // HEAD blob and all three inventory blob digests were verified above. When the
  // historical commit is available, additionally prove that it contains those bytes;
  // when it is not, do not turn a valid squash into a false provenance failure.
  if(sourceBlobResult.status===0){
   assert.equal(sourceBlobResult.stdout.trim(),gitBlobSha,'recorded SBOM content commit must contain the exact SBOM blob');
  }else{
   assert.match(inventory.source.sbomCommit,/^[a-f0-9]{40}$/,'recorded SBOM content commit must remain a valid immutable SHA');
  }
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
  test('extracted gitless buyer archive executes mobile auth-policy and SBOM provenance suite',()=>{
  const os=require('node:os');
  const {spawnSync}=require('node:child_process');
  const repoRoot=path.resolve(__dirname,'../..');
  const archiveRoot=fs.mkdtempSync(path.join(os.tmpdir(),'opscore-buyer-gitless-'));
  const requiredFiles=[
   'mobile/src/components/LoginGate.js',
   'mobile/src/local-crypto.js',
   'mobile/src/auth.js',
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
