'use strict';

const path = require('node:path');
const { inventory } = require('./source-call-inventory');

const RAW_POOL_CALL = /\bpool\s*(?:\?\.|\.)\s*(query|connect)\s*\(/g;

function inventoryPoolCallSites(rootDir) {
  return inventory(rootDir, RAW_POOL_CALL).map(site => ({
    file: site.file,
    line: site.line,
    kind: site.match.match(/(query|connect)/)[1],
    lineText: site.lineText
  }));
}

function summarize(sites) {
  const result = {};
  for (const site of sites) {
    if (!result[site.file]) result[site.file] = { query: 0, connect: 0, total: 0 };
    result[site.file][site.kind]++;
    result[site.file].total++;
  }
  return result;
}

if (require.main === module) {
  const root = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
  const sites = inventoryPoolCallSites(root);
  process.stdout.write(JSON.stringify({ root, total: sites.length, byFile: summarize(sites), sites }, null, 2) + '\n');
}

module.exports = { inventoryPoolCallSites, summarize };
