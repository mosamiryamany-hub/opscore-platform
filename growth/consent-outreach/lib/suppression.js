'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { normalizeEmail } = require('./consent');

const SUPPRESSION_REASONS = new Set(['unsubscribe', 'bounce', 'complaint', 'manual']);

class SuppressionList {
  constructor(entries = []) {
    this.entries = new Map();
    for (const entry of entries) {
      if (entry && entry.email) this.add(entry.email, entry.reason || 'manual', entry);
    }
  }

  add(email, reason, meta = {}) {
    const key = normalizeEmail(email);
    if (!key) return;
    if (!SUPPRESSION_REASONS.has(reason)) {
      throw Object.assign(new Error('SUPPRESSION_UNKNOWN_REASON'), { code: 'SUPPRESSION_UNKNOWN_REASON' });
    }
    const existing = this.entries.get(key);
    if (existing && existing.reason === reason) return;
    this.entries.set(key, {
      email: key,
      reason,
      at: meta.at || new Date().toISOString(),
      source: meta.source || 'manual',
      detail: meta.detail || null
    });
  }

  has(email) { return this.entries.has(normalizeEmail(email)); }
  get(email) { return this.entries.get(normalizeEmail(email)); }
  get size() { return this.entries.size; }
  toJSON() { return [...this.entries.values()]; }

  static load(file) {
    if (!fs.existsSync(file)) return new SuppressionList();
    try {
      return new SuppressionList(JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch {
      return new SuppressionList();
    }
  }

  save(file) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(this.toJSON(), null, 2));
  }
}

module.exports = { SuppressionList, SUPPRESSION_REASONS };
