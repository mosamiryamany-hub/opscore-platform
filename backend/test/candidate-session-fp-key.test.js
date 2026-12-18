'use strict';
const test = require('node:test');
const assert = require('node:assert');
const {
  validateCandidateTokenFingerprintKey,
  classifyCandidateProbeManifestFailure
} = require('../scripts/signed-tenant-context-postgres-gate');

test('candidate token fingerprint key fails closed when missing', () => {
  assert.throws(() => validateCandidateTokenFingerprintKey({}), /CANDIDATE_TOKEN_FP_KEY_REQUIRED/);
  assert.throws(() => validateCandidateTokenFingerprintKey({ OPSC_TOKEN_FP_KEY: '' }), /CANDIDATE_TOKEN_FP_KEY_REQUIRED/);
});

test('candidate token fingerprint key accepts 64-hex and base64 >= 32 bytes, rejects short values', () => {
  assert.ok(Buffer.isBuffer(validateCandidateTokenFingerprintKey({ OPSC_TOKEN_FP_KEY: 'a'.repeat(64) })));
  const b64 = Buffer.from('k'.repeat(40), 'utf8').toString('base64');
  assert.ok(Buffer.isBuffer(validateCandidateTokenFingerprintKey({ OPSC_TOKEN_FP_KEY: b64 })));
  assert.throws(() => validateCandidateTokenFingerprintKey({ OPSC_TOKEN_FP_KEY: 'tooshort' }), /CANDIDATE_TOKEN_FP_KEY_INVALID/);
});

test('401 UNAUTHENTICATED on a manifest route is classified as fingerprint-key mismatch, not GUC tamper', () => {
  const msg = classifyCandidateProbeManifestFailure('GET', '/api/v1/customers', 401, { error: { code: 'UNAUTHENTICATED' } }, 'missing');
  assert.match(msg, /CANDIDATE_SESSION_UNRESOLVED_FINGERPRINT_KEY_MISMATCH/);
  assert.doesNotMatch(msg, /CANDIDATE_GUC_TAMPER_NOT_CONFIRMED/);
});

test('other manifest-route failures keep the GUC-tamper classification with denial detail', () => {
  const msg = classifyCandidateProbeManifestFailure('GET', '/api/v1/customers', 200, { candidateProbeDenial: 'probe_disabled' }, 'denied:probe_disabled');
  assert.match(msg, /CANDIDATE_GUC_TAMPER_NOT_CONFIRMED:GET \/api\/v1\/customers:denied:probe_disabled:http_200:denied_probe_disabled/);
});
