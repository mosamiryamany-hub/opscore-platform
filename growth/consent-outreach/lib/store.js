'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { normalizeEmail } = require('./consent');

function appendEvent(file, event) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${JSON.stringify(event)}\n`);
}

function loadEvents(file) {
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      // an audit log is append-only: a torn line is skipped, never rewritten
    }
  }
  return out;
}

function reduceConsents(events) {
  const byEmail = new Map();
  for (const event of events) {
    if (!event || typeof event !== 'object') continue;
    if (event.type === 'consent' && event.record && event.record.email) {
      byEmail.set(normalizeEmail(event.record.email), { ...event.record });
      continue;
    }
    const key = event.email ? normalizeEmail(event.email) : null;
    if (!key) continue;
    const record = byEmail.get(key);
    if (!record) continue;
    if (event.type === 'confirmed') {
      record.status = 'confirmed';
      record.confirmedAt = event.at || record.confirmedAt;
    }
    if (event.type === 'withdrawn' || event.type === 'unsubscribe') {
      record.status = 'withdrawn';
      record.withdrawnAt = event.at || record.withdrawnAt;
    }
  }
  return [...byEmail.values()];
}

function loadConsents(file) {
  return reduceConsents(loadEvents(file));
}

module.exports = { appendEvent, loadEvents, reduceConsents, loadConsents };
