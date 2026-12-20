'use strict';

const crypto = require('node:crypto');

const PROVIDERS = Object.freeze(['google', 'github', 'microsoft', 'apple']);
const MAX_AGE_MS = 5 * 60 * 1000;
const RANDOM_VALUE_RE = /^[A-Za-z0-9_-]{43}$/;

function invalid(code = 'OIDC_MOBILE_STATE_INVALID') {
  const error = new Error(code);
  error.code = code;
  return error;
}

function signMobileOidcState({ state, nonce, codeChallenge, provider, secret, now = Date.now() } = {}) {
  const normalizedProvider = String(provider || '').toLowerCase();
  if (!PROVIDERS.includes(normalizedProvider)) throw invalid('OIDC_PROVIDER_UNSUPPORTED');
  if (!RANDOM_VALUE_RE.test(String(state || '')) || !RANDOM_VALUE_RE.test(String(nonce || ''))
      || !RANDOM_VALUE_RE.test(String(codeChallenge || ''))) throw invalid();
  if (String(secret || '').length < 32) throw invalid('OIDC_SERVER_CONFIGURATION_REQUIRED');
  if (!Number.isSafeInteger(now)) throw invalid();
  const payload = Buffer.from(JSON.stringify({
    v: 1, state, nonce, codeChallenge, provider: normalizedProvider, createdAt: now
  }), 'utf8').toString('base64url');
  const signature = crypto.createHmac('sha256', String(secret)).update(payload).digest('base64url');
  return payload + '.' + signature;
}

function verifyMobileOidcState({ signedState, nonce, codeVerifier, provider, secret, now = Date.now() } = {}) {
  const raw = String(signedState || '');
  if (String(secret || '').length < 32) throw invalid('OIDC_SERVER_CONFIGURATION_REQUIRED');
  if (raw.length < 100 || raw.length > 2048) throw invalid();
  const splitAt = raw.lastIndexOf('.');
  if (splitAt <= 0) throw invalid();
  const payloadPart = raw.slice(0, splitAt);
  const signature = Buffer.from(raw.slice(splitAt + 1), 'base64url');
  const expected = crypto.createHmac('sha256', String(secret)).update(payloadPart).digest();
  if (signature.length !== expected.length || !crypto.timingSafeEqual(signature, expected)) throw invalid('OIDC_MOBILE_STATE_SIGNATURE_INVALID');
  let payload;
  try { payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8')); }
  catch { throw invalid(); }
  if (!payload || payload.v !== 1 || !RANDOM_VALUE_RE.test(String(payload.state || ''))
      || !RANDOM_VALUE_RE.test(String(payload.nonce || ''))
      || !RANDOM_VALUE_RE.test(String(payload.codeChallenge || ''))
      || !PROVIDERS.includes(String(payload.provider || ''))) throw invalid();
  if (payload.nonce !== String(nonce || '') || payload.provider !== String(provider || '').toLowerCase()) {
    throw invalid('OIDC_MOBILE_STATE_BINDING_MISMATCH');
  }
  if (!Number.isSafeInteger(payload.createdAt) || !Number.isSafeInteger(now)
      || now < payload.createdAt || now - payload.createdAt > MAX_AGE_MS) throw invalid('OIDC_MOBILE_STATE_EXPIRED');
  const verifier = String(codeVerifier || '');
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) throw invalid();
  const actualChallenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  if (actualChallenge !== payload.codeChallenge) throw invalid('OIDC_MOBILE_PKCE_BINDING_MISMATCH');
  return Object.freeze({
    state: payload.state,
    provider: payload.provider,
    nonce: payload.nonce,
    codeChallenge: payload.codeChallenge,
    createdAt: payload.createdAt
  });
}

module.exports = { PROVIDERS, MAX_AGE_MS, signMobileOidcState, verifyMobileOidcState };
