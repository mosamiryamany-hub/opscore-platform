import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServerScopedSyncScope } from '../src/sync-scope.js';

const root = path.resolve(import.meta.dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const app = JSON.parse(read('app.json')).expo;
const pkg = JSON.parse(read('package.json'));
const sync = read('src/sync.js');
const db = read('src/db.js');
const scope = read('src/sync-scope.js');
const policy = read('src/sync-access-policy.mjs');
const contract = read('docs/OFFLINE_SYNC_AND_EVIDENCE_UPLOAD.md');

function has(text, fragment, message) {
  assert.ok(text.includes(fragment), message || `missing contract: ${fragment}`);
}

test('version and native permission declarations are explicit', () => {
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.equal(app.version, pkg.version);
  assert.equal(app.ios.buildNumber, pkg.version);
  assert.equal(app.android.versionCode, Number(pkg.version.split('.')[0]) * 1000000 + Number(pkg.version.split('.')[1]) * 1000 + Number(pkg.version.split('.')[2]) + 10000);
  for (const permission of ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'CAMERA']) {
    assert.ok(app.android.permissions.includes(permission));
  }
  assert.equal(app.plugins.find(p => Array.isArray(p) && p[0] === 'expo-sqlite')[1].useSQLCipher, true);
});

test('queue and evidence replay are idempotent and recover lost completion responses', () => {
  has(db, "INSERT OR IGNORE INTO sync_queue", 'queue enqueue must be replay-safe');
  has(db, "INSERT OR REPLACE INTO sync_queue", 'failed retry must preserve stable event identity');
  has(sync, 'row.id, auth', 'upload initiation must use stable local evidence idempotency key');
  has(sync, 'putEvidenceUploadChunk(uploadId, index', 'chunk replay must use stable upload/index');
  has(sync, "error?.message !== 'EVIDENCE_UPLOAD_CLOSED'", 'closed upload must enter lost-response recovery');
  has(sync, 'completeEvidenceUpload(uploadId, auth)', 'completion recovery must be idempotent');
  has(sync, "evidenceSetStatus(row.id, 'committed'", 'local commit follows server verification only');
  has(contract, 'response was lost', 'operational replay handling must be documented');
});

test('authorization expiry and identity recovery preserve queued work', () => {
  has(sync, "markSyncAuthRequired('SESSION_EXPIRED'", '401 must persist auth gate');
  has(sync, 'markSyncForbidden', '403 must persist forbidden gate');
  has(sync, 'if (await recordAccessGate(error, scope)) throw error;', 'auth boundary must stop replay');
  has(policy, 'same_identity_verified', 'auth gate requires same identity verification');
  has(policy, 'explicit_permission_retry', 'forbidden gate requires explicit retry');
  has(contract, 'without discarding queued events', 'contract must prohibit silent queue loss');
});

test('server, user and organization are all part of the isolation key', () => {
  has(scope, "schemaVersion: 'opscore.mobile-sync-scope.v2'", 'scope schema must be versioned');
  has(scope, 'serverOrigin: origin', 'server origin must be in scope');
  has(scope, 'userId: user', 'user identity must be in scope');
  has(scope, 'organizationId: organization', 'organization identity must be in scope');
  has(db, 'WHERE scope=?', 'reads must be scope constrained');
  has(db, 'WHERE scope=?', 'writes must be scope constrained');
  has(db, 'Never reinterpret old, unscoped mutations', 'legacy rows must not be assigned to a new identity');
});

test('mission cache and encrypted sync data are isolated by server, user and organization scope', () => {
  const tenantA = createServerScopedSyncScope('https://api.example.test', 'user-a', 'org-a');
  const tenantB = createServerScopedSyncScope('https://api.example.test', 'user-b', 'org-a');
  const organizationB = createServerScopedSyncScope('https://api.example.test', 'user-a', 'org-b');
  const serverB = createServerScopedSyncScope('https://api-alt.example.test', 'user-a', 'org-a');
  assert.equal(new Set([tenantA, tenantB, organizationB, serverB]).size, 4,
    'changing server, user or organization must produce a distinct local cache/queue scope');

  const db = read('src/db.js');
  has(db, 'function missionAad(scope)', 'mission cache encryption must use scope-bound associated data');
  has(db, '${scope}|mission-cache|v2', 'mission cache AAD must bind the full scope');
  has(db, 'INSERT OR REPLACE INTO mission_cache_v2(scope,payload_json,saved_at) VALUES(?,?,?)',
    'mission cache writes must persist the active scope as their primary key');
  has(db, 'SELECT payload_json FROM mission_cache_v2 WHERE scope=?',
    'mission cache reads must select only the active scope');
  has(db, 'decryptPayloadText(row.payload_json, missionAad(scope))',
    'mission cache decryption must reject ciphertext from a different scope');
  has(db, 'SELECT * FROM sync_queue WHERE status=\'pending\' AND scope=?',
    'offline queue reads must be scoped to the active identity');
  has(db, 'WHERE client_event_id=? AND scope=?',
    'queue mutations must require both event ID and scope');
  has(db, 'LOCAL_CACHE_SCOPE_MISMATCH',
    'legacy cache migration must fail closed on mismatched associated data');
});

test('SQLCipher key loss and migration fail closed without deleting source data', () => {
  has(db, 'PRAGMA key', 'database key must be applied before statements');
  has(db, 'LOCAL_DATABASE_SQLCIPHER_UNAVAILABLE', 'plaintext fallback must fail closed');
  has(db, 'nonmatching/corrupt candidate must not cause an unverified deletion', 'migration must preserve uncertain source rows');
  has(db, 'await db.runAsync(`DELETE FROM ${table}', 'source is deleted only after migration decision');
  has(contract, 'Physical-device acceptance is still required', 'source evidence must not be mistaken for device evidence');
});

test('offline-write policy is bounded and explicit', () => {
  has(contract, '5 MiB', 'evidence size limit must be explicit');
  has(db, 'LIMIT 100', 'regular queue batch limit must be explicit');
  has(db, 'LIMIT 20', 'evidence queue batch limit must be explicit');
  has(contract, 'does not queue authenticated browser writes', 'PWA write policy must be read-only');
  has(contract, 'merge remain blocked', 'unresolved conflicts must remain governed/manual');
});
