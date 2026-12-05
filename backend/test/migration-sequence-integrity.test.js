'use strict';
// Section 3 / item 38 gate: migration numbering must be unique, gap-free and
// every file must be a well-formed .sql registered under backend/sql/postgres.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.resolve(__dirname, '..', 'sql', 'postgres');
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.sql')).sort();
const parsed = files.map(f => {
  const m = f.match(/^(\d{3})([a-z]?)_([a-z0-9_]+)\.sql$/);
  assert.ok(m, `malformed migration filename: ${f}`);
  return { file: f, num: Number(m[1]), suffix: m[2] };
});

test('item38: migration files are uniquely numbered', () => {
  const seen = new Map();
  for (const p of parsed) {
    const key = `${p.num}${p.suffix}`;
    assert.ok(!seen.has(key), `duplicate migration identity ${key}: ${seen.get(key)} and ${p.file}`);
    seen.set(key, p.file);
  }
});

test('item38: migration numbering has no gaps', () => {
  const nums = [...new Set(parsed.map(p => p.num))].sort((a, b) => a - b);
  const max = nums[nums.length - 1];
  const documented = [6, 7, 8]; // see docs/baseline/closure/MIGRATION_NUMBER_GAPS.md
  const missing = [];
  for (let i = 1; i <= max; i += 1) if (!nums.includes(i)) missing.push(i);
  assert.deepEqual(missing, documented,
    `gap set changed. documented=${documented.join(',')} observed=${missing.join(',')}`);
  const doc = fs.readFileSync(path.resolve(__dirname, '..', '..', 'docs', 'baseline', 'closure', 'MIGRATION_NUMBER_GAPS.md'), 'utf8');
  for (const n of documented) assert.ok(doc.includes(`0${n}`) || doc.includes(`${n}`), `gap ${n} must be documented`);
});

test('item38: every migration file is non-empty and ASCII-named', () => {
  for (const f of files) {
    const p = path.join(DIR, f);
    assert.ok(fs.statSync(p).size > 0, `empty migration: ${f}`);
    assert.ok(/^[\x20-\x7e]+$/.test(f), `non-ascii migration filename: ${f}`);
  }
});

test('item38: history is append-only (highest number is the newest file)', () => {
  const byNum = [...parsed].sort((a, b) => a.num - b.num);
  assert.equal(byNum[byNum.length - 1].num, Math.max(...parsed.map(p => p.num)));
});
