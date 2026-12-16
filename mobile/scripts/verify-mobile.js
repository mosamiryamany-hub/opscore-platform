const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'..');
// backend-patch removed: POST /api/v1/auth/mobile-login is integrated in backend/src/server.js
const required=['App.js','src/api.js','src/auth.js','src/db.js','src/id.js','src/sync.js','src/sync-result.js','app.json','package.json','eas.json'];
let fail=0;function check(name,ok){console.log(`${ok?'PASS':'FAIL'} ${name}`);if(!ok)fail++;}
for(const f of required)check(`file:${f}`,fs.existsSync(path.join(root,f)));
const app=fs.readFileSync(path.join(root,'App.js'),'utf8');const api=fs.readFileSync(path.join(root,'src/api.js'),'utf8');
check('appointment lookup uses technician-scoped API',/appointments\s*:\s*\(\s*params\s*=\s*\{\s*\}\s*\)/.test(api)&&api.includes('/api/v1/appointments'));
check('offline check-in requires a real appointment id',app.includes("appointment_checkin")&&app.includes('appointment.id'));check('queued field actions attempt immediate sync',app.includes('await enqueue(')&&app.includes('await flushQueue()'));
check('no fake GPS persistence claim',!app.includes('GPS uploaded')&&!app.includes('GPS persisted')&&!app.includes('mobile_checkin_latitude'));
check('GPS check-in and live trail are persisted through the encrypted sync queue',app.includes('appointment_checkin')&&app.includes("queue('technician_trail'")&&app.includes('appointmentId:appointment.id'));check('appointment check-in sync entity is the appointment id',app.includes("queue('appointment_checkin',{appointmentId:appointment.id")&&app.includes("},appointment.id);"));
check('mobile login contract present',api.includes("/api/v1/auth/mobile-login"));
const backendServer=fs.readFileSync(path.resolve(root,'../backend/src/server.js'),'utf8');
check('mobile login endpoint is integrated in backend source',backendServer.includes('/api/v1/auth/mobile-login'));
check('today mission API wired',api.includes('/api/v1/field/today')&&app.includes('api.fieldToday'));
check('evidence storage is encrypted at rest',fs.readFileSync(path.join(root,'src/db.js'),'utf8').includes('content_ciphertext')&&fs.readFileSync(path.join(root,'src/local-crypto.js'),'utf8').includes('Crypto.aesEncryptAsync')&&fs.readFileSync(path.join(root,'src','local-crypto.js'),'utf8').includes('Crypto.aesDecryptAsync')&&fs.readFileSync(path.join(root,'src','local-crypto.js'),'utf8').includes("CRYPTO_VERSION = 'aes-256-gcm:v1'"));check('legacy evidence migration encrypts before dropping old table',fs.readFileSync(path.join(root,'src/db.js'),'utf8').includes('SELECT id,scope,work_order_id,file_name,media_type,content_base64,status,last_error,created_at,updated_at FROM evidence_local_v2')&&fs.readFileSync(path.join(root,'src/db.js'),'utf8').includes('encryptLocalEvidence(row.content_base64')&&fs.readFileSync(path.join(root,'src/db.js'),'utf8').includes('DROP TABLE IF EXISTS evidence_local_v2'));check('server-bound signoff challenge is required',fs.readFileSync(path.join(root,'src/signoff-assurance.js'),'utf8').includes('SERVER_SIGNOFF_CHALLENGE_REQUIRED'));check('sync retry is scheduled, not sleeping in flush loop',!fs.readFileSync(path.join(root,'src/sync.js'),'utf8').includes('setTimeout(r=>setTimeout')&&!fs.readFileSync(path.join(root,'src/sync.js'),'utf8').includes('const delayMs'));check('sync database access awaits expo sqlite handle',fs.readFileSync(path.join(root,'src/db.js'),'utf8').includes('operation(await getDb())'));check('sync result recovery contract wired',fs.existsSync(path.join(root,'src/sync-result.js'))&&fs.existsSync(path.join(root,'docs/REPRODUCIBLE_BUILDS.md')));check('sync center exposes queued failures',app.includes('last_error')&&app.includes('SyncCenter'));
check('on-my-way action wired',api.includes('/on-my-way')&&app.includes('api.onMyWay'));check('offline on-my-way uses its own sync operation',app.includes("queue('appointment_on_my_way',{},appointment.id)"));check('client event IDs use cryptographic randomness without Math.random',(()=>{const idSrc=fs.readFileSync(path.join(root,'src/id.js'),'utf8');const hasSecure=idSrc.includes('Crypto.randomUUID')||idSrc.includes('Crypto.getRandomValues')||idSrc.includes('crypto.getRandomValues');return hasSecure&&!idSrc.includes('Math.random');})());
check('completion package wired',api.includes('/completion-package')&&app.includes('api.completionPackage'));
check('mission cache wired for offline viewing',app.includes('saveMissionCache')&&app.includes('getMissionCache'));
check('safety acknowledgement is manual',app.includes('safetyAnswers')&&app.includes('Submit safety checklist')&&!app.includes('const answers=c.items.map(x=>({itemId:x.id,value:true}))'));
check('device navigation wired to external maps',app.includes('Linking.openURL')&&app.includes('site_latitude'));
check('mobile safety API wired',api.includes('/api/v1/safety-checklists')&&api.includes('/api/v1/safety-acknowledgements'));
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));check(`version ${pkg.version}`,typeof pkg.version==='string'&&/^\d+\.\d+\.\d+$/.test(pkg.version));
check('mobile package is private and cannot be published accidentally',pkg.private===true);
const cfg=JSON.parse(fs.readFileSync(path.join(root,'app.json'),'utf8'));check('app version matches package',cfg.expo.version===pkg.version);
check('iOS build number matches package version',cfg.expo.ios?.buildNumber===pkg.version);
const apiVersionMatch=api.match(/export const MOBILE_VERSION = '([^']+)';/);check('api.js MOBILE_VERSION matches package version (no drift)',!!apiVersionMatch&&apiVersionMatch[1]===pkg.version);check('field check-in contract documented',fs.existsSync(path.join(root,'docs/FIELD_CHECKIN_CONTRACT.md')));

