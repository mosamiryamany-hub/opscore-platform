#!/usr/bin/env node
'use strict';

/*
 * Item 49 — system operations inventory.
 *
 * Builds the inventory of backup, restore, maintenance, monitoring and admin
 * entry points from the code itself instead of from prose: for every operational
 * script it records the environment contract, whether a tenant identity is
 * required, whether it opens a signed RLS context, whether it writes an audit row
 * and whether it mutates data. A platform-wide operation (a full-database backup)
 * is legitimate, but it has to be declared as such in
 * docs/verification/SYSTEM_OPERATIONS_SCOPE_REGISTER.json with a reason; anything
 * undeclared fails the gate.
 *
 * Usage:
 *   node scripts/system-operations-inventory.js --out <file>
 *   node scripts/system-operations-inventory.js --check      (gate; exit 1 on a gap)
 */

const fs = require('node:fs');
const path = require('node:path');

const backendRoot = path.resolve(__dirname, '..');
const scriptsDir = path.join(backendRoot, 'scripts');
const registerPath = path.join(backendRoot, 'docs', 'verification', 'SYSTEM_OPERATIONS_SCOPE_REGISTER.json');

const OPERATION_PATTERN = /(backup|restore|maintenance|monitor|prune|vacuum|archive|rotate|ops[-_]|watchdog|retention)/i;
const NON_OPERATION = /(test|selftest|fixture|example|fixture-)/i;

function listOperationalScripts() {
  return fs.readdirSync(scriptsDir)
    .filter((name) => /\.(js|cjs|mjs|sh)$/.test(name))
    .filter((name) => OPERATION_PATTERN.test(name))
    .filter((name) => !NON_OPERATION.test(name))
    .sort();
}

function factsFor(name) {
  const file = path.join(scriptsDir, name);
  const source = fs.readFileSync(file, 'utf8');
  const envVars = [...new Set(source.match(/OPSC_[A-Z0-9_]+/g) || [])].sort();
  const destructive = /\b(DELETE\s+FROM|TRUNCATE|DROP\s+TABLE|DROP\s+DATABASE)\b/i.test(source);
  const writes = /\b(INSERT\s+INTO|UPDATE\s+[a-z_]+\s+SET|COPY\s+[a-z_]+)/i.test(source);
  const opensSignedContext = /createSignedRlsSessionContext|runWithRequest|requireSignedContext|withTenantTransaction/.test(source);
  const mentionsTenant = /organization_id|tenantId|tenant_id/.test(source);
  const writesAudit = /recordAudit|activity_log|ops\.audit|audit_events/.test(source);
  const takesExplicitOrg = /OPSC_[A-Z0-9_]*ORGANIZATION[A-Z0-9_]*/.test(source);
  const shell = name.endsWith('.sh');
  return {
    script: name,
    kind: shell ? 'operator-shell-wrapper' : 'node-cli',
    envVars,
    requiresExplicitOrganization: takesExplicitOrg,
    signedTenantContext: opensSignedContext,
    mentionsTenantColumns: mentionsTenant,
    writesData: writes,
    destructiveStatements: destructive,
    writesAuditRow: writesAudit
  };
}

// Every operational entry point carries a reviewed scope declaration. The tool
// checks the declaration against what the code can be shown to do, so a script
// cannot be filed as harmless while it reaches tenant data.
function scopeProblem(entry, declaration) {
  if (!declaration) return 'NOT_DECLARED';
  if (!['platform', 'tenant', 'tenant-agnostic'].includes(declaration.scope)) return 'INVALID_SCOPE';
  if (declaration.scope === 'tenant-agnostic' && entry.mentionsTenantColumns) return 'SCOPE_UNDERSTATED';
  if (declaration.scope === 'tenant' && !entry.signedTenantContext) return 'TENANT_SCOPE_WITHOUT_SIGNED_CONTEXT';
  if (typeof declaration.reason !== 'string' || declaration.reason.trim().length < 20) return 'REASON_MISSING';
  if (typeof declaration.owner !== 'string' || !declaration.owner.trim()) return 'OWNER_MISSING';
  const today = new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(declaration.reviewBy || '')) || declaration.reviewBy < today) return 'REVIEW_EXPIRED';
  return null;
}

function loadRegister() {
  if (!fs.existsSync(registerPath)) return { schemaVersion: 'opscore.system-operations-scope.v1', platform: {} };
  return JSON.parse(fs.readFileSync(registerPath, 'utf8'));
}

function build() {
  const register = loadRegister();
  const declared = register.operations || {};
  const entries = listOperationalScripts().map((name) => {
    const facts = factsFor(name);
    const declaration = declared[name] || null;
    const problem = scopeProblem(facts, declaration);
    return {
      ...facts,
      scope: declaration ? declaration.scope : 'UNDECLARED',
      scopeProblem: problem,
      permissionRequired: declaration ? declaration.permissionRequired || null : null,
      reason: declaration ? declaration.reason : null,
      owner: declaration ? declaration.owner : null,
      reviewBy: declaration ? declaration.reviewBy : null
    };
  });
  const gaps = entries.filter((entry) => entry.scopeProblem);
  return {
    schemaVersion: 'opscore.system-operations-inventory.v1',
    generatedFrom: 'backend/scripts',
    scriptCount: entries.length,
    entries,
    gaps: gaps.map((entry) => `${entry.script}:${entry.scopeProblem}`),
    undeclaredPlatformScope: gaps.length
  };
}

function main() {
  const outIndex = process.argv.indexOf('--out');
  const outPath = outIndex > -1 ? process.argv[outIndex + 1] : path.join(process.cwd(), 'system-operations-inventory.json');
  const check = process.argv.includes('--check');
  const inventory = build();
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(inventory, null, 2) + '\n');
  console.log(`SYSTEM_OPS_INVENTORY scripts=${inventory.scriptCount} tenant=${inventory.entries.filter((e) => e.scope === 'tenant').length} tenant_agnostic=${inventory.entries.filter((e) => e.scope === 'tenant-agnostic').length} platform=${inventory.entries.filter((e) => e.scope === 'platform').length} undeclared=${inventory.undeclaredPlatformScope}`);
  for (const entry of inventory.entries) {
    console.log(`SYSTEM_OPS ${entry.scope} ${entry.script} env=${entry.envVars.length} destructive=${entry.destructiveStatements} audit=${entry.writesAuditRow}`);
  }
  if (inventory.undeclaredPlatformScope > 0) {
    console.error('SYSTEM_OPS_UNDECLARED_PLATFORM_SCOPE ' + JSON.stringify(inventory.gaps));
    if (check) process.exit(1);
  }
}

module.exports = { build, listOperationalScripts, factsFor, scopeProblem, OPERATION_PATTERN, NON_OPERATION };

if (require.main === module) main();
