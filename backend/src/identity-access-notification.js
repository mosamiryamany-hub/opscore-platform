'use strict';

const crypto = require('node:crypto');

const PROVIDERS = new Set(['google', 'github', 'microsoft', 'apple', 'facebook']);

function createIdentityAccessNotifier({ sendEmail, env = process.env, clock = () => new Date() } = {}) {
  return async function notifyOwnerOfIdentityAccessRequest(identity, provider) {
    const email = String(identity?.email || '').trim().toLowerCase();
    const issuer = String(identity?.issuer || '').trim().replace(/\/$/, '');
    const subject = String(identity?.subject || '').trim();
    const normalizedProvider = String(provider || '').trim().toLowerCase();
    if (identity?.emailVerified !== true || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || !issuer || issuer.length > 512 || !subject || subject.length > 512
        || !PROVIDERS.has(normalizedProvider)) {
      throw Object.assign(new Error('OIDC_ACCESS_REQUEST_IDENTITY_INVALID'), { code: 'OIDC_ACCESS_REQUEST_IDENTITY_INVALID' });
    }

    const ownerEmail = String(env.OPSC_IDENTITY_OWNER_EMAIL || '').trim().toLowerCase();
    if (!ownerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
      throw Object.assign(new Error('OIDC_ACCESS_REQUEST_OWNER_EMAIL_NOT_CONFIGURED'), { code: 'OIDC_ACCESS_REQUEST_OWNER_EMAIL_NOT_CONFIGURED' });
    }
    if (typeof sendEmail !== 'function') {
      throw Object.assign(new Error('EMAIL_PROVIDER_NOT_CONFIGURED'), { code: 'EMAIL_PROVIDER_NOT_CONFIGURED' });
    }

    const identityFingerprint = crypto.createHash('sha256')
      .update(issuer + '\\0' + subject)
      .digest('hex');
    const requestId = crypto.randomUUID();
    const createdAt = clock().toISOString();
    const text = [
      'An OpsCore sign-in access request needs owner review.',
      '',
      'Request ID: ' + requestId,
      'Verified email: ' + email,
      'Identity provider: ' + normalizedProvider,
      'OIDC issuer: ' + issuer,
      'Identity fingerprint (SHA-256): ' + identityFingerprint,
      'Received at: ' + createdAt,
      '',
      'Security action required:',
      '1. Verify the requester through your approved onboarding process.',
      '2. Provision or activate the intended OpsCore user and organization membership.',
      '3. Link this provider identity through the controlled identity administration process.',
      '',
      'No user, organization, membership, role, or session was created by this request.',
      'Do not enable automatic email linking to bypass owner review.'
    ].join('\\n');

    const delivery = await sendEmail({
      to: ownerEmail,
      subject: '[OpsCore] Sign-in access request — owner review required',
      text
    });
    if (!delivery || delivery.status !== 'accepted') {
      throw Object.assign(new Error('OIDC_ACCESS_REQUEST_EMAIL_NOT_ACCEPTED'), { code: 'OIDC_ACCESS_REQUEST_EMAIL_NOT_ACCEPTED' });
    }
    return { requestId, status: 'email_accepted', provider: normalizedProvider, ownerEmail, createdAt };
  };
}

const notifyOwnerOfIdentityAccessRequest = createIdentityAccessNotifier({
  sendEmail: payload => require('./adapters/notifications').sendEmail(payload)
});

module.exports = { createIdentityAccessNotifier, notifyOwnerOfIdentityAccessRequest };