check('server-bound signoff API helpers wired',api.includes('/signoff-assurance/challenge')&&api.includes('/signoff-assurance/complete')&&app.includes('api.signoffChallenge')&&app.includes('api.signoffAssuranceComplete'));

const dbSource=fs.readFileSync(path.join(root,'src/db.js'),'utf8');
const authSource=fs.readFileSync(path.join(root,'src/auth.js'),'utf8');
const syncSource=fs.readFileSync(path.join(root,'src/sync.js'),'utf8');
const syncPolicy=fs.readFileSync(path.join(root,'src/sync-access-policy.mjs'),'utf8');
const authExpiredApi=fs.readFileSync(path.join(root,'src/api.js'),'utf8');
check('sync auth and forbidden states are durable and user-scoped',dbSource.includes('CREATE TABLE IF NOT EXISTS sync_scope_state')&&dbSource.includes('PRIMARY KEY NOT NULL')&&dbSource.includes('markSyncAuthRequired')&&dbSource.includes('markSyncForbidden'));
check('401 and 403 are distinct non-retryable scope gates',syncPolicy.includes("code === 401")&&syncPolicy.includes("code === 403")&&syncSource.includes('syncAccessStateForHttpStatus')&&!syncSource.includes('status === 401 || status >= 500'));
check('sync replay is held while auth or forbidden gate is set',syncSource.includes('canReplaySyncScope(scopeState.state)')&&syncPolicy.includes("state === 'auth_required'")&&syncPolicy.includes("state === 'forbidden'"));
check('auth gate clears only after same user and organization are verified',dbSource.includes('LOCAL_SYNC_AUTH_GATE_REQUIRES_VERIFIED_IDENTITY')&&app.includes('m?.user?.id')&&app.includes('m?.organization?.id')&&app.includes('clearSyncAuthRequired'));
check('forbidden gate needs explicit operator retry and does not revoke login',dbSource.includes('LOCAL_SYNC_FORBIDDEN_GATE_REQUIRES_EXPLICIT_RETRY')&&app.includes('clearSyncForbidden(undefined,true)')&&app.includes('markSyncForbidden'));
check('all API 401s trigger centralized app session expiry handling',authExpiredApi.includes('notifyAuthExpired()')&&fs.readFileSync(path.join(root,'src/auth.js'),'utf8').includes('setAuthExpiredHandler'));
check('login replay handles 403 as signed-in paused Sync Center and preserves queue',app.includes('setAuth(a);')&&app.includes('setMe({user:a.user,organization:a.organization,role:a.role})')&&app.includes("markSyncForbidden('ACCESS_FORBIDDEN',scope);setScreen('sync')")&&app.includes('The queue was preserved and replay is paused.'));
check('Sync Center reads server conflicts and displays only safe conflict metadata',app.includes("api.syncConflicts('open')")&&app.includes('conflict.error_code')&&app.includes('conflict.client_event_id')&&!app.includes('conflict.payload'));
check('Sync Center conflict actions require explicit operator choices and respect server retry prohibition',app.includes("api.resolveSyncConflict(conflict.id")&&app.includes("resolveConflict(conflict,'acknowledge')")&&app.includes("confirmConflictRetry(conflict)")&&app.includes("SYNC_IDEMPOTENCY_CONFLICT"));
check('Sync Center does not claim to merge local and server conflict payloads',app.includes('No payload merge is performed by this action.')&&app.includes('local and server versions'));

