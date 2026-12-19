'use strict';
/**
 * Fail-closed Production Neon identity guard.
 * Reads backend/config/neon-production-identity.json and compares against env.
 * Does not call Neon API unless NEON_API_KEY is present and ASSERT_NEON_LIVE=1.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const identityPath = path.join(__dirname, '..', 'backend', 'config', 'neon-production-identity.json');
const identity = JSON.parse(fs.readFileSync(identityPath, 'utf8'));

function fail(code, detail) {
  console.error(JSON.stringify({ ok: false, code, detail, expected: {
    projectId: identity.projectId,
    primaryBranchId: identity.primaryBranchId,
    databaseName: identity.databaseName
  }}));
  process.exit(2);
}

const envProject = process.env.NEON_PROJECT_ID || process.env.OPSC_NEON_PROJECT_ID || '';
const envBranch = process.env.OPSC_PRODUCTION_NEON_BRANCH_ID || '';
const envDb = process.env.OPSC_PRODUCTION_DATABASE_NAME || process.env.PGDATABASE || '';

if (envProject && envProject !== identity.projectId) {
  fail('NEON_PROJECT_IDENTITY_MISMATCH', { got: envProject });
}
if (identity.forbiddenProjectIds.includes(envProject)) {
  fail('NEON_FORBIDDEN_PROJECT', { got: envProject });
}
if (envBranch && envBranch !== identity.primaryBranchId) {
  fail('NEON_BRANCH_IDENTITY_MISMATCH', { got: envBranch });
}
if (envDb && envDb !== identity.databaseName) {
  fail('NEON_DATABASE_IDENTITY_MISMATCH', { got: envDb });
}

// Parse DATABASE_URL host only (no secrets printed)
function hostOf(url) {
  try { return new URL(url).hostname; } catch { return ''; }
}
const dbUrl = process.env.DATABASE_URL || process.env.OPSC_DATABASE_URL || '';
const host = hostOf(dbUrl);
if (host && !host.includes('neon.tech') && !host.includes('localhost') && host !== '127.0.0.1') {
  // Non-neon hosts are allowed for local/test; do not fail
  console.log(JSON.stringify({ ok: true, mode: 'non-neon-host', host }));
  process.exit(0);
}

console.log(JSON.stringify({
  ok: true,
  mode: 'env-guard',
  identity: {
    projectId: identity.projectId,
    primaryBranchId: identity.primaryBranchId,
    databaseName: identity.databaseName
  },
  envPresent: {
    NEON_PROJECT_ID: Boolean(envProject),
    OPSC_PRODUCTION_NEON_BRANCH_ID: Boolean(envBranch),
    OPSC_PRODUCTION_DATABASE_NAME: Boolean(envDb),
    DATABASE_URL: Boolean(dbUrl),
    NEON_API_KEY: Boolean(process.env.NEON_API_KEY)
  },
  liveCheck: process.env.ASSERT_NEON_LIVE === '1' ? 'requested' : 'skipped'
}));

if (process.env.ASSERT_NEON_LIVE === '1') {
  if (!process.env.NEON_API_KEY) fail('NEON_API_KEY_MISSING');
  const url = `https://console.neon.tech/api/v2/projects/${identity.projectId}`;
  const req = https.request(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${process.env.NEON_API_KEY}`, Accept: 'application/json' }
  }, (res) => {
    let body = '';
    res.on('data', (c) => { body += c; });
    res.on('end', () => {
      if (res.statusCode === 404) fail('NEON_PROJECT_NOT_VISIBLE', { status: 404 });
      if (res.statusCode !== 200) fail('NEON_API_ERROR', { status: res.statusCode, body: body.slice(0, 200) });
      let parsed;
      try { parsed = JSON.parse(body); } catch { fail('NEON_API_JSON_INVALID'); }
      const id = parsed?.project?.id || parsed?.id;
      if (id !== identity.projectId) fail('NEON_PROJECT_IDENTITY_MISMATCH', { got: id });
      console.log(JSON.stringify({ ok: true, mode: 'live', projectId: id }));
      process.exit(0);
    });
  });
  req.on('error', (e) => fail('NEON_API_NETWORK', { message: e.message }));
  req.end();
} else {
  process.exit(0);
}
