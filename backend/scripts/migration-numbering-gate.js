#!/usr/bin/env node
'use strict';
/* Item 38 — migration numbering gate.
   Fails when a NEW duplicate numeric prefix or a NEW gap appears in
   backend/sql/postgres/*.sql relative to a frozen baseline.
   Existing anomalies are recorded, not silently accepted. */
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '..', 'sql', 'postgres');
const BASELINE = path.join(DIR, '.numbering-baseline.json');
const FNAME = /^(\d{3})([a-z]?)_[^\s]*\.sql$/;

function collect(dir = DIR) {
  const names = fs.readdirSync(dir).filter((f) => FNAME.test(f)).sort();
  return names.map((file) => {
    const m = FNAME.exec(file);
    return { file, prefix: m[1], suffix: m[2], num: Number(m[1]) };
  });
}

function analyze(entries) {
  const byPrefix = new Map();
  for (const e of entries) {
    if (!byPrefix.has(e.prefix)) byPrefix.set(e.prefix, []);
    byPrefix.get(e.prefix).push(e.file);
  }
  const duplicates = [...byPrefix.entries()]
    .filter(([, files]) => files.length > 1)
    .map(([prefix, files]) => ({ prefix, files }))
    .sort((a, b) => a.prefix.localeCompare(b.prefix));

  const nums = [...new Set(entries.map((e) => e.num))].sort((a, b) => a - b);
  const min = nums.length ? nums[0] : 0;
  const max = nums.length ? nums[nums.length - 1] : 0;
  const present = new Set(nums);
  const gaps = [];
  for (let i = min; i <= max; i += 1) if (!present.has(i)) gaps.push(String(i).padStart(3, '0'));

  return {
    count: entries.length,
    uniquePrefixes: byPrefix.size,
    min: String(min).padStart(3, '0'),
    max: String(max).padStart(3, '0'),
    duplicates,
    gaps,
    duplicatePrefixes: duplicates.map((d) => d.prefix),
  };
}

function loadBaseline(p = BASELINE) {
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function verify(report, baseline) {
  const known = new Set(baseline.duplicatePrefixes || []);
  const knownGaps = new Set(baseline.gaps || []);
  const violations = [];
  for (const d of report.duplicates) {
    if (!known.has(d.prefix)) {
      violations.push({ code: 'MIGRATION_DUPLICATE_PREFIX', prefix: d.prefix, files: d.files });
    }
  }
  for (const g of report.gaps) {
    if (!knownGaps.has(g)) violations.push({ code: 'MIGRATION_NUMBER_GAP', number: g });
  }
  return violations;
}

function main(argv) {
  const entries = collect();
  const report = analyze(entries);
  const wantUpdate = argv.includes('--update-baseline');
  const json = argv.includes('--json');

  if (wantUpdate) {
    fs.writeFileSync(
      BASELINE,
      JSON.stringify(
        {
          frozenAt: new Date().toISOString(),
          reason:
            'Legacy numbering anomalies frozen so the gate blocks NEW duplicates/gaps only. Item 38 remains OPEN until the listed files are renumbered.',
          duplicatePrefixes: report.duplicatePrefixes,
          gaps: report.gaps,
          files: report.count,
        },
        null,
        2,
      ) + '\n',
    );
  }

  const baseline = loadBaseline();
  if (!baseline) {
    console.error('MIGRATION_NUMBERING_BASELINE_MISSING: run with --update-baseline once, review, commit.');
    return 2;
  }
  const violations = verify(report, baseline);
  const out = { ...report, baseline, violations, ok: violations.length === 0 };
  if (json) console.log(JSON.stringify(out, null, 2));
  else {
    console.log(
      `migrations=${report.count} uniquePrefixes=${report.uniquePrefixes} range=${report.min}..${report.max}` +
        ` knownDuplicates=${baseline.duplicatePrefixes.length} knownGaps=${baseline.gaps.length}` +
        ` newViolations=${violations.length}`,
    );
    for (const v of violations) console.log('  VIOLATION', v.code, v.prefix || v.number, v.files ? v.files.join(',') : '');
  }
  return violations.length === 0 ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { collect, analyze, verify, loadBaseline, BASELINE, DIR };
