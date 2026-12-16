// One-time native callback constraints. Never log PKCE state, nonce or verifier.
const MAX_AGE_MS = 5 * 60 * 1000;
function assertOidcTransaction(pending, state, currentOrigin, now = Date.now()) {
  if (!pending || typeof pending.state !== 'string' || state !== pending.state) throw new Error('OIDC_STATE_MISMATCH');
  if (!Number.isSafeInteger(pending.createdAt) || now < pending.createdAt || now - pending.createdAt > MAX_AGE_MS) throw new Error('OIDC_TRANSACTION_EXPIRED');
  if (!pending.serverOrigin || pending.serverOrigin !== currentOrigin) throw new Error('OIDC_SERVER_ORIGIN_CHANGED');
  if (!['google','apple','microsoft','github'].includes(pending.provider)) throw new Error('OIDC_PROVIDER_INVALID');
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(pending.verifier || '') || !/^[A-Za-z0-9_-]{32,128}$/.test(pending.nonce || '')) throw new Error('OIDC_TRANSACTION_INVALID');
  return true;
}
module.exports = { assertOidcTransaction, MAX_AGE_MS };
