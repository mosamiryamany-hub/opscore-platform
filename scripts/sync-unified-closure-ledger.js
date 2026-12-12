#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const jsonPath = path.join(root, 'docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json');
const markdownPath = path.join(root, 'docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md');
const statuses = ['CLOSED', 'PARTIAL', 'OPEN', 'BLOCKED'];

function countsFor(items) {
  const counts = Object.fromEntries(statuses.map((status) => [status, 0]));
  for (const item of items) {
    if (!statuses.includes(item.status)) throw new Error(`Unknown status for item ${item.id}: ${item.status}`);
    counts[item.status] += 1;
  }
  return counts;
}

function parseItemRows(lines) {
  const rows = new Map();
  const pattern = /^\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(CLOSED|PARTIAL|OPEN|BLOCKED)\s*\|/;
  lines.forEach((line, index) => {
    const match = pattern.exec(line);
    if (!match) return;
    const id = Number(match[1]);
    if (rows.has(id)) throw new Error(`Duplicate Markdown row for item ${id}`);
    rows.set(id, { index, section: Number(match[2]), status: match[3] });
  });
  return rows;
}

function replaceCell(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ');
}

function sectionCounts(items) {
  const bySection = new Map();
  for (const item of items) {
    const section = Number(item.section);
    if (!bySection.has(section)) bySection.set(section, { items: 0, ...Object.fromEntries(statuses.map((s) => [s, 0])) });
    const counts = bySection.get(section);
    counts.items += 1;
    counts[item.status] += 1;
  }
  return bySection;
}

function buildSummaryBlock(items, counts, mainSha, generatedAt) {
  const sections = sectionCounts(items);
  const lines = [
    '## Scoreboard',
    '',
    '| Status | Count |',
    '|--------|------:|',
    `| CLOSED | ${counts.CLOSED} |`,
    `| PARTIAL | ${counts.PARTIAL} |`,
    `| OPEN | ${counts.OPEN} |`,
    `| BLOCKED | ${counts.BLOCKED} |`,
    `| **Total** | **${items.length}** |`,
    '',
    `**Closure progress (CLOSED only):** ${counts.CLOSED}/${items.length}`,
    '',
    '## Section summary',
    '',
    '| Section | Items | CLOSED | PARTIAL | OPEN | BLOCKED |',
    '|--------:|------:|-------:|--------:|-----:|--------:|',
  ];
  for (const [section, values] of [...sections.entries()].sort((a, b) => a[0] - b[0])) {
    lines.push(`| ${section} | ${values.items} | ${values.CLOSED} | ${values.PARTIAL} | ${values.OPEN} | ${values.BLOCKED} |`);
  }
  return lines;
}