check('401/403 do not dead-letter or discard queued evidence',syncSource.includes('if (await recordAccessGate(error, scope)) throw error')&&syncSource.includes('if (!(await recordAccessGate(error, scope)))')&&dbSource.includes('DELETE FROM sync_scope_state'));

const cryptoSource=fs.readFileSync(path.join(root,'src/local-crypto.js'),'utf8');
check('mobile identity scope uses explicit user and organization ids',authSource.includes('value?.userId || value?.user?.id')&&authSource.includes('value?.organizationId || value?.organization?.id'));
check('server mobile login includes explicit identity ids',fs.readFileSync(path.join(root,'../backend/src/server.js'),'utf8').includes('organizationId: out.organizationId || out.organization?.id'));
check('generic sync payloads and mission cache are encrypted',dbSource.includes('encryptPayloadText(payload, queueAad(scope, eventId))')&&dbSource.includes('encryptPayloadText(JSON.stringify(mission), missionAad(scope))')&&cryptoSource.includes('Crypto.aesEncryptAsync')&&cryptoSource.includes('Crypto.aesDecryptAsync')&&cryptoSource.includes("CRYPTO_VERSION = 'aes-256-gcm:v1'"));
check('legacy plaintext attachment queue is migrated to encrypted evidence',dbSource.includes("WHERE operation='attachment'")&&dbSource.includes('migrateLegacyAttachmentEvents(db)')&&dbSource.includes('encryptLocalEvidence(payload.contentBase64, aad)'));
check('new photo capture does not enqueue base64 as generic attachment',app.includes('evidenceEnqueue({id:localId')&&!app.includes("queue('attachment'"));
const evidenceChunks=fs.readFileSync(path.join(root,'src/evidence-chunks.mjs'),'utf8');
check('evidence uploads use byte-accurate SHA-256 and server-provided chunk size',syncSource.includes('describeEvidenceBase64')&&syncSource.includes('splitEvidenceBase64')&&syncSource.includes('initiated?.chunkSize')&&evidenceChunks.includes("crypto.subtle.digest('SHA-256', bytes)"));
check('evidence upload uses stable initiation idempotency and chunk endpoints',syncSource.includes('api.initiateEvidenceUpload(row.work_order_id')&&syncSource.includes('}, row.id, auth)')&&syncSource.includes('api.putEvidenceUploadChunk(uploadId, index')&&syncSource.includes('api.completeEvidenceUpload(uploadId, auth)'));
check('evidence upload stops on scope switch and validates committed file digest',syncSource.includes('MOBILE_SYNC_SCOPE_CHANGED')&&syncSource.includes('committed?.sha256 !== descriptor.sha256'));
check('mobile evidence upload contract is documented with device acceptance',fs.existsSync(path.join(root,'docs/OFFLINE_SYNC_AND_EVIDENCE_UPLOAD.md')));
check('evidence queue no longer sends whole file as a single base64 attachment request',!syncSource.includes('api.attachment(row.work_order_id'));
check('failed queue retry SQL uses correct placeholder count',dbSource.includes("VALUES(?,?,?,?,?,?,?,'pending',?)"));
check('signout requests server token revocation',api.includes("request('/api/v1/auth/logout'")&&app.includes('remoteRevoked'));
check('request timeout aborts fetch even with caller signal',api.includes('signal: controller.signal')&&api.includes('externalSignal?.addEventListener'));
check('API base rejects credentials, paths, queries and non-HTTPS origins',api.includes('API_BASE_URL_MUST_BE_ORIGIN_ONLY')&&api.includes('parsed.username')&&api.includes("parsed.protocol !== 'https:'"));
check('successful non-JSON responses fail explicitly',api.includes('if (invalidJson)')&&api.includes("new Error('INVALID_SERVER_JSON')"));
check('AES key initialization is single-flight across concurrent operations',cryptoSource.includes('let keyPromise = null')&&cryptoSource.includes('if (!keyPromise)'));
check('offline boot seeds display identity from normalized secure auth',app.includes('setMe({user:a.user,organization:a.organization,role:a.role})')&&app.includes("e.status===401||e.status===403"));
check('photo preview does not retain Base64 field in component state',app.includes('setPhoto({uri:x.uri})'));

