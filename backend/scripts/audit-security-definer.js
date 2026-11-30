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

function classifySql(text) {
  const findings = [];
  const re = /SECURITY\s+DEFINER/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    const idx = m.index;
    const line = text.slice(0, idx).split('\n').length;
    // Bound the enclosing statement window around the declaration.
    const start = Math.max(0, idx - 4000);
    const end = Math.min(text.length, idx + 6000);
    const window = text.slice(start, end);
    const head = text.slice(start, idx);
    const tail = text.slice(idx, end);
    const nameMatch = /(?:CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION|CREATE\s+(?:OR\s+REPLACE\s+)?PROCEDURE)\s+([A-Za-z0-9_."]+)/i.exec(head.slice(-2500));
    const pinned = /SET\s+search_path\s*(=|TO)/i.test(window);
    // An explicitly schema-qualified call graph is a weaker mitigation; record it.
    const qualified = /SET\s+search_path\s*=\s*''/i.test(window);
    findings.push({
      line,
      name: nameMatch ? nameMatch[1] : '(unresolved)',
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
  for (const dir of dirs) walk(path.resolve(dir), files);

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
    filesScanned: files.length,
    definitions: total,
    searchPathPinned: pinned,
    unpinned: findings.length,
    verdict: findings.length === 0 && total > 0 ? 'PINNED' : total === 0 ? 'NO_DEFINITIONS_FOUND' : 'FINDINGS_REQUIRE_REVIEW',
    perFile,
    findings
  };

  if (jsonOut) console.log(JSON.stringify(report, null, 2));
  else {
    console.log('SECURITY DEFINER audit — ' + report.verdict);
    console.log('files=' + report.filesScanned + ' definitions=' + report.definitions + ' pinned=' + report.searchPathPinned + ' unpinned=' + report.unpinned);
    for (const f of findings.slice(0, 20)) console.log('  - ' + f.file + ':' + f.line + ' ' + f.name);
  }

  process.exit(strict && findings.length > 0 ? 1 : 0);
}

if (require.main === module) main();

module.exports = { classifySql };
