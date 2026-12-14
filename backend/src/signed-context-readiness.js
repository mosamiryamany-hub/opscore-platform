'use strict';

function resolveSignedContextProductionReadiness(env = process.env, providers = {}) {
  const createSelfHostedReleaseProof = providers.createSelfHostedReleaseProof;
  const hasVerifiedProductionRelease = providers.hasVerifiedProductionRelease;
  if (String(env.OPSC_RELEASE_PROOF_MODE || 'vercel').trim().toLowerCase() === 'self-hosted') {
    try {
      if (typeof createSelfHostedReleaseProof !== 'function') throw new Error('SELF_HOSTED_RELEASE_PROOF_PROVIDER_REQUIRED');
      const proof = createSelfHostedReleaseProof(env);
      return Object.freeze({
        productionReleaseVerified: false,
        selfHostedReleaseVerified: proof.status === 'PASS' && proof.attestation?.verified === true
      });
    } catch (_) {
      return Object.freeze({ productionReleaseVerified: false, selfHostedReleaseVerified: false });
    }
  }
  if (String(env.VERCEL_ENV || '').trim().toLowerCase() !== 'production') {
    return Object.freeze({ productionReleaseVerified: false, selfHostedReleaseVerified: false });
  }
  try {
    if (typeof hasVerifiedProductionRelease !== 'function') throw new Error('PRODUCTION_RELEASE_PROOF_PROVIDER_REQUIRED');
    return Object.freeze({
      productionReleaseVerified: hasVerifiedProductionRelease(env) === true,
      selfHostedReleaseVerified: false
    });
  } catch (_) {
    return Object.freeze({ productionReleaseVerified: false, selfHostedReleaseVerified: false });
  }
}

module.exports = { resolveSignedContextProductionReadiness };
