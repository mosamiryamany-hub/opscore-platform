#!/usr/bin/env node
'use strict';

// Separates PROTOCOL compatibility from PROVIDER guarantees.
//
// An S3-compatible endpoint answering the wire protocol proves nothing about
// object lock, versioning, immutability or retention. B2 and R2 are not
// interchangeable. Capabilities are therefore modelled per provider and a
// requested guarantee that the provider cannot evidence fails closed.

const CAPABILITIES = ['objectLock', 'versioning', 'retentionEnforcement', 'immutability'];

// `evidence` records HOW a capability must be proven, not whether it is assumed.
const PROVIDER_PROFILES = {
  aws: {
    label: 'AWS S3',
    objectLock: { supported: true, mode: 'NATIVE', evidence: 's3:GetObjectLockConfiguration' },
    versioning: { supported: true, mode: 'NATIVE', evidence: 's3:GetBucketVersioning' },
    retentionEnforcement: { supported: true, mode: 'NATIVE', evidence: 'object-lock-retain-until-date' },
    immutability: { supported: true, mode: 'COMPLIANCE_OR_GOVERNANCE', evidence: 'object-lock-mode' }
  },
  b2: {
    label: 'Backblaze B2',
    // B2 exposes Object Lock only on specific bucket types and the S3 layer does
    // not report it the way AWS does; treating it as guaranteed is unsound.
    objectLock: { supported: false, mode: 'UNSUPPORTED', reason: 'B2 Object Lock is not readable through the S3 compatibility layer for all bucket types' },
    versioning: { supported: true, mode: 'NATIVE', evidence: 'b2 bucket-info' },
    retentionEnforcement: { supported: false, mode: 'UNSUPPORTED', reason: 'retention cannot be evidenced via rclone metadata' },
    immutability: { supported: false, mode: 'UNSUPPORTED', reason: 'immutability follows from object lock, which is unsupported' }
  },
  r2: {
    label: 'Cloudflare R2',
    objectLock: { supported: true, mode: 'BUCKET_FLAG', evidence: 'bucket-level object lock flag, not per-object metadata' },
    versioning: { supported: true, mode: 'NATIVE', evidence: 'r2 bucket versioning API' },
    retentionEnforcement: { supported: true, mode: 'PARTIAL', reason: 'retention is honoured only when the bucket flag is enabled at creation' },
    immutability: { supported: true, mode: 'CONDITIONAL', reason: 'requires object lock enabled at bucket creation' }
  },
s3compatible: {
    label: 'Generic S3-compatible',
    objectLock: { supported: false, mode: 'UNKNOWN', reason: 'generic compatibility does not imply object lock' },
    versioning: { supported: false, mode: 'UNKNOWN', reason: 'generic compatibility does not imply versioning' },
    retentionEnforcement: { supported: false, mode: 'UNKNOWN', reason: 'generic compatibility does not imply retention' },
    immutability: { supported: false, mode: 'UNKNOWN', reason: 'generic compatibility does not imply immutability' }
  }
};

function fail(code, detail) {
  const error = new Error(detail ? code + ': ' + detail : code);
  error.code = code;
  throw error;
}

function normaliseProvider(value) {
  const key = String(value || '').trim().toLowerCase();
  if (!key) return 's3compatible';
  if (key === 's3' || key === 'aws' || key === 'aws-s3') return 'aws';
  if (key === 'b2' || key === 'backblaze') return 'b2';
  if (key === 'r2' || key === 'cloudflare' || key === 'cloudflare-r2') return 'r2';
  return 's3compatible';
}

// `observed` is what the provider ACTUALLY returned at runtime (never assumed).
//   observed.versioning = 'Enabled' | 'Suspended' | null
//   observed.objectLock = 'GOVERNANCE' | 'COMPLIANCE' | null
//   observed.retainUntilDate = ISO string | null
function planCapabilityContract(request, observed = {}, options = {}) {
  const providerKey = normaliseProvider(request.provider);
  const profile = PROVIDER_PROFILES[providerKey];
  const now = options.now instanceof Date ? options.now.getTime() : Number(options.now || Date.now());

  const requested = [];
  if (request.objectLockMode) requested.push('objectLock', 'immutability');
  if (request.requireVersioning) requested.push('versioning');
  if (request.retentionDays > 0) requested.push('retentionEnforcement');

  const unsupported = [];
  for (const capability of new Set(requested)) {
    const declared = profile[capability];
    if (!declared || !declared.supported) {
      unsupported.push({
        capability,
        provider: providerKey,
        mode: declared ? declared.mode : 'UNKNOWN',
        reason: declared && declared.reason ? declared.reason : 'not declared by provider profile'
      });
    }
  }

  if (unsupported.length) {
    fail('OFFHOST_PROVIDER_CAPABILITY_UNSUPPORTED',
      unsupported.map(u => u.capability + '(' + u.provider + ')').join(','));
  }

  // Declared support is not proof. Anything that must be enforced has to be
  // corroborated by a value read back from the provider.
  const unverified = [];
  if (requested.includes('objectLock')) {
    if (!observed.objectLock) unverified.push('objectLock');
    else if (observed.objectLock !== request.objectLockMode) {
      fail('OFFHOST_PROVIDER_CAPABILITY_MISMATCH',
        'requested ' + request.objectLockMode + ' observed ' + observed.objectLock);
    }
  }
  if (requested.includes('versioning')) {
    if (!observed.versioning || String(observed.versioning).toLowerCase() !== 'enabled') {
      unverified.push('versioning');
    }
  }
  if (requested.includes('retentionEnforcement')) {
    const until = observed.retainUntilDate ? Date.parse(observed.retainUntilDate) : NaN;
    const minimum = now + request.retentionDays * 86400000 - 300000;
    if (!Number.isFinite(until)) unverified.push('retentionEnforcement');
    else if (until < minimum) {
      fail('OFFHOST_PROVIDER_RETENTION_INSUFFICIENT',
        'retain-until ' + observed.retainUntilDate + ' is earlier than requested window');
    }
  }

  if (unverified.length) {
    fail('OFFHOST_PROVIDER_CAPABILITY_UNVERIFIED',
      'not evidenced by a provider read-back: ' + unverified.join(','));
  }

  return {
    status: 'PASS',
    provider: providerKey,
    label: profile.label,
    protocolOnly: providerKey === 's3compatible',
    request: {
      objectLockMode: request.objectLockMode || null,
      retentionDays: request.retentionDays || 0,
      requireVersioning: Boolean(request.requireVersioning)
    },
    evidenced: {
      objectLock: observed.objectLock || null,
      versioning: observed.versioning || null,
      retainUntilDate: observed.retainUntilDate || null
    },
    capabilities: Object.fromEntries(
      CAPABILITIES.map(name => [name, {
        supported: Boolean(profile[name] && profile[name].supported),
        mode: profile[name] ? profile[name].mode : 'UNKNOWN'
      }])
    )
  };
}

module.exports = {
  CAPABILITIES,
  PROVIDER_PROFILES,
  normaliseProvider,
  planCapabilityContract
};

if (require.main === module) {
  let payload = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => { payload += chunk; });
  process.stdin.on('end', () => {
    try {
      const input = JSON.parse(payload || '{}');
      const result = planCapabilityContract(input.request || {}, input.observed || {}, input.options || {});
      process.stdout.write(JSON.stringify(result) + '\n');
    } catch (error) {
      process.stderr.write(JSON.stringify({
        status: 'FAIL',
        code: error.code || 'OFFHOST_PROVIDER_CAPABILITY_EVALUATION_FAILED',
        detail: error.message
      }) + '\n');
      process.exit(1);
    }
  });
}