function synchronize(json, markdown, { mainSha, generatedAt }) {
  const items = json.items;
  if (!Array.isArray(items) || items.length !== 242) throw new Error('Expected exactly 242 canonical ledger items');
  const byId = new Map(items.map((item) => [Number(item.id), item]));
  if (byId.size !== items.length) throw new Error('Canonical JSON contains duplicate item IDs');

  const lines = markdown.split(/\r?\n/);
  const rows = parseItemRows(lines);
  if (rows.size !== items.length) throw new Error(`Expected ${items.length} Markdown item rows; found ${rows.size}`);

  for (const [id, row] of rows) {
    const item = byId.get(id);
    if (!item) throw new Error(`Markdown contains item ${id}, absent from JSON`);
    if (row.status !== item.status || row.section !== Number(item.section)) {
      lines[row.index] = `| ${id} | ${item.section} | ${item.status} | ${replaceCell(item.title)} | ${replaceCell(item.evidence)} |`;
    }
  }

  const scoreboardIndex = lines.indexOf('## Scoreboard');
  const sectionIndex = lines.indexOf('## Section summary');
  if (scoreboardIndex < 0 || sectionIndex <= scoreboardIndex) throw new Error('Could not locate ledger scoreboard and section summary');
  let endIndex = lines.findIndex((line, i) => i > sectionIndex && /^##\s/.test(line));
  if (endIndex < 0) endIndex = lines.length;
  lines.splice(scoreboardIndex, endIndex - scoreboardIndex, ...buildSummaryBlock(items, countsFor(items), mainSha, generatedAt));

  const date = generatedAt.slice(0, 10);
  const normalized = lines.join('\n')
    .replace(/^> Updated .*$/m, `> Updated ${date} (canonical JSON projection): JSON is authoritative.`)
    .replace(/^\*\*Generated \(UTC\):\*\* .*$/m, `**Generated (UTC):** ${generatedAt}`)
    .replace(/^\*\*Main pointer[^\n]*$/m, `**Main pointer after closure-ledger rebind:** ${mainSha}`)
    .replace(/^\*\*Current-main pointer:\*\* .*$/m, `**Current-main pointer:** ${mainSha}`);
  return normalized.endsWith('\n') ? normalized : `${normalized}\n`;
}

function validate(json, markdown) {
  const errors = [];
  const items = json.items;
  const expectedCounts = countsFor(items);
  const rows = parseItemRows(markdown.split(/\r?\n/));
  const byId = new Map(items.map((item) => [Number(item.id), item]));
  if (rows.size !== items.length) errors.push(`Markdown rows ${rows.size} != JSON items ${items.length}`);
  for (const [id, item] of byId) {
    const row = rows.get(id);
    if (!row) errors.push(`Markdown is missing item ${id}`);
    else {
      if (row.status !== item.status) errors.push(`Item ${id} status ${row.status} != JSON ${item.status}`);
      if (row.section !== Number(item.section)) errors.push(`Item ${id} section ${row.section} != JSON ${item.section}`);
    }
  }
  if (JSON.stringify(json.counts) !== JSON.stringify(expectedCounts)) errors.push('JSON counts do not match item statuses');

  const scoreboard = markdown.split('## Scoreboard')[1]?.split('## Section summary')[0] ?? '';
  for (const status of statuses) {
    const match = new RegExp(`^\\| ${status} \\| (\\d+) \\|$`, 'm').exec(scoreboard);
    if (!match || Number(match[1]) !== expectedCounts[status]) errors.push(`Markdown scoreboard mismatch for ${status}`);
  }
  const totalMatch = /^\| \*\*Total\*\* \| \*\*(\d+)\*\* \|$/m.exec(scoreboard);
  if (!totalMatch || Number(totalMatch[1]) !== items.length) errors.push('Markdown scoreboard total mismatch');

  const sectionSummary = markdown.split('## Section summary')[1]?.split(/\n##\s/)[0] ?? '';
  const sectionRows = new Map();
  const sectionPattern = /^\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|\s*(\d+)\s*\|$/gm;
  let match;
  while ((match = sectionPattern.exec(sectionSummary))) {
    sectionRows.set(Number(match[1]), match.slice(2).map(Number));
  }
  for (const [section, value] of sectionCounts(items)) {
    const actual = sectionRows.get(section);
    const expected = [value.items, value.CLOSED, value.PARTIAL, value.OPEN, value.BLOCKED];
    if (!actual || JSON.stringify(actual) !== JSON.stringify(expected)) errors.push(`Markdown section summary mismatch for section ${section}`);
  }
  if (!markdown.includes(`**Main pointer after closure-ledger rebind:** ${json.main}`)) errors.push('Markdown main pointer does not match JSON main');
  if (!markdown.includes(`**Current-main pointer:** ${json.main}`)) errors.push('Markdown current-main pointer does not match JSON main');
  return errors;
}

function atomicWrite(file, content) {
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, content, 'utf8');
  fs.renameSync(temp, file);
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--check') {
    const json = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    const markdown = fs.readFileSync(markdownPath, 'utf8');
    const errors = validate(json, markdown);
    if (errors.length) {
      for (const error of errors) console.error(`LEDGER_PARITY_FAIL: ${error}`);
      process.exitCode = 1;
    } else {
      console.log(`LEDGER_PARITY_PASS: ${json.items.length} items; ${JSON.stringify(json.counts)}; main=${json.main}`);
    }
    return;
  }
  if (args[0] !== '--write' || args.length !== 3 || args[1] !== '--main-sha' || !/^[a-f0-9]{40}$/.test(args[2])) {
    console.error('Usage: node scripts/sync-unified-closure-ledger.js --check | --write --main-sha <40-char-commit-sha>');
    process.exitCode = 2;
    return;
  }

  const json = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const generatedAt = new Date().toISOString();
  const mainSha = args[2];
  const counts = countsFor(json.items);
  json.main = mainSha;
  json.mainHead = mainSha;
  json.repositoryHeadAtMetadataRefresh = mainSha;
  json.updatedAt = generatedAt;
  json.counts = counts;
  json.statusCountsComputedFromItems = true;
  json.statusCountsBasis = `Computed directly from all ${json.items.length} item status fields in this ledger at main ${mainSha}.`;
  json.mainHeadNote = `Rebound to observed main ${mainSha}; no item status was changed by this projection synchronization.`;
  json.rebindNote = `Metadata and Markdown projection synchronized to main ${mainSha}; all item statuses remain unchanged.`;

  const markdown = fs.readFileSync(markdownPath, 'utf8');
  const updatedMarkdown = synchronize(json, markdown, { mainSha, generatedAt });
  const updatedJson = `${JSON.stringify(json, null, 2)}\n`;
  atomicWrite(jsonPath, updatedJson);
  atomicWrite(markdownPath, updatedMarkdown);
  const errors = validate(json, updatedMarkdown);
  if (errors.length) {
    for (const error of errors) console.error(`LEDGER_PARITY_FAIL: ${error}`);
    process.exitCode = 1;
    return;
  }
  console.log(`LEDGER_SYNC_PASS: ${json.items.length} items; ${JSON.stringify(counts)}; main=${mainSha}`);
}

main();
