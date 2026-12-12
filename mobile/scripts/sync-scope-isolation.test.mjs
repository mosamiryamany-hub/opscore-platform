import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
// Item 118: the sync scope is the boundary that keeps one tenant's queue from the
// other's. These tests prove the three properties the item asks for on the code
// that runs on the device: identity isolation, no anonymous scope, and a scope that
// cannot be resumed, replayed or confused across organisations.
const require = createRequire(import.meta.url);
const {
  createServerScopedSyncScope,
  createLegacySyncScope,
  legacySyncScopeMatches
} = require('../src/sync-scope');

const ORG_A = 'org_aaaaaaaa-1111-2222-3333-444444444444';
const ORG_B = 'org_bbbbbbbb-5555-6666-7777-888888888888';
const USER_A = 'usr_aaaaaaaa';
const USER_B = 'usr_bbbbbbbb';
const SERVER_A = 'https://tenant-a.opscore.example';
const SERVER_B = 'https://tenant-b.opscore.example';

const scopeOf = (scope) => JSON.parse(scope);

test('item118: tenant A and tenant B never share a scope', () => {
  const a = createServerScopedSyncScope(SERVER_A, USER_A, ORG_A);
  const b = createServerScopedSyncScope(SERVER_B, USER_B, ORG_B);
  assert.notEqual(a, b);

  // Same server and same user, different organisation: still a different scope.
  const sameServerOtherOrg = createServerScopedSyncScope(SERVER_A, USER_A, ORG_B);
  assert.notEqual(a, sameServerOtherOrg);

  // Same organisation and user, different server: still a different scope.
  const otherServer = createServerScopedSyncScope(SERVER_B, USER_A, ORG_A);
  assert.notEqual(a, otherServer);
});

test('item118: a scope carries the identity it belongs to and nothing is inferred', () => {
  const scope = scopeOf(createServerScopedSyncScope(SERVER_A, USER_A, ORG_A));
  assert.equal(scope.organizationId, ORG_A);
  assert.equal(scope.userId, USER_A);
  assert.equal(scope.serverOrigin, SERVER_A);
  assert.equal(scope.schemaVersion, 'opscore.mobile-sync-scope.v2');
});

test('item118: the organisation identity is stable across repeated syncs', () => {
  const first = createServerScopedSyncScope(SERVER_A, USER_A, ORG_A);
  for (let i = 0; i < 5; i += 1) {
    assert.equal(createServerScopedSyncScope(SERVER_A, USER_A, ORG_A), first);
  }
  // A trailing slash or surrounding whitespace is the same deployment, not a new scope.
  assert.equal(createServerScopedSyncScope(SERVER_A + '/', ' ' + USER_A + ' ', ORG_A), first);
});

test('item118: no scope is created without both identities', () => {
  for (const [user, org] of [[null, ORG_A], [USER_A, null], ['', ORG_A], [USER_A, ''], ['   ', ORG_A]]) {
    assert.throws(() => createServerScopedSyncScope(SERVER_A, user, org), /MOBILE_SYNC_IDENTITY_REQUIRED/);
    assert.throws(() => createLegacySyncScope(user, org), /MOBILE_SYNC_IDENTITY_REQUIRED/);
  }
});

test('item118: a legacy scope cannot be reused by a different identity', () => {
  const stored = createLegacySyncScope(USER_A, ORG_A);
  assert.equal(legacySyncScopeMatches(stored, USER_A, ORG_A), true);
  assert.equal(legacySyncScopeMatches(stored, USER_B, ORG_A), false, 'another user must not resume this queue');
  assert.equal(legacySyncScopeMatches(stored, USER_A, ORG_B), false, 'another organisation must not resume this queue');
  assert.equal(legacySyncScopeMatches(stored, USER_B, ORG_B), false);
  assert.equal(legacySyncScopeMatches('', USER_A, ORG_A), false);
  assert.equal(legacySyncScopeMatches(stored, null, null), false);
});

test('item118: identifier shapes cannot collide into one scope', () => {
  // Before percent-encoding, ("a:b", "c") and ("a", "b:c") both produced "a:b:c",
  // which would have let two identities share one offline queue.
  const first = createLegacySyncScope('a:b', 'c');
  const second = createLegacySyncScope('a', 'b:c');
  assert.notEqual(first, second);
  assert.equal(legacySyncScopeMatches(first, 'a:b', 'c'), true);
  assert.equal(legacySyncScopeMatches(first, 'a', 'b:c'), false);
});

test('item118: a scope for one server cannot be replayed against another origin', () => {
  const scopeA = scopeOf(createServerScopedSyncScope(SERVER_A, USER_A, ORG_A));
  const scopeB = scopeOf(createServerScopedSyncScope(SERVER_B, USER_A, ORG_A));
  assert.notEqual(scopeA.serverOrigin, scopeB.serverOrigin);
  // Replaying tenant A's queue against tenant B's origin is a different scope, so
  // the queue written for A is not picked up there.
  assert.notEqual(JSON.stringify(scopeA), JSON.stringify(scopeB));
});
