'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { loadConsents, appendEvent } = require('../lib/store');
const { SuppressionList } = require('../lib/suppression');
const { selectRecipients, buildConsentIndex } = require('../lib/guard');
const { computeSendPlan } = require('../lib/warmup');
const { buildUnsubscribeUrl } = require('../lib/unsubscribe');
const { chunk, buildMessage, idempotencyKey, RateThrottle, sendBatch } = require('../lib/resend');
const { renderEmail } = require('../lib/template');

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) args[key] = true;
      else { args[key] = next; i += 1; }
    } else args._.push(token);
  }
  return args;
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function loadSendLog(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => {
    try { return JSON.parse(line); } catch { return null; }
  }).filter(Boolean);
}

function utcDay(date) { return date.toISOString().slice(0, 10); }

async function run(argv, deps = {}) {
  const args = parseArgs(argv);
  const root = path.join(__dirname, '..');
  const dataDir = args['data-dir'] || process.env.OPSC_OUTREACH_DATA_DIR || path.join(root, 'data');
  const content = readJson(args.content || path.join(root, 'content', 'email.json'), null);
  if (!content) throw Object.assign(new Error('EMAIL_CONTENT_MISSING'), { code: 'EMAIL_CONTENT_MISSING' });

  const campaignId = String(args.campaign || content.campaignId);
  const signingSecret = args['signing-secret'] || process.env.OPSC_OUTREACH_SIGNING_SECRET || '';
  const apiKey = args['api-key'] || process.env.RESEND_API_KEY || '';
  const from = args.from || process.env.OPSC_OUTREACH_FROM || '';
  const baseUrl = args['base-url'] || process.env.OPSC_OUTREACH_BASE_URL || '';
  const apply = args.apply === true;
  const now = deps.now ? deps.now() : new Date();

  const consentFile = path.join(dataDir, 'consent-events.jsonl');
  const suppressionFile = path.join(dataDir, 'suppression.json');
  const sendLogFile = path.join(dataDir, 'send-log.jsonl');
  const consents = loadConsents(consentFile);
  const suppression = SuppressionList.load(suppressionFile);
  const sendLog = loadSendLog(sendLogFile);

  const today = utcDay(now);
  const month = today.slice(0, 7);
  const sentToday = sendLog.filter((e) => e.day === today).length;
  const monthlyUsed = sendLog.filter((e) => String(e.day || '').startsWith(month)).length;

  const days = [...new Set(sendLog.map((e) => e.day))].sort();
  const dayIndex = days.length === 0 ? 0 : (days.includes(today) ? days.indexOf(today) : days.length);
  const lastDay = days.length ? days[days.length - 1] : null;
  const lastDaySent = lastDay ? sendLog.filter((e) => e.day === lastDay).length : 0;

  const alreadySent = new Set(sendLog.filter((e) => e.campaignId === campaignId).map((e) => e.email));
  const confirmed = consents.filter((c) => c.status === 'confirmed');
  const candidates = confirmed.map((c) => ({ email: c.email, company: c.company }));

  const { selected, rejected } = selectRecipients({ candidates, consents, suppression });
  const pending = selected.filter((item) => !alreadySent.has(item.email));

  const plan = computeSendPlan({
    dayIndex, sentToday, eligible: pending.length, lastDaySent, monthlyUsed,
    plan: args.plan || process.env.OPSC_OUTREACH_PLAN || 'free',
    hardCap: args.cap ? Number(args.cap) : null,
    totals: readJson(path.join(dataDir, 'totals.json'), { sent: 0, bounced: 0, complained: 0 })
  });

  const allow = args.limit ? Math.min(plan.allow, Number(args.limit)) : plan.allow;
  const chosen = pending.slice(0, allow);

  const senderName = content.sender && content.sender.name ? content.sender.name : 'Yaman Mohamed';
  const senderAddress = content.sender && content.sender.address ? content.sender.address : '';
  const unsubscribeSecret = args['unsubscribe-secret'] || signingSecret;
  const byEmail = new Map(consents.map((c) => [c.email, c]));
  const day0 = now.toISOString().slice(0, 10);

  const messages = chosen.map((item) => {
    const record = byEmail.get(item.email);
    const unsubscribeUrl = buildUnsubscribeUrl(baseUrl, item.email, unsubscribeSecret);
    const rendered = renderEmail(content, {
      company: item.company || 'there',
      unsubscribe_url: unsubscribeUrl,
      reason_date: record && record.confirmedAt ? record.confirmedAt.slice(0, 10) : day0,
      sender_name: senderName,
      sender_address: senderAddress,
      site_url: (content.offer && content.offer.siteUrl) || '',
      expires_at: (content.offer && content.offer.expiresAtUtc) || '',
      checkout_url: (content.offer && content.offer.checkoutUrl) || ''
    });
    return buildMessage({
      from, to: item.email, subject: rendered.subject, html: rendered.html, text: rendered.text, unsubscribeUrl,
      replyTo: (content.sender && content.sender.replyTo) || undefined,
      tags: [{ name: 'campaign', value: campaignId.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 250) }]
    });
  });

  const summary = {
    campaignId, at: now.toISOString(), mode: apply ? 'APPLY' : 'DRY_RUN', day: today, dayIndex,
    confirmedRecords: confirmed.length, eligible: pending.length, selected: chosen.length,
    blocked: rejected.reduce((acc, r) => { acc[r.code] = (acc[r.code] || 0) + 1; return acc; }, {}),
    plan: { paused: plan.paused, reasons: plan.reasons, cap: plan.cap, rates: plan.rates, limits: plan.limits }
  };

  if (!apply || chosen.length === 0) {
    return { ...summary, sent: [], failed: [], note: apply ? 'NOTHING_TO_SEND' : 'dry-run: no request sent to Resend' };
  }
  if (!apiKey) throw Object.assign(new Error('RESEND_API_KEY_MISSING'), { code: 'RESEND_API_KEY_MISSING' });
  if (!from) throw Object.assign(new Error('FROM_ADDRESS_MISSING'), { code: 'FROM_ADDRESS_MISSING' });
  if (!signingSecret) throw Object.assign(new Error('SIGNING_SECRET_MISSING'), { code: 'SIGNING_SECRET_MISSING' });

  const throttle = new RateThrottle({ requestsPerSecond: Number(args.rps || 8) });
  const sendImpl = deps.fetchImpl ? deps.fetchImpl : globalThis.fetch;
  const blobIndex = new Map(chosen.map((item, i) => [item.email, messages[i]]));
  const emails = chosen.map((item) => item.email);
  const sent = [];
  const failed = [];

  for (const [index, group] of chunk(emails, 100).entries()) {
    const batchMessages = group.map((email) => blobIndex.get(email));
    const result = await sendBatch({
      apiKey, messages: batchMessages, fetchImpl: sendImpl, throttle,
      idempotencyKey: `${campaignId}:b${index}:${today}`
    });
    for (const item of result.sent) sent.push(item);
    for (const item of result.failed) failed.push(item);
    appendEvent(sendLogFile, { at: new Date().toISOString(), day: today, campaignId, batch: index, sent: result.sent.length, failed: result.failed.length });
  }

  for (const item of sent) {
    appendEvent(sendLogFile, { at: new Date().toISOString(), day: today, campaignId, email: String(item.email || '').toLowerCase(), resendId: item.id || null, status: 'sent' });
  }
  for (const item of failed) {
    appendEvent(sendLogFile, { at: new Date().toISOString(), day: today, campaignId, email: String(item.email || '').toLowerCase(), status: 'failed', error: item.error || null });
  }

  return { ...summary, sent, failed };
}

if (require.main === module) {
  run(process.argv.slice(2)).then((result) => {
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.failed && result.failed.length ? 1 : 0);
  }).catch((error) => {
    console.error(JSON.stringify({ error: error.code || 'FATAL', detail: String(error.message).slice(0, 240) }, null, 2));
    process.exit(2);
  });
}

module.exports = { run, parseArgs };
