'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveSignedContextProductionReadiness } = require('../src/signed-context-readiness');

test('self-hosted readiness requires a PASS Ed25519 attestation result', () => {
  const env = { OPSC_RELEASE_PROOF_MODE: 'self-hosted' };
  assert.deepEqual(resolveSignedContextProductionReadiness(env, {
    createSelfHostedReleaseProof: () => ({ status: 'PASS', attestation: { verified: true } })
  }), { productionReleaseVerified: false, selfHostedReleaseVerified: true });
  for (const proof of [
    { status: 'NOT_VERIFIED', attestation: { verified: false } },
    { status: 'PASS', attestation: { verified: false } },
    { status: 'PASS' },
    null
  ]) {
    assert.deepEqual(resolveSignedContextProductionReadiness(env, {
      createSelfHostedReleaseProof: () => proof
    }), { productionReleaseVerified: false, selfHostedReleaseVerified: false });
  }
});

test('self-hosted readiness fails closed when proof is missing or throws', () => {
  const env = { OPSC_RELEASE_PROOF_MODE: 'self-hosted' };
  assert.deepEqual(resolveSignedContextProductionReadiness(env), {
    productionReleaseVerified: false, selfHostedReleaseVerified: false
  });
  assert.deepEqual(resolveSignedContextProductionReadiness(env, {
    createSelfHostedReleaseProof: () => { throw new Error('bad identity'); }
  }), { productionReleaseVerified: false, selfHostedReleaseVerified: false });
});

test('Vercel Production readiness remains independently bound to the Vercel release verifier', () => {
  assert.deepEqual(resolveSignedContextProductionReadiness({ VERCEL_ENV: 'preview' }, {
    hasVerifiedProductionRelease: () => true
  }), { productionReleaseVerified: false, selfHostedReleaseVerified: false });
  assert.deepEqual(resolveSignedContextProductionReadiness({ VERCEL_ENV: 'production' }, {
    hasVerifiedProductionRelease: () => true
  }), { productionReleaseVerified: true, selfHostedReleaseVerified: false });
  assert.deepEqual(resolveSignedContextProductionReadiness({ VERCEL_ENV: 'production' }, {
    hasVerifiedProductionRelease: () => { throw new Error('proof unavailable'); }
  }), { productionReleaseVerified: false, selfHostedReleaseVerified: false });
});
