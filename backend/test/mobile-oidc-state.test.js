'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { signMobileOidcState, verifyMobileOidcState } = require('../src/mobile-oidc-state');

const secret = 's'.repeat(48);
const verifier = crypto.randomBytes(32).toString('base64url');
const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
const base = () => ({
  state: crypto.randomBytes(32).toString('base64url'),
  nonce: crypto.randomBytes(32).toString('base64url'),
  codeChallenge: challenge,
  provider: 'google',
  secret,
  now: 1_800_000_000_000
});

test('signed native state binds provider, nonce and PKCE verifier', () => {
  const input = base();
  const signedState = signMobileOidcState(input);
  const verified = verifyMobileOidcState({
    signedState, nonce: input.nonce, codeVerifier: verifier,
    provider: input.provider, secret, now: input.now + 1000
  });
  assert.equal(verified.provider, 'google');
  assert.equal(verified.nonce, input.nonce);
  assert.equal(verified.state, input.state);
});

test('signed native state rejects provider substitution', () => {
  const input = base();
  const signedState = signMobileOidcState(input);
  assert.throws(() => verifyMobileOidcState({
    signedState, nonce: input.nonce, codeVerifier: verifier,
    provider: 'github', secret, now: input.now + 1000
  }), e => e.code === 'OIDC_MOBILE_STATE_BINDING_MISMATCH');
});

test('signed native state rejects nonce and PKCE substitution', () => {
  const input = base();
  const signedState = signMobileOidcState(input);
  assert.throws(() => verifyMobileOidcState({
    signedState, nonce: 'x'.repeat(43), codeVerifier: verifier,
    provider: input.provider, secret, now: input.now + 1000
  }), e => e.code === 'OIDC_MOBILE_STATE_BINDING_MISMATCH');
  assert.throws(() => verifyMobileOidcState({
    signedState, nonce: input.nonce, codeVerifier: crypto.randomBytes(32).toString('base64url'),
    provider: input.provider, secret, now: input.now + 1000
  }), e => e.code === 'OIDC_MOBILE_PKCE_BINDING_MISMATCH');
});

test('signed native state rejects tampering, expiry and unknown providers', () => {
  const input = base();
  const signedState = signMobileOidcState(input);
  const [payloadPart, signaturePart] = signedState.split('.');
  const tamperedState = payloadPart + '.' + (signaturePart[0] === 'A' ? 'B' : 'A') + signaturePart.slice(1);
  assert.throws(() => verifyMobileOidcState({
    signedState: tamperedState,
    nonce: input.nonce, codeVerifier: verifier, provider: input.provider,
    secret, now: input.now + 1000
  }), e => e.code === 'OIDC_MOBILE_STATE_SIGNATURE_INVALID');
  assert.throws(() => verifyMobileOidcState({
    signedState, nonce: input.nonce, codeVerifier: verifier,
    provider: input.provider, secret, now: input.now + 5 * 60 * 1000 + 1
  }), e => e.code === 'OIDC_MOBILE_STATE_EXPIRED');
  assert.throws(() => signMobileOidcState({ ...input, provider: 'facebook' }),
    e => e.code === 'OIDC_PROVIDER_UNSUPPORTED');
});
