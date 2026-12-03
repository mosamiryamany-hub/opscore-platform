'use strict';

/**
 * OpsCore WS-03 / A7 — SECURITY DEFINER / search_path audit (report-first).
 *
 * A SECURITY DEFINER function that does not pin `search_path` can be hijacked by
 * a caller-controlled schema (schema poisoning). This scanner enumerates every
 * SECURITY DEFINER declaration under sql/postgres (and any extra dirs passed in)
 * and classifies whether the enclosing definition pins search_path.
 *
 * Default mode is report-only (exit 0) so it can run in CI without inventing a
 * pass/fail gate that the evidence does not yet support. `--strict` exits 1 when
 * unpinned definitions exist, which is the gate to enable once A7 is remediated.
 */

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_DIRS = [path.join(__dirname, '..', 'sql', 'postgres')];

function walk(dir, acc) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (/\.sql$/i.test(entry.name)) acc.push(full);
  }
  return acc;
}

function stripSqlComments(text) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] === '-' && text[i + 1] === '-') {
      while (i < text.length && text[i] !== '\n') i += 1;
      continue;
    }
    if (text[i] === '/' && text[i + 1] === '*') {
      i += 2;
      while (i + 1 < text.length && !(text[i] === '*' && text[i + 1] === '/')) i += 1;
      i = Math.min(text.length, i + 2);
      continue;
    }
    out += text[i];
    i += 1;
  }
  return out;
}

function classifySql(text) {
  const findings = [];
  const cleaned = stripSqlComments(text);
  const re = /SECURITY\s+DEFINER/gi;
  let m;
  while ((m = re.exec(cleaned)) !== null) {
    const idx = m.index;
    const line = cleaned.slice(0, idx).split('\n').length;
    const head = cleaned.slice(Math.max(0, idx - 20000), idx);
    const tail = cleaned.slice(idx, Math.min(cleaned.length, idx + 6000));
    const createMatch = /CREATE\s+(?:OR\s+REPLACE\s+)?(FUNCTION|PROCEDURE)\s+([A-Za-z0-9_."]+)/ig;
    let name = '(unresolved)';
    let kind = null;
    let cm;
    while ((cm = createMatch.exec(head)) !== null) {
      kind = cm[1];
      name = cm[2];
    }
    // Comment-only mentions have no preceding CREATE FUNCTION/PROCEDURE in window.
    if (!kind) continue;
    const window = head.slice(-500) + tail;
    const pinned = /SET\s+search_path\s*(=|TO)/i.test(window);
    const qualified = /SET\s+search_path\s*=\s*''/i.test(window);
    findings.push({
      line,
      name,
      searchPathPinned: pinned,
      searchPathEmpty: qualified,
      snippet: (tail.split('\n')[0] || '').trim().slice(0, 160)
    });
  }
  return findings;
}

function main() {
  const args = process.argv.slice(2);
  const strict = args.includes('--strict');
  const jsonOut = args.includes('--json');
  const extraDirs = args.filter((a) => !a.startsWith('--'));
  const dirs = extraDirs.length ? extraDirs : (process.env.OPSC_AUDIT_SQL_DIRS ? process.env.OPSC_AUDIT_SQL_DIRS.split(path.delimiter) : DEFAULT_DIRS);

  const files = [];
  const missingDirectories = [];
  for (const dir of dirs) {
    const resolved = path.resolve(dir);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      missingDirectories.push(resolved);
      continue;
    }
    walk(resolved, files);
  }

  const perFile = [];
  let total = 0;
  let pinned = 0;
  const findings = [];

  for (const file of files.sort()) {
    const text = fs.readFileSync(file, 'utf8');
    const rows = classifySql(text);
    if (!rows.length) continue;
    total += rows.length;
    const filePinned = rows.filter((r) => r.searchPathPinned).length;
    pinned += filePinned;
    perFile.push({ file: path.basename(file), definitions: rows.length, pinned: filePinned });
    for (const row of rows) {
      if (!row.searchPathPinned) findings.push({ file: path.basename(file), ...row });
    }
  }

  const report = {
    schemaVersion: 'opscore.security-definer-audit.v1',
    mode: strict ? 'strict' : 'report',
    directories: dirs.map((d) => path.basename(path.resolve(d))),
    missingDirectories,
    filesScanned: files.length,
    definitions: total,
    searchPathPinned: pinned,
    unpinned: findings.length,
    verdict: findings.length === 0 && total > 0 ? 'PINNED' : total === 0 ? 'NO_DEFINITIONS_FOUND' : 'FINDINGS_REQUIRE_REVIEW',
    perFile,
    findings
  };

  // Strict mode is a machine gate: emit the JSON report so CI consumers and
  // tests can parse stdout; the fail-closed exit code below is unchanged.
  if (jsonOut || strict) console.log(JSON.stringify(report, null, 2));
  else {
    console.log('SECURITY DEFINER audit — ' + report.verdict);
    console.log('files=' + report.filesScanned + ' definitions=' + report.definitions + ' pinned=' + report.searchPathPinned + ' unpinned=' + report.unpinned);
    for (const f of findings.slice(0, 20)) console.log('  - ' + f.file + ':' + f.line + ' ' + f.name);
  }

  // Strict mode is fail-closed: an empty or missing scan target is not evidence
  // that the repository contains no unsafe SECURITY DEFINER functions.
  process.exit(strict && (findings.length > 0 || total === 0 || missingDirectories.length > 0) ? 1 : 0);
}

if (require.main === module) main();

module.exports = { classifySql };