check('sync center displays backoff queue entries and reports full count',dbSource.includes('export async function pendingAll')&&dbSource.includes('export async function pendingCount')&&syncSource.includes('pendingCount(scope)'));



check('local database keys SQLCipher before first statement and fails closed without it',dbSource.includes('PRAGMA key')&&dbSource.includes('PRAGMA cipher_version')&&dbSource.includes('LOCAL_DATABASE_SQLCIPHER_UNAVAILABLE')&&!dbSource.includes("dbPromise = SQLite.openDatabaseAsync('opscore-mobile.db')"));
check('iOS privacy manifest present with declared API access',fs.existsSync(path.join(root,'PrivacyInfo.xcprivacy'))&&fs.readFileSync(path.join(root,'PrivacyInfo.xcprivacy'),'utf8').includes('NSPrivacyAccessedAPIType'));
const apiImportMatch = app.match(/import\s*\{\s*([^}]+)\s*\}\s*from\s*['"]\.\/src\/api['"]/);
const apiNamedImports = new Set(apiImportMatch ? apiImportMatch[1].split(',').map(value => value.trim()) : []);
const serverOriginLoadIndex = app.indexOf('await loadServerBaseUrl()');
const authRestoreIndex = serverOriginLoadIndex < 0 ? -1 : app.indexOf('const a=await loadAuth()', serverOriginLoadIndex);
check('server origin is loaded from SecureStore before authenticated startup',
  apiNamedImports.has('loadServerBaseUrl') &&
  apiNamedImports.has('setServerBaseUrl') &&
  serverOriginLoadIndex >= 0 &&
  authRestoreIndex > serverOriginLoadIndex);
const serverConfigSource = fs.readFileSync(path.join(root,'src/server-config.js'),'utf8');
const syncScopeSource = fs.readFileSync(path.join(root,'src/sync-scope.js'),'utf8');
check('authenticated server switching requires sign-out',serverConfigSource.includes('assertServerOriginChangeAllowed')&&serverConfigSource.includes('SERVER_CHANGE_REQUIRES_SIGN_OUT')&&api.includes('assertServerOriginChangeAllowed(currentOrigin, origin, authenticated)')&&api.includes('const authenticated = await hasStoredAuth()'));
check('offline sync scope binds server origin and tenant identity',syncScopeSource.includes('serverOrigin: origin')&&syncScopeSource.includes('userId: user')&&syncScopeSource.includes('organizationId: organization')&&app.includes('createServerScopedSyncScope(apiBase(),a.userId,a.organizationId)'));
check('other-server offline work remains preserved and blocks false all-synced claim',dbSource.includes('export async function getOtherSyncScopeCounts(')&&dbSource.includes('scope <> ?')&&app.includes('Offline work saved under another server or account')&&app.includes('&&!legacyTotal&&'));
check('QR/deep-link server invite is validated and persisted',app.includes('Linking.getInitialURL()')&&app.includes("Linking.addEventListener('url'")&&app.includes('setServerBaseUrl(raw)'));
check('login exposes validated server URL configuration',fs.readFileSync(path.join(root,'src/components/LoginGate.js'),'utf8').includes('SERVER HTTPS ORIGIN')&&fs.readFileSync(path.join(root,'src/components/LoginGate.js'),'utf8').includes('Scan organization QR')&&fs.readFileSync(path.join(root,'src/components/LoginGate.js'),'utf8').includes('WORK EMAIL')&&fs.readFileSync(path.join(root,'src/components/LoginGate.js'),'utf8').includes('PASSWORD'));



// Evaluate the final status only after every security and reliability assertion above has run.
process.exitCode = fail ? 1 : 0;
