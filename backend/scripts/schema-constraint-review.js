#!/usr/bin/env node
'use strict';
/* Item 40 — FK / composite / unique / check review, statically from the SQL sources.
   Does not need a database: it inventories every CREATE TABLE block in
   backend/db/*.sql and backend/sql/postgres/*.sql and reports structural gaps. */
const fs = require('node:fs');
const path = require('node:path');

const ROOTS = [
  path.join(__dirname, '..', 'db'),
  path.join(__dirname, '..', 'sql', 'postgres'),
];

function sqlFiles(roots = ROOTS) {
  const out = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const f of fs.readdirSync(root)) if (f.endsWith('.sql')) out.push(path.join(root, f));
  }
  return out.sort();
}

function parseTables(text, file) {
  const tables = [];
  // Strip line comments to reduce false parse failures on annotated DDL.
  const cleaned = text.replace(/--[^\n]*/g, '');
  // Balanced-paren extractor: handles nested CHECK() and multi-line CREATE TABLE.
  const startRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?public"?\.)?"?([A-Za-z0-9_]+)"?/gi;
  let m;
  while ((m = startRe.exec(cleaned)) !== null) {
    const name = m[1];
    let i = startRe.lastIndex;
    while (i < cleaned.length && /\s/.test(cleaned[i])) i += 1;
    if (cleaned[i] !== '(') continue;
    let depth = 0;
    const bodyStart = i + 1;
    for (; i < cleaned.length; i += 1) {
      const ch = cleaned[i];
      if (ch === '(') depth += 1;
      else if (ch === ')') {
        depth -= 1;
        if (depth === 0) {
          const body = cleaned.slice(bodyStart, i);
          tables.push({
            name,
            file,
            hasPrimaryKey: /\bPRIMARY\s+KEY\b/i.test(body),
            foreignKeys: (body.match(/\bREFERENCES\b/gi) || []).length,
            uniques: (body.match(/\bUNIQUE\b/gi) || []).length,
            checks: (body.match(/\bCHECK\s*\(/gi) || []).length,
            notNulls: (body.match(/\bNOT\s+NULL\b/gi) || []).length,
            compositeUnique: /UNIQUE\s*\([^)]*,[^)]*\)/i.test(body),
            tenantColumn: /\b(tenant_id|organization_id)\b/i.test(body),
          });
          startRe.lastIndex = i + 1;
          break;
        }
      }
    }
  }
  return tables;
}

function review(files = sqlFiles()) {
  const tables = [];
  const parseErrors = [];
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8');
    const before = tables.length;
    tables.push(...parseTables(text, path.relative(path.join(__dirname, '..'), f)));
    if (tables.length === before) {
      const cleaned = text.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
      // Only flag true DDL table definitions with a column list, not mentions in comments/docs.
      if (/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?public"?\.)?"?[A-Za-z0-9_]+"?\s*\(/i.test(cleaned)) {
        parseErrors.push({ file: path.relative(path.join(__dirname, '..'), f), reason: 'CREATE TABLE present but no block parsed' });
      }
    }
  }
  const withoutPk = tables.filter((t) => !t.hasPrimaryKey).map((t) => ({ name: t.name, file: t.file }));
  const tenantNoComposite = tables
    .filter((t) => t.tenantColumn && !t.compositeUnique && t.uniques === 0)
    .map((t) => ({ name: t.name, file: t.file }));
  const summary = {
    tablesParsed: tables.length,
    filesScanned: files.length,
    foreignKeyReferences: tables.reduce((a, t) => a + t.foreignKeys, 0),
    uniqueConstraints: tables.reduce((a, t) => a + t.uniques, 0),
    checkConstraints: tables.reduce((a, t) => a + t.checks, 0),
    notNullColumns: tables.reduce((a, t) => a + t.notNulls, 0),
    tablesWithoutPrimaryKey: withoutPk,
    tenantTablesWithoutCompositeUnique: tenantNoComposite,
    parseErrors,
  };
  summary.ok = withoutPk.length === 0 && parseErrors.length === 0;
  return summary;
}

function main(argv) {
  const summary = review();
  const outIdx = argv.indexOf('--out');
  if (outIdx !== -1 && argv[outIdx + 1]) fs.writeFileSync(argv[outIdx + 1], JSON.stringify(summary, null, 2) + '\n');
  if (argv.includes('--json')) console.log(JSON.stringify(summary, null, 2));
  else
    console.log(
      `tables=${summary.tablesParsed} files=${summary.filesScanned} fk=${summary.foreignKeyReferences}` +
        ` unique=${summary.uniqueConstraints} check=${summary.checkConstraints} notNull=${summary.notNullColumns}` +
        ` noPk=${summary.tablesWithoutPrimaryKey.length} parseErrors=${summary.parseErrors.length}`,
    );
  return summary.ok ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { review, parseTables, sqlFiles, ROOTS };
