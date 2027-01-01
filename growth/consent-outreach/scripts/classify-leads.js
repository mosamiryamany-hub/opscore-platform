'use strict';

// Read-only gate report: shows which rows of an external CSV could legally be emailed.
// For a list that never consented the answer is: none of them.
const fs = require('node:fs');
const path = require('node:path');
const { loadConsents } = require('../lib/store');
const { SuppressionList } = require('../lib/suppression');
const { selectRecipients } = require('../lib/guard');

function parseCsv(text) {
  const rows = [];
  let field = '';
  let row = [];
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function main() {
  const csvPath = process.argv[2];
  const dataDir = process.argv[3] || path.join(__dirname, '..', 'data');
  if (!csvPath) { console.error('usage: classify-leads.js <leads.csv> [dataDir]'); process.exit(2); }
  const rows = parseCsv(fs.readFileSync(csvPath, 'utf8')).filter((r) => r.length > 1);
  const header = rows.shift().map((h) => h.trim().toLowerCase());
  const emailIndex = header.findIndex((h) => h.includes('mail'));
  if (emailIndex < 0) { console.error('no email column found'); process.exit(2); }

  const candidates = rows.map((r) => ({ email: r[emailIndex] }));
  const consents = loadConsents(path.join(dataDir, 'consent-events.jsonl'));
  const suppression = SuppressionList.load(path.join(dataDir, 'suppression.json'));
  const { selected, rejected } = selectRecipients({ candidates, consents, suppression });
  const blocked = rejected.reduce((acc, item) => { acc[item.code] = (acc[item.code] || 0) + 1; return acc; }, {});
  console.log(JSON.stringify({ rows: rows.length, eligible: selected.length, blocked, verdict: selected.length === 0 ? 'ZERO_ELIGIBLE_NO_CONSENT_RECORD' : 'SOME_ELIGIBLE' }, null, 2));
}

main();
