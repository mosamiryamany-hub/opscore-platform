#!/usr/bin/env node
'use strict';
/**
 * Newsletter queue worker.
 *
 * Usage:
 *   node scripts/newsletter-worker.js --campaign=<id> --subject="..." --limit=100 --rate=5 [--once]
 *
 * Env: DATABASE_URL (or OPSC_DATABASE_URL), OPSC_NEWSLETTER_PUBLIC_ORIGIN,
 *      OPSC_NEWSLETTER_SIGNING_SECRET, OPSC_NOTIFY_EMAIL_* (provider credentials).
 *
 * The worker never invents recipients: it drains rows already queued for the campaign
 * and re-checks consent through the database claim function on every batch.
 */

const crypto = require('node:crypto');
const { Pool } = require('pg');
const { sendEmail } = require('../src/adapters/notifications');
const { dispatchBatch, clampRate, preflight } = require('../src/newsletter-dispatch');

const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => {
  const [k, ...rest] = a.replace(/^--/, '').split('=');
  return [k, rest.join('=') || 'true'];
}));

const campaignId = String(args.campaign || '').trim();
const subject = String(args.subject || '').trim();
const limit = Math.max(1, Math.min(500, Number(args.limit || 50)));
const rate = clampRate(args.rate || process.env.OPSC_NEWSLETTER_RATE_PER_SECOND || 5);
const once = args.once === 'true';
if (!campaignId) { console.error(JSON.stringify({ error: 'NEWSLETTER_CAMPAIGN_REQUIRED' })); process.exit(2); }
if (!subject) { console.error(JSON.stringify({ error: 'NEWSLETTER_SUBJECT_REQUIRED' })); process.exit(2); }

const connectionString = process.env.DATABASE_URL || process.env.OPSC_DATABASE_URL || '';
if (!connectionString) { console.error(JSON.stringify({ error: 'NEWSLETTER_DATABASE_URL_MISSING' })); process.exit(2); }
const baseUrl = (process.env.OPSC_NEWSLETTER_PUBLIC_ORIGIN || '').trim();
const secret = (process.env.OPSC_NEWSLETTER_SIGNING_SECRET || '').trim();
if (!baseUrl) { console.error(JSON.stringify({ error: 'NEWSLETTER_PUBLIC_ORIGIN_MISSING' })); process.exit(2); }
if (!secret) { console.error(JSON.stringify({ error: 'NEWSLETTER_SIGNING_SECRET_MISSING' })); process.exit(2); }

const pool = new Pool({ connectionString, max: 2 });
const sql = (text, params) => pool.query(text, params);

function log(entry) { console.log(JSON.stringify({ at: new Date().toISOString(), campaign: campaignId, ...entry })); }

async function ensureCampaign() {
  await sql(
    `INSERT INTO public.newsletter_campaigns(id, subject, status, created_at, updated_at)
     VALUES ($1,$2,'queued',$3,$3)
     ON CONFLICT (id) DO UPDATE SET subject = EXCLUDED.subject, updated_at = EXCLUDED.updated_at`,
    [campaignId, subject, new Date().toISOString()]
  );
}

async function run() {
  const status = await sql('SELECT count(*)::int AS n FROM public.newsletter_send_queue WHERE campaign_id=$1 AND status=$2', [campaignId, 'queued']);
  const queued = status.rows[0] ? status.rows[0].n : 0;
  const provider = String(process.env.OPSC_NOTIFY_EMAIL_PROVIDER || 'none').toLowerCase();
  const gate = preflight({ provider, ratePerSecond: rate, recipientCount: queued });
  if (!gate.ok) { log({ event: 'preflight_failed', problems: gate.problems, queued }); process.exit(3); }
  await ensureCampaign();
  log({ event: 'worker_start', queued, rate_per_second: rate, limit });

  let idle = 0;
  for (;;) {
    const report = await dispatchBatch({
      sql, limit, ratePerSecond: rate, baseUrl, secret, log,
      send: ({ to, headers }) => sendEmail({ to, subject, text: subject, headers })
    });
    log({ event: 'batch', ...report });
    if (once) break;
    if (report.claimed === 0) {
      idle += 1;
      if (idle >= 3) break;
      await new Promise(r => setTimeout(r, 15000));
    } else { idle = 0; }
  }
  const remaining = await sql('SELECT count(*)::int AS n FROM public.newsletter_send_queue WHERE campaign_id=$1 AND status=$2', [campaignId, 'queued']);
  log({ event: 'worker_done', remaining_queued: remaining.rows[0] ? remaining.rows[0].n : 0 });
  await pool.end();
}

run().catch(async (err) => {
  console.error(JSON.stringify({ error: 'NEWSLETTER_WORKER_FAILED', code: err.code || null, message: String(err.message || err).slice(0, 300) }));
  try { await pool.end(); } catch {}
  process.exit(1);
});
