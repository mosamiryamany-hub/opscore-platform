'use strict';

const { isValidEmail, normalizeEmail } = require('./consent');

const ELIGIBLE_STATUS = 'confirmed';

function buildConsentIndex(consents = []) {
  const index = new Map();
  for (const record of consents) index.set(normalizeEmail(record.email), record);
  return index;
}

// The single gate every address must pass. Without a confirmed consent record
// the answer is NO — there is no "assume consent" branch on purpose.
function classifyRecipient(email, consentIndex, suppression) {
  const key = normalizeEmail(email);
  if (!isValidEmail(key)) return { ok: false, code: 'INVALID_EMAIL' };
  const suppressed = suppression && suppression.get(key);
  if (suppressed) return { ok: false, code: 'SUPPRESSED', detail: suppressed.reason };
  const record = consentIndex.get(key);
  if (!record) return { ok: false, code: 'NO_CONSENT_RECORD' };
  if (record.status !== ELIGIBLE_STATUS) return { ok: false, code: 'CONSENT_NOT_CONFIRMED', detail: record.status };
  if (!record.confirmedAt) return { ok: false, code: 'CONSENT_MISSING_CONFIRM_TIME' };
  if (!record.consentTextSha256) return { ok: false, code: 'CONSENT_MISSING_EVIDENCE' };
  return { ok: true, code: 'ELIGIBLE', record };
}

function selectRecipients({ candidates = [], consents = [], suppression = null, limit = Number.POSITIVE_INFINITY } = {}) {
  const index = buildConsentIndex(consents);
  const selected = [];
  const rejected = [];
  const seen = new Set();

  for (const candidate of candidates) {
    const raw = typeof candidate === 'string' ? candidate : (candidate && candidate.email);
    const email = normalizeEmail(raw);
    if (seen.has(email)) { rejected.push({ email, code: 'DUPLICATE' }); continue; }
    seen.add(email);
    const verdict = classifyRecipient(email, index, suppression);
    if (!verdict.ok) { rejected.push({ email, code: verdict.code, detail: verdict.detail || null }); continue; }
    if (selected.length >= limit) { rejected.push({ email, code: 'LIMIT_REACHED' }); continue; }
    selected.push({ email, company: (candidate && candidate.company) || verdict.record.company, consentId: verdict.record.id });
  }

  return { selected, rejected };
}

module.exports = { ELIGIBLE_STATUS, buildConsentIndex, classifyRecipient, selectRecipients };
