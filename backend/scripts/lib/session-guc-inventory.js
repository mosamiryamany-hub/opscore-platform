'use strict';

const path = require('node:path');
const { inventory } = require('./source-call-inventory');

// Restrict to literal false as the third argument. The match spans newlines.
const SESSION_SCOPED = /set_config\s*\(\s*(['"])([^'"\\n]+)\1\s*,\s*([^,]+?)\s*,\s*false\s*\)/gi;

function inventorySessionScopedSites(rootDir) {
  return inventory(rootDir, SESSION_SCOPED).map(site => ({
    file: site.file,
    line: site.line,
    guc: site.match.match(/set_config\s*\(\s*(['"])([^'"\\n]+)/i)?.[2] || null,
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
