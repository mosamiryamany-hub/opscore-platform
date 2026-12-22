'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');

const { verifyOidcIdToken, oidcIssuerConfig } = require('../src/security');

function b64urlJson(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function signToken(privateKey, claims) {
  const header = b64urlJson({ alg: 'RS256', typ: 'JWT', kid: 'kid-auth0-1' });
  const payload = b64urlJson(claims);
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(header + '.' + payload);
  signer.end();
  return header + '.' + payload + '.' + signer.sign(privateKey).toString('base64url');
}

async function startIssuer() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = Object.assign({}, publicKey.export({ format: 'jwk' }), { kid: 'kid-auth0-1', alg: 'RS256', use: 'sig' });
  const server = http.createServer((req, res) => {
    const base = 'http://127.0.0.1:' + server.address().port;
    if (req.url === '/.well-known/openid-configuration') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        issuer: base,
        authorization_endpoint: base + '/authorize',
        token_endpoint: base + '/token',
        jwks_uri: base + '/.well-known/jwks.json'
      }));
      return;
    }
    if (req.url === '/.well-known/jwks.json') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ keys: [jwk] }));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, base: 'http://127.0.0.1:' + server.address().port, privateKey };
}

test('OIDC client id is separated from API audience (Auth0 ID token aud=clientId)', async () => {
  const issuer = await startIssuer();
  const saved = {};
  for (const key of ['OIDC_ISSUER', 'OIDC_AUDIENCE', 'OIDC_CLIENT_ID', 'NODE_ENV', 'OIDC_ALLOWED_JWKS_HOSTS']) saved[key] = process.env[key];
  try {
    process.env.NODE_ENV = 'test';
    process.env.OIDC_ISSUER = issuer.base;
    process.env.OIDC_AUDIENCE = 'https://api.opscore.example';
    process.env.OIDC_CLIENT_ID = 'auth0-client-abc123';

    assert.deepEqual(oidcIssuerConfig(), {
      issuer: issuer.base,
      audience: 'https://api.opscore.example',
      clientId: 'auth0-client-abc123'
    });

    const now = Math.floor(Date.now() / 1000);
    const baseClaims = {
      iss: issuer.base,
      sub: 'auth0|owner',
      email: 'owner@example.test',
      email_verified: true,
      aud: 'auth0-client-abc123',
      azp: 'auth0-client-abc123',
      iat: now,
      exp: now + 300,
      nonce: 'nonce-1'
    };

    const verified = await verifyOidcIdToken(signToken(issuer.privateKey, baseClaims), 'nonce-1');
    assert.equal(verified.audience, 'auth0-client-abc123');
    assert.equal(verified.subject, 'auth0|owner');

    const apiAudienceToken = signToken(issuer.privateKey, Object.assign({}, baseClaims, {
      aud: 'https://api.opscore.example', azp: 'https://api.opscore.example'
    }));
    await assert.rejects(() => verifyOidcIdToken(apiAudienceToken, 'nonce-1'), /OIDC_CLAIM_AUD_INVALID/);

    delete process.env.OIDC_CLIENT_ID;
    assert.equal(oidcIssuerConfig().clientId, 'https://api.opscore.example');
  } finally {
    for (const key of Object.keys(saved)) {
      if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
    await new Promise((resolve) => issuer.server.close(resolve));
  }
});
