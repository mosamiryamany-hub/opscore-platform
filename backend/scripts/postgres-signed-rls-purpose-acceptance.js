'use strict';

const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
const { openPgDatabaseSync, runWithRequest } = require('../src/pg-database-sync');
const { hashToken } = require('../src/security');
const { createSignedRlsSessionContext } = require('../src/signed-tenant-context');

function required(name) {
  const value = String(process.env[name] || '').trim();
  if (!value) throw new Error(name + '_REQUIRED');
  return value;
}
function quoteProbe(value) {
  if (!/^opscore_rls_purpose_[a-f0-9]{12}$/.test(value)) throw new Error('PROBE_TABLE_NAME_INVALID');
  return '"' + value + '"';
}

async function main() {
  const ownerUrl = required('OPSC_TENANT_CONTEXT_OWNER_URL');
  const runtimeUrl = required('OPSC_PG_ACCEPTANCE_URL');
  const tableName = 'opscore_rls_purpose_' + crypto.randomBytes(6).toString('hex');
  const table = quoteProbe(tableName);
  const tenantA = 'rls-purpose-tenant-a-' + crypto.randomUUID();
  const tenantB = 'rls-purpose-tenant-b-' + crypto.randomUUID();
  const userA = 'rls-purpose-user-a-' + crypto.randomUUID();
  const sessionA = 'rls-purpose-session-a-' + crypto.randomUUID();
  const sessionToken = crypto.randomBytes(32).toString('base64url');
  const apiKeyId = 'rls-purpose-key-' + crypto.randomUUID();
  const apiKeySecret = crypto.randomBytes(64).toString('base64url');
  const created = new Date().toISOString();
  const expiry = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const owner = new Client({ connectionString: ownerUrl });
  const rawRuntime = new Client({ connectionString: runtimeUrl });
  let db = null;
  let createdTable = false;
  let fixtureStarted = false;
  const result = {
    schemaVersion: 'opscore.signed-rls-purpose-acceptance.v1',
    status: 'FAIL',
    rawGucForgery: 'NOT_RUN',
    rawGucWrite: 'NOT_RUN',
    validPurposes: [],
    liveFieldSession: 'NOT_RUN',
    immutableSignedIdentity: 'NOT_RUN',
    negativeAssertionMatrix: [],
    keyLifecycle: [],
    crossTenantWrite: 'NOT_RUN',
    cleanup: 'NOT_RUN'
  };

  try {
    await owner.connect();
    await rawRuntime.connect();

    const role = await rawRuntime.query(
      "SELECT current_user AS role, r.rolsuper, r.rolbypassrls FROM pg_roles r WHERE r.rolname=current_user"
    );
    assert.equal(role.rows[0].role, 'opscore_runtime');
    assert.equal(role.rows[0].rolsuper, false);
    assert.equal(role.rows[0].rolbypassrls, false);

    await owner.query('CREATE TABLE public.' + table + ' (id text PRIMARY KEY, organization_id text NOT NULL)');
    createdTable = true;
    await owner.query('ALTER TABLE public.' + table + ' ENABLE ROW LEVEL SECURITY');
    await owner.query('ALTER TABLE public.' + table + ' FORCE ROW LEVEL SECURITY');
    await owner.query(
      'CREATE POLICY signed_purpose_tenant_boundary ON public.' + table +
      ' FOR ALL TO opscore_runtime USING (organization_id = public.opscore_current_tenant())' +
      ' WITH CHECK (organization_id = public.opscore_current_tenant())'
    );
    await owner.query('GRANT SELECT, INSERT ON TABLE public.' + table + ' TO opscore_runtime');
    await owner.query(
      'INSERT INTO public.' + table + '(id,organization_id) VALUES($1,$2),($3,$4)',
      ['seed-a', tenantA, 'seed-b', tenantB]
    );

    // A direct runtime connection can set all three legacy GUCs, but no valid
    // signed assertion exists on this backend. RLS must therefore see no identity.
    await rawRuntime.query('BEGIN');
    fixtureStarted = true;
    await rawRuntime.query(
      "SELECT set_config('app.tenant_id',$1,true), set_config('app.user_id',$2,true), set_config('app.access_mode','backoffice',true)",
      [tenantA, userA]
    );
    const rawProbe = await rawRuntime.query(
      'SELECT public.opscore_current_tenant() AS tenant, public.opscore_current_user() AS user_id, public.opscore_access_mode() AS mode, (SELECT count(*)::int FROM public.' + table + ') AS visible_rows'
    );
    assert.equal(rawProbe.rows[0].tenant, null);
    assert.equal(rawProbe.rows[0].user_id, null);
    assert.equal(rawProbe.rows[0].mode, '');
    assert.equal(rawProbe.rows[0].visible_rows, 0);
    let rawInsertDenied = false;
    try {
      await rawRuntime.query(
        'INSERT INTO public.' + table + '(id,organization_id) VALUES($1,$2)',
        ['raw-guc-forged-insert', tenantA]
      );
    } catch (error) {
      rawInsertDenied = error && error.code === '42501';
    }
    assert.equal(rawInsertDenied, true);
    await rawRuntime.query('ROLLBACK');
    fixtureStarted = false;
    result.rawGucForgery = 'PASS';
    result.rawGucWrite = 'PASS';

    // Create a real, short-lived server session fixture for the field-purpose gate.
    await owner.query(
      'INSERT INTO public.organizations(id,name,created_at) VALUES($1,$2,$3)',
      [tenantA, 'RLS purpose acceptance tenant', created]
    );
    await owner.query(
      'INSERT INTO public.users(id,email,password_hash,status,created_at) VALUES($1,$2,$3,$4,$5)',
      [userA, 'rls-purpose-' + crypto.randomUUID() + '@acceptance.invalid', 'acceptance-only-not-a-login-hash', 'active', created]
    );
    await owner.query(
      'INSERT INTO public.memberships(user_id,organization_id,role,created_at) VALUES($1,$2,$3,$4)',
      [userA, tenantA, 'owner', created]
    );
    await owner.query(
      "INSERT INTO public.organization_governance(organization_id,status,reason,changed_by,changed_at,version) VALUES($1,'active','rls purpose acceptance',$2,$3,1)",
      [tenantA, userA, created]
    );
    await owner.query(
      'INSERT INTO public.sessions(id,user_id,organization_id,token_hash,expires_at,created_at) VALUES($1,$2,$3,$4,$5,$6)',
      [sessionA, userA, tenantA, hashToken(sessionToken), expiry, created]
    );
    await owner.query(
      'INSERT INTO public.api_keys(id,organization_id,name,key_prefix,key_hash,scopes_json,expires_at,revoked_at,created_by,created_at,last_used_at) VALUES($1,$2,$3,$4,$5,$6,$7,NULL,$8,$9,NULL)',
      [apiKeyId, tenantA, 'RLS purpose acceptance key', apiKeySecret.slice(0, 10), hashToken(apiKeySecret), '["read"]', expiry, userA, created]
    );

    db = openPgDatabaseSync(runtimeUrl);
    await runWithRequest(async () => {
      db.setSession({ tenantId: tenantA, userId: userA, sessionId: sessionA, accessMode: 'field' });
      const identity = db.prepare(
        'SELECT public.opscore_current_tenant() AS tenant, public.opscore_current_user() AS user_id, public.opscore_access_mode() AS mode, (SELECT count(*)::int FROM public.' + table + ') AS visible_rows'
      ).get();
      assert.equal(identity.tenant, tenantA);
      assert.equal(identity.user_id, userA);
      assert.equal(identity.mode, 'field');
      assert.equal(identity.visible_rows, 1);
      result.liveFieldSession = 'PASS';
  
      // Raw GUC tampering cannot replace the signed field tenant/user/purpose on
      // the same PostgreSQL backend.
      db.exec('BEGIN');
      try {
        db.prepare(
          "SELECT set_config('app.tenant_id',$1,true), set_config('app.user_id',$2,true), set_config('app.access_mode','backoffice',true)"
        ).get(tenantB, 'attacker-controlled-user');
        const stable = db.prepare(
          'SELECT public.opscore_current_tenant() AS tenant, public.opscore_current_user() AS user_id, public.opscore_access_mode() AS mode, (SELECT count(*)::int FROM public.' + table + ') AS visible_rows'
        ).get();
        assert.equal(stable.tenant, tenantA);
        assert.equal(stable.user_id, userA);
        assert.equal(stable.mode, 'field');
        assert.equal(stable.visible_rows, 1);
        db.exec('COMMIT');
      } catch (error) {
        try { db.exec('ROLLBACK'); } catch (_) {}
        throw error;
      }
  
    });
    result.immutableSignedIdentity = 'PASS';

    // Exercise verifier negatives with correctly signed assertions whose claims
    // are invalid for this exact backend/transaction/request or are expired.
    const signingEnv = {
      OPSC_TENANT_CONTEXT_HMAC_KEY: required('OPSC_TENANT_CONTEXT_HMAC_KEY'),
      OPSC_TENANT_CONTEXT_KEY_ID: required('OPSC_TENANT_CONTEXT_KEY_ID')
    };
    async function probeSignedAssertion(label, options = {}) {
      await rawRuntime.query('BEGIN');
      try {
        const identityRow = (await rawRuntime.query(
          'SELECT pg_backend_pid()::int AS backend_pid, pg_current_xact_id()::text AS transaction_id'
        )).rows[0];
        const requestId = crypto.randomUUID();
        const signed = createSignedRlsSessionContext({
          tenantId: tenantA,
          userId: userA,
          sessionId: sessionA,
          accessMode: 'field',
          backendPid: options.backendPid === undefined ? identityRow.backend_pid : options.backendPid,
          transactionId: options.transactionId === undefined ? identityRow.transaction_id : options.transactionId,
          requestId,
          env: options.env || signingEnv,
          nowMs: options.nowMs === undefined ? Date.now() : options.nowMs
        });
        let payload = signed.payload;
        if (options.claimMutation) {
          const claims = JSON.parse(payload);
          options.claimMutation(claims);
          payload = JSON.stringify(claims);
        }
        const signature = options.signatureMutation
          ? options.signatureMutation(signed.signature)
          : signed.signature;
        const boundRequestId = options.boundRequestId || requestId;
        await rawRuntime.query(
          "SELECT set_config('app.signed_context_payload',$1,true), " +
          "set_config('app.signed_context_signature',$2,true), " +
          "set_config('app.signed_context_request_id',$3,true), " +
          "set_config('app.tenant_id',$4,true), set_config('app.user_id',$5,true), " +
          "set_config('app.access_mode','field',true)",
          [payload, signature, boundRequestId, tenantA, userA]
        );
        const row = (await rawRuntime.query(
          'SELECT public.opscore_current_tenant() AS tenant, public.opscore_current_user() AS user_id, public.opscore_access_mode() AS mode'
        )).rows[0];
        await rawRuntime.query('ROLLBACK');
        return { label, row };
      } catch (error) {
        try { await rawRuntime.query('ROLLBACK'); } catch (_) {}
        throw error;
      }
    }
    const pastNow = Date.now() - (5 * 60 * 1000);
    const negativeProbes = [
      await probeSignedAssertion('expired', { nowMs: pastNow }),
      await probeSignedAssertion('forged-signature', {
        signatureMutation: (signature) => (signature[0] === '0' ? '1' : '0') + signature.slice(1)
      }),
      await probeSignedAssertion('altered-tenant', {
        claimMutation: (claims) => { claims.tenant_id = tenantB; }
      }),
      await probeSignedAssertion('altered-purpose', {
        claimMutation: (claims) => { claims.purpose = 'backoffice_operation'; }
      }),
      await probeSignedAssertion('wrong-backend-pid', {
        backendPid: 2147483647
      }),
      await probeSignedAssertion('wrong-transaction-id', {
        transactionId: '1'
      }),
      await probeSignedAssertion('wrong-request-id', {
        boundRequestId: crypto.randomUUID()
      })
    ];
    for (const probe of negativeProbes) {
      assert.equal(probe.row.tenant, null, probe.label + '_TENANT_ACCEPTED');
      assert.equal(probe.row.user_id, null, probe.label + '_USER_ACCEPTED');
      assert.equal(probe.row.mode, '', probe.label + '_MODE_ACCEPTED');
      result.negativeAssertionMatrix.push(probe.label + ':PASS');
    }

    // A valid transaction-bound assertion cannot be replayed in a later transaction
    // on the same backend, even when its signature and request ID are unchanged.
    await rawRuntime.query('BEGIN');
    const replayIdentity = (await rawRuntime.query(
      'SELECT pg_backend_pid()::int AS backend_pid, pg_current_xact_id()::text AS transaction_id'
    )).rows[0];
    const replayRequestId = crypto.randomUUID();
    const replayAssertion = createSignedRlsSessionContext({
      tenantId: tenantA, userId: userA, sessionId: sessionA, accessMode: 'field',
      backendPid: replayIdentity.backend_pid,
      transactionId: replayIdentity.transaction_id,
      requestId: replayRequestId, env: signingEnv
    });
    await rawRuntime.query(
      "SELECT set_config('app.signed_context_payload',$1,true), set_config('app.signed_context_signature',$2,true), " +
      "set_config('app.signed_context_request_id',$3,true), set_config('app.tenant_id',$4,true), " +
      "set_config('app.user_id',$5,true), set_config('app.access_mode','field',true)",
      [replayAssertion.payload, replayAssertion.signature, replayRequestId, tenantA, userA]
    );
    const originalTransactionIdentity = (await rawRuntime.query(
      'SELECT public.opscore_current_tenant() AS tenant'
    )).rows[0];
    assert.equal(originalTransactionIdentity.tenant, tenantA, 'VALID_TRANSACTION_ASSERTION_REJECTED');
    await rawRuntime.query('COMMIT');
    await rawRuntime.query('BEGIN');
    await rawRuntime.query(
      "SELECT set_config('app.signed_context_payload',$1,true), set_config('app.signed_context_signature',$2,true), " +
      "set_config('app.signed_context_request_id',$3,true), set_config('app.tenant_id',$4,true), " +
      "set_config('app.user_id',$5,true), set_config('app.access_mode','field',true)",
      [replayAssertion.payload, replayAssertion.signature, replayRequestId, tenantA, userA]
    );
    const replayedTransactionIdentity = (await rawRuntime.query(
      'SELECT public.opscore_current_tenant() AS tenant, public.opscore_current_user() AS user_id, public.opscore_access_mode() AS mode'
    )).rows[0];
    assert.equal(replayedTransactionIdentity.tenant, null, 'TRANSACTION_ASSERTION_REPLAY_ACCEPTED');
    assert.equal(replayedTransactionIdentity.user_id, null, 'TRANSACTION_ASSERTION_REPLAY_USER_ACCEPTED');
    assert.equal(replayedTransactionIdentity.mode, '', 'TRANSACTION_ASSERTION_REPLAY_MODE_ACCEPTED');
    await rawRuntime.query('ROLLBACK');
    result.negativeAssertionMatrix.push('transaction-replay:PASS');
    result.negativeAssertionMatrixStatus = 'PASS';

    // Disposable-database key lifecycle drill only. Never read or rotate a
    // production key: these random keys exist only in this isolated acceptance DB.
    const oldKeyId = 'stage2-overlap-old-' + crypto.randomUUID();
    const newKeyId = 'stage2-overlap-new-' + crypto.randomUUID();
    const oldKeyHex = crypto.randomBytes(32).toString('hex');
    const newKeyHex = crypto.randomBytes(32).toString('hex');
    const oldKeyEnv = { OPSC_TENANT_CONTEXT_HMAC_KEY: oldKeyHex, OPSC_TENANT_CONTEXT_KEY_ID: oldKeyId };
    const newKeyEnv = { OPSC_TENANT_CONTEXT_HMAC_KEY: newKeyHex, OPSC_TENANT_CONTEXT_KEY_ID: newKeyId };
    const hasDefinerMembership = (await owner.query(
      "SELECT pg_has_role(current_user, 'opscore_auth_definer', 'MEMBER') AS allowed"
    )).rows[0].allowed;
    assert.equal(hasDefinerMembership, true, 'HMAC_KEY_TEST_ROLE_MEMBERSHIP_REQUIRED');
    let testKeysCreated = false;
    try {
      await owner.query('SET ROLE opscore_auth_definer');
      await owner.query(
        'INSERT INTO opscore_security.context_hmac_keys(key_id,secret,enabled,not_before,not_after) ' +
        'VALUES ($1,$2,true,clock_timestamp() - interval \'5 minutes\',clock_timestamp() + interval \'2 minutes\'), ' +
        '($3,$4,true,clock_timestamp() - interval \'5 minutes\',NULL)',
        [oldKeyId, Buffer.from(oldKeyHex, 'hex'), newKeyId, Buffer.from(newKeyHex, 'hex')]
      );
      testKeysCreated = true;
      await owner.query('RESET ROLE');

      const oldOverlap = await probeSignedAssertion('old-key-overlap', { env: oldKeyEnv });
      const newOverlap = await probeSignedAssertion('new-key-overlap', { env: newKeyEnv });
      assert.equal(oldOverlap.row.tenant, tenantA, 'OLD_KEY_OVERLAP_REJECTED');
      assert.equal(newOverlap.row.tenant, tenantA, 'NEW_KEY_OVERLAP_REJECTED');
      result.keyLifecycle.push('dual-key-overlap:PASS');

      await owner.query('SET ROLE opscore_auth_definer');
      await owner.query(
        "UPDATE opscore_security.context_hmac_keys SET not_after = clock_timestamp() - interval '1 second' WHERE key_id=$1",
        [oldKeyId]
      );
      await owner.query('RESET ROLE');
      const expiredOld = await probeSignedAssertion('old-key-expired', { env: oldKeyEnv });
      const activeNew = await probeSignedAssertion('new-key-after-old-expiry', { env: newKeyEnv });
      assert.equal(expiredOld.row.tenant, null, 'EXPIRED_OLD_KEY_ACCEPTED');
      assert.equal(activeNew.row.tenant, tenantA, 'NEW_KEY_REJECTED_AFTER_OLD_EXPIRY');
      result.keyLifecycle.push('old-key-expiry:PASS');

      await owner.query('SET ROLE opscore_auth_definer');
      await owner.query(
        "UPDATE opscore_security.context_hmac_keys SET not_after=NULL, enabled=false WHERE key_id=$1",
        [oldKeyId]
      );
      await owner.query('RESET ROLE');
      const revokedOld = await probeSignedAssertion('old-key-revoked', { env: oldKeyEnv });
      assert.equal(revokedOld.row.tenant, null, 'REVOKED_OLD_KEY_ACCEPTED');
      result.keyLifecycle.push('old-key-revocation:PASS');

      await owner.query('SET ROLE opscore_auth_definer');
      await owner.query(
        "UPDATE opscore_security.context_hmac_keys SET not_before=clock_timestamp() + interval '5 minutes' WHERE key_id=$1",
        [newKeyId]
      );
      await owner.query('RESET ROLE');
      const notYetActive = await probeSignedAssertion('new-key-not-before', { env: newKeyEnv });
      assert.equal(notYetActive.row.tenant, null, 'FUTURE_KEY_ACCEPTED');
      result.keyLifecycle.push('not-before-enforcement:PASS');
    } finally {
      try { await owner.query('RESET ROLE'); } catch (_) {}
      if (testKeysCreated) {
        try {
          await owner.query('SET ROLE opscore_auth_definer');
          await owner.query('DELETE FROM opscore_security.context_hmac_keys WHERE key_id = ANY($1::text[])', [[oldKeyId, newKeyId]]);
          await owner.query('RESET ROLE');
        } catch (cleanupError) {
          result.keyLifecycle.push('cleanup-failed:' + String(cleanupError && (cleanupError.code || cleanupError.message) || cleanupError).slice(0, 80));
        }
      }
    }
    result.keyLifecycleStatus = result.keyLifecycle.some(x => x.startsWith('cleanup-failed:')) ? 'FAIL' : 'PASS';

    await runWithRequest(async () => {
      db.setSession({ tenantId: tenantA, userId: userA, sessionId: sessionA, accessMode: 'field' });
      db.prepare('INSERT INTO public.' + table + '(id,organization_id) VALUES(?,?)').run('signed-own-write', tenantA);
      let crossTenantDenied = false;
      try {
        db.prepare('INSERT INTO public.' + table + '(id,organization_id) VALUES(?,?)').run('signed-cross-tenant-write', tenantB);
      } catch (error) {
        crossTenantDenied = error && error.code === '42501';
      }
      assert.equal(crossTenantDenied, true);
      result.crossTenantWrite = 'PASS';
    });

    // Purpose-specific assertions use separate request scopes so one request
    // cannot change its signed authorization mode after it has been bound.
    for (const mode of ['auth', 'system', 'backoffice']) {
      await runWithRequest(async () => {
        db.setSession({ tenantId: tenantA, userId: userA, accessMode: mode });
        const row = db.prepare(
          'SELECT public.opscore_current_tenant() AS tenant, public.opscore_current_user() AS user_id, public.opscore_access_mode() AS mode'
        ).get();
        assert.equal(row.tenant, tenantA, mode + '_tenant');
        assert.equal(row.user_id, userA, mode + '_user');
        assert.equal(row.mode, mode, mode + '_mode');
        result.validPurposes.push(mode);
      });
    }
    await runWithRequest(async () => {
      db.setSession({ tenantId: tenantA, userId: userA, apiKeyId, accessMode: 'field' });
      const apiKeyIdentity = db.prepare(
        'SELECT public.opscore_current_tenant() AS tenant, public.opscore_current_user() AS user_id, public.opscore_access_mode() AS mode'
      ).get();
      assert.equal(apiKeyIdentity.tenant, tenantA);
      assert.equal(apiKeyIdentity.user_id, userA);
      assert.equal(apiKeyIdentity.mode, 'field');
      result.validPurposes.push('api_key');
    });

    result.validPurposes.push('field');

    await owner.query(
      'UPDATE public.sessions SET expires_at=$1 WHERE id=$2',
      [new Date(Date.now() - 60_000).toISOString(), sessionA]
    );
    await runWithRequest(async () => {
      db.setSession({ tenantId: tenantA, userId: userA, sessionId: sessionA, accessMode: 'field' });
      const expired = db.prepare(
        'SELECT public.opscore_current_tenant() AS tenant, public.opscore_current_user() AS user_id, public.opscore_access_mode() AS mode, (SELECT count(*)::int FROM public.' + table + ') AS visible_rows'
      ).get();
      assert.equal(expired.tenant, null);
      assert.equal(expired.user_id, null);
      assert.equal(expired.mode, '');
      assert.equal(expired.visible_rows, 0);
      result.expiredFieldSession = 'PASS';
    });

    await owner.query('DELETE FROM public.sessions WHERE id=$1', [sessionA]);
    await runWithRequest(async () => {
      db.setSession({ tenantId: tenantA, userId: userA, sessionId: sessionA, accessMode: 'field' });
      const revoked = db.prepare(
        'SELECT public.opscore_current_tenant() AS tenant, public.opscore_current_user() AS user_id, public.opscore_access_mode() AS mode, (SELECT count(*)::int FROM public.' + table + ') AS visible_rows'
      ).get();
      assert.equal(revoked.tenant, null);
      assert.equal(revoked.user_id, null);
      assert.equal(revoked.mode, '');
      assert.equal(revoked.visible_rows, 0);
      result.revokedFieldSession = 'PASS';
    });
    result.status = 'PASS';
  } finally {
    if (fixtureStarted) { try { await rawRuntime.query('ROLLBACK'); } catch (_) {} }
    if (db) { try { db.close(); } catch (_) { result.cleanup = 'FAIL_WORKER_CLOSE'; } }
    try {
      await owner.query('DELETE FROM public.sessions WHERE id=$1', [sessionA]);
      await owner.query('DELETE FROM public.api_keys WHERE id=$1', [apiKeyId]);
      await owner.query('DELETE FROM public.memberships WHERE user_id=$1 AND organization_id=$2', [userA, tenantA]);
      await owner.query('DELETE FROM public.users WHERE id=$1', [userA]);
      await owner.query('DELETE FROM public.organization_governance WHERE organization_id=$1', [tenantA]);
      await owner.query('DELETE FROM public.organizations WHERE id=$1', [tenantA]);
      if (createdTable) await owner.query('DROP TABLE IF EXISTS public.' + table);
      result.cleanup = 'PASS';
    } catch (error) {
      result.cleanup = 'FAIL:' + String(error && (error.code || error.message) || error).slice(0,120);
    }
    try { await owner.end(); } catch (_) {}
    try { await rawRuntime.end(); } catch (_) {}
  }

  const evidencePath = String(process.env.OPSC_SIGNED_RLS_PURPOSE_REPORT_PATH || '').trim();
  if (evidencePath) {
    const report = {
      schemaVersion: 'opscore.signed-rls-purpose-acceptance.v1',
      generatedAt: new Date().toISOString(),
      sourceCommit: process.env.GITHUB_SHA || null,
      status: result.status,
      cleanup: result.cleanup,
      negativeAssertionMatrixStatus: result.negativeAssertionMatrixStatus || 'NOT_RUN',
      negativeAssertionMatrix: result.negativeAssertionMatrix,
      keyLifecycleStatus: result.keyLifecycleStatus || 'NOT_RUN',
      keyLifecycle: result.keyLifecycle,
      validPurposes: result.validPurposes,
      rawGucForgery: result.rawGucForgery,
      rawGucWrite: result.rawGucWrite,
      liveFieldSession: result.liveFieldSession,
      immutableSignedIdentity: result.immutableSignedIdentity,
      crossTenantWrite: result.crossTenantWrite,
      revokedFieldSession: result.revokedFieldSession
    };
    const serialized = JSON.stringify(report, null, 2) + '\n';
    fs.mkdirSync(path.dirname(evidencePath), { recursive: true });
    fs.writeFileSync(evidencePath, serialized, 'utf8');
    fs.writeFileSync(evidencePath + '.sha256',
      crypto.createHash('sha256').update(serialized, 'utf8').digest('hex') +
      '  ' + path.basename(evidencePath) + '\n', 'utf8');
  }

  if (result.status !== 'PASS' || result.cleanup !== 'PASS' ||
      result.negativeAssertionMatrixStatus !== 'PASS' ||
      result.keyLifecycleStatus !== 'PASS' ||
      result.keyLifecycle.filter((entry) => entry.endsWith(':PASS')).length !== 4) {
    process.stderr.write('SIGNED_RLS_PURPOSE_ACCEPTANCE ' + JSON.stringify(result) + '\n');
    process.exitCode = 1;
  } else {
    process.stdout.write('SIGNED_RLS_PURPOSE_ACCEPTANCE ' + JSON.stringify(result) + '\n');
  }
}

main().catch(error => {
  process.stderr.write('SIGNED_RLS_PURPOSE_ACCEPTANCE_FAILED ' + String(error && (error.stack || error.message) || error) + '\n');
  process.exitCode = 1;
});
