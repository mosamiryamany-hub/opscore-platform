'use strict';
/**
 * Newsletter dispatch engine: claim -> send -> mark, with a hard rate ceiling.
 *
 * Rules:
 * - Only rows returned by opscore_newsletter_claim() are sent; the claim already
 *   drops anyone whose consent lapsed.
 * - Every message carries a signed List-Unsubscribe (one-click) header.
 * - Transient provider failures release the row for retry; permanent failures and
 *   hard bounces suppress the address immediately.
 * - The ceiling is enforced as a minimum spacing between sends, not a burst budget.
 */

const nl = require('./newsletter');

const RATE_FLOOR = 0.2;      // 1 message per 5s minimum
const RATE_CEILING = 250;     // provider ceilings are lower; never exceed 250/s
const PERMANENT_CODES = new Set([400, 401, 403, 404, 422]);

function clampRate(value, fallback = 5) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(RATE_CEILING, Math.max(RATE_FLOOR, n));
}

function retryDelayMs(attempts) {
  const a = Math.max(0, Math.min(10, Number(attempts) || 0));
  return Math.min(3600000, 30000 * Math.pow(2, a));
}

/** Returns { retryable, suppress, reason } for a provider error. */
function classifyFailure(err) {
  const code = err && err.code ? String(err.code) : '';
  const status = Number(err && err.details && err.details.statusCode) || 0;
  const body = String(err && err.details && err.details.body || '').toLowerCase();
  const transient = code === 'NOTIFY_TIMEOUT' || code === 'NOTIFY_NETWORK_ERROR' || status === 429 || status >= 500;
  const bounce = /(mailbox|recipient).*(unavailable|not found|rejected|exists)|no such user|user unknown|invalid recipient/.test(body);
  if (bounce) return { retryable: false, suppress: true, reason: 'bounced' };
  if (PERMANENT_CODES.has(status)) return { retryable: false, suppress: false, reason: `provider_${status}` };
  if (transient) return { retryable: true, suppress: false, reason: code || `provider_${status || 'transient'}` };
  return { retryable: false, suppress: false, reason: code || 'provider_unknown' };
}

/** Conservative preflight: refuse to dispatch before the provider can carry the rate. */
function preflight({ provider, ratePerSecond, recipientCount }) {
  const problems = [];
  if (!provider || provider === 'none') problems.push('EMAIL_PROVIDER_NOT_CONFIGURED');
  if (ratePerSecond > RATE_CEILING) problems.push('RATE_ABOVE_CEILING');
  if (recipientCount > 200 && provider === 'resend' && process.env.OPSC_NEWSLETTER_RESEND_PAID !== 'true') {
    problems.push('RESEND_FREE_TIER_CANNOT_SEND_THIS_VOLUME');
  }
  return { ok: problems.length === 0, problems };
}

async function dispatchBatch({ sql, send, campaignId, limit = 50, ratePerSecond = 5, worker = 'newsletter-worker', baseUrl, secret, log = () => {} }) {
  if (!String(campaignId || '').trim()) throw new Error('NEWSLETTER_CAMPAIGN_REQUIRED');
  const rate = clampRate(ratePerSecond);
  const spacingMs = Math.ceil(1000 / rate);
  const claimed = await sql('SELECT campaign_id, email, attempts, lease_token FROM public.opscore_newsletter_claim($1,$2,$3)', [String(campaignId), limit, worker]);
  const rows = (claimed && claimed.rows) || [];
  const report = { claimed: rows.length, sent: 0, retried: 0, failed: 0, suppressed: 0 };

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const unsubscribeUrl = nl.buildSignedUnsubscribeUrl(baseUrl, row.email, secret);
    const headers = nl.listUnsubscribeHeaders({ unsubscribeUrl, postUrl: unsubscribeUrl });
    headers['Precedence'] = 'bulk';
    try {
      const result = await send({ to: row.email, headers, campaignId: row.campaign_id });
      const marked = await sql('SELECT public.opscore_newsletter_mark_sent($1,$2,$3,$4,$5)', [row.campaign_id, row.email, String(result && (result.id || result.messageId || result.message_id) || ''), worker, row.lease_token]);
      if (marked && marked.rows && marked.rows[0] && marked.rows[0].opscore_newsletter_mark_sent !== 'sent') throw new Error('NEWSLETTER_LEASE_LOST');
      report.sent += 1;
    } catch (err) {
      const failure = classifyFailure(err);
      if (failure.suppress) {
        await sql('SELECT public.opscore_newsletter_suppress($1,$2)', [row.email, failure.reason]);
        report.suppressed += 1;
      } else {
        const retryAt = failure.retryable ? new Date(Date.now() + retryDelayMs(Number(row.attempts || 0) + 1)).toISOString() : null;
        const marked = await sql('SELECT public.opscore_newsletter_mark_failed($1,$2,$3,$4,$5,$6)', [row.campaign_id, row.email, failure.reason, !failure.retryable, retryAt, worker, row.lease_token]);
        if (marked && marked.rows && marked.rows[0] && marked.rows[0].opscore_newsletter_mark_failed !== 'recorded') throw new Error('NEWSLETTER_LEASE_LOST');
        if (failure.retryable) report.retried += 1; else report.failed += 1;
      }
      log({ event: 'dispatch_error', email_domain: String(row.email).split('@')[1] || '', reason: failure.reason, retryable: failure.retryable });
    }
    if (i < rows.length - 1) await new Promise(r => setTimeout(r, spacingMs));
  }
  return report;
}

module.exports = { RATE_FLOOR, RATE_CEILING, clampRate, retryDelayMs, classifyFailure, preflight, dispatchBatch };
