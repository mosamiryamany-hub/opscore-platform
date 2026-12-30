'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { loadConsents } = require('../lib/store');
const { SuppressionList } = require('../lib/suppression');
const { computeSendPlan } = require('../lib/warmup');

function main() {
  const dataDir = process.argv[2] || process.env.OPSC_OUTREACH_DATA_DIR || path.join(__dirname, '..', 'data');
  const consents = loadConsents(path.join(dataDir, 'consent-events.jsonl'));
  const suppression = SuppressionList.load(path.join(dataDir, 'suppression.json'));
  const totals = (() => { try { return JSON.parse(fs.readFileSync(path.join(dataDir, 'totals.json'), 'utf8')); } catch { return { sent: 0, bounced: 0, complained: 0 }; } })();

  const byStatus = consents.reduce((acc, record) => { acc[record.status] = (acc[record.status] || 0) + 1; return acc; }, {});
  const plan = computeSendPlan({ dayIndex: Number(process.argv[3] || 0), eligible: byStatus.confirmed || 0, totals });
  console.log(JSON.stringify({
    consents: byStatus,
    suppression: suppression.toJSON().reduce((acc, entry) => { acc[entry.reason] = (acc[entry.reason] || 0) + 1; return acc; }, {}),
    totals, rates: plan.rates, paused: plan.paused, reasons: plan.reasons, capToday: plan.cap,
    wouldAllow: plan.allow, plan: plan.plan
  }, null, 2));
}

main();
