'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { inventory, scanText } = require('./source-call-inventory');

// Restrict to literal false as the third argument. The match spans newlines.
const SESSION_SCOPED = /set_config\s*\(\s*(['"])([^'"\n]+)\1\s*,\s*([^,]+?)\s*,\s*false\s*\)/gi;

function listSqlFiles(rootDir, acc = []) {
  if (!fs.existsSync(rootDir)) return acc;
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) listSqlFiles(full, acc);
    else if (entry.isFile() && entry.name.endsWith('.sql')) acc.push(full);
  }
  return acc.sort();
}

function inventorySessionScopedSites(rootDir) {
  const suppliedRoot = path.resolve(rootDir);
  const backendRoot = path.basename(suppliedRoot) === 'src' ? path.dirname(suppliedRoot) : suppliedRoot;
  const sourceRoot = path.basename(suppliedRoot) === 'src' ? suppliedRoot : path.join(backendRoot, 'src');
  const sourceSites = inventory(sourceRoot, SESSION_SCOPED);
  const sqlRoot = path.join(backendRoot, 'sql', 'postgres');
  const sqlSites = listSqlFiles(sqlRoot).flatMap(full => {
    const relative = path.relative(backendRoot, full).replace(/\\\\/g, '/');
    return scanText(relative, fs.readFileSync(full, 'utf8'), SESSION_SCOPED);
  });
  return [...sourceSites, ...sqlSites].map(site => ({
    file: site.file,
    line: site.line,
    guc: site.match.match(/set_config\s*\(\s*(['"])([^'"\n]+)/i)?.[2] || null,
    call: site.match.replace(/\s+/g, ' ').trim(),
    key: site.file + '::' + site.match.replace(/\s+/g, ' ').trim()
  }));
}

if (require.main === module) {
  const root = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
  const sites = inventorySessionScopedSites(root);
  process.stdout.write(JSON.stringify({ root, total: sites.length, sites }, null, 2) + '\n');
}

module.exports = { inventorySessionScopedSites };
