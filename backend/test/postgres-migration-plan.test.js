'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const {parseMigrationFilename,compareMigrationFilenames,findNumericPrefixCollisions,buildMigrationPlan,LEGACY_CHECKSUM_RECONCILIATIONS,FORWARD_REPAIR_079_SHA256,FORWARD_REPAIR_080_SHA256,isForwardRepair079Available}=require('../src/postgres-migration-plan');
const H42='8b1dd407326d51aa1a01c9ebe09bd083b31e324203a7a48b00b141115c0f62d9',OLD42='cb62032f4764956822ea25cd412c29f8b9528a15f92ea03fa1b5e97417508d84',H44='01e18ca761e6ca97c3ac259f1a67df95a7523ba5ca57b090d0d25ffa836ef338';
const H53='238863ead435124fc0975a353aeb2c135382f8e5bfc464e14dd7e22f427041ed',OLD53='238863ebd435124fc0975a353aeb2c135382f8e5bfc464e14dd7e22f427041ed';
test('031b migration suffix is parsed and ordered correctly',()=>{assert.deepEqual(parseMigrationFilename('031b_sessions_organization_id.sql'),{filename:'031b_sessions_organization_id.sql',number:31,suffix:'b'});assert.deepEqual(['032_identity_plane_rls.sql','031b_sessions_organization_id.sql','031_digital_twin_chain_hardening.sql'].sort(compareMigrationFilenames),['031_digital_twin_chain_hardening.sql','031b_sessions_organization_id.sql','032_identity_plane_rls.sql']);});
test('090/091 source bytes remain identical to the immutable Production/Preview ledger',()=>{
 const dir=path.join(__dirname,'..','sql','postgres');
 const expected=[
  ['090_supply_chain_customer_marketplace.sql','e5f302abf51f36c982dfe3c9dcd58c8ddc32d47a7957fbb14d10fdfd2db31130'],
  ['091_supply_chain_ledger_reservations_serials.sql','c7b67eb42a645ca41357450982fa1c2a4847d8ee129fe66c4ad1100977eead9c']
 ];
 for(const [filename,sha] of expected){
  const actual=crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,filename))).digest('hex');
  assert.equal(actual,sha,filename+' must remain byte-identical to the applied migration');
 }
});

test('044 rename is skipped only when 040 ledger checksum matches',()=>{const p=buildMigrationPlan([{filename:'044_system_tables_rls.sql',sha256:H44}],[{filename:'040_system_tables_rls.sql',sha256:H44}]);assert.equal(p.blockers.length,0);assert.equal(p.pending.length,0);assert.equal(p.skipped[0].reason,'legacy-rename-same-checksum');});
test('owner approval migrations 123/124 accept only exact historical 117/118 ledger aliases',()=>{const files=[{filename:'123_owner_approval_login_gate.sql',sha256:'f06898975ca7c0553b66774b0517b45506bf8f9d3bf5d380f38475e9db37d5b2'},{filename:'124_owner_approval_definer_boundary.sql',sha256:'0308b4b956f777bc4c8c8e56c7eb4a5bbfe68f06fb776d5f321f251b1473a804'}];const ledger=[{filename:'117_owner_approval_login_gate.sql',sha256:files[0].sha256},{filename:'118_owner_approval_definer_boundary.sql',sha256:files[1].sha256}];const p=buildMigrationPlan(files,ledger);assert.equal(p.blockers.length,0);assert.equal(p.pending.length,0);assert.deepEqual(p.skipped.map(x=>x.ledgerFilename),['117_owner_approval_login_gate.sql','118_owner_approval_definer_boundary.sql']);assert.ok(p.skipped.every(x=>x.reason==='legacy-rename-same-checksum'));const mismatch=buildMigrationPlan([{...files[0],sha256:'a'.repeat(64)}],ledger.slice(0,1));assert.equal(mismatch.blockers[0].code,'MIGRATION_RENAME_CHECKSUM_MISMATCH');});
test('042 checksum drift remains blocked until catalog-equivalence verification',()=>{const m={filename:'042_control_plane_tables.sql',sha256:H42},l=[{filename:'042_control_plane_tables.sql',sha256:OLD42}];assert.equal(buildMigrationPlan([m],l).blockers[0].code,'MIGRATION_CHECKSUM_MISMATCH');const p=buildMigrationPlan([m],l,['042_control_plane_tables.sql']);assert.equal(p.blockers.length,0);assert.equal(p.pending.length,0);assert.equal(p.skipped[0].reason,'legacy-checksum-drift-catalog-equivalence-verified');});
test('053 Preview checksum drift is skipped only after exact catalog-equivalence verification',()=>{const m={filename:'053_control_plane_restrictive_tenant_guards.sql',sha256:H53},l=[{filename:'053_control_plane_restrictive_tenant_guards.sql',sha256:OLD53}];assert.equal(buildMigrationPlan([m],l).blockers[0].code,'MIGRATION_CHECKSUM_MISMATCH');const p=buildMigrationPlan([m],l,['053_control_plane_restrictive_tenant_guards.sql']);assert.equal(p.blockers.length,0);assert.equal(p.pending.length,0);assert.equal(p.skipped[0].reason,'legacy-checksum-drift-catalog-equivalence-verified');assert.equal(p.skipped[0].verifier,'control_plane_053_catalog_equivalence_v1');});
test('053 reconciliation rejects any unrecognized ledger checksum',()=>{const m={filename:'053_control_plane_restrictive_tenant_guards.sql',sha256:H53},l=[{filename:'053_control_plane_restrictive_tenant_guards.sql',sha256:'f'.repeat(64)}];const p=buildMigrationPlan([m],l,['053_control_plane_restrictive_tenant_guards.sql']);assert.equal(p.blockers[0].code,'MIGRATION_CHECKSUM_MISMATCH');});
test('unrecognized checksum mismatch is never waived',()=>{const p=buildMigrationPlan([{filename:'042_control_plane_tables.sql',sha256:'a'.repeat(64)}],[{filename:'042_control_plane_tables.sql',sha256:OLD42}],['042_control_plane_tables.sql']);assert.equal(p.blockers[0].code,'MIGRATION_CHECKSUM_MISMATCH');});
test('verified baseline leaves only migrations 043,045,046 pending',()=>{const files=[{filename:'046_migration_ledger_access_lockdown.sql',sha256:'6'.repeat(64)},{filename:'045_password_reset_token_definer_hardening.sql',sha256:'5'.repeat(64)},{filename:'043_work_order_context_privileged_definer.sql',sha256:'3'.repeat(64)},{filename:'044_system_tables_rls.sql',sha256:H44},{filename:'042_control_plane_tables.sql',sha256:H42}],ledger=[{filename:'042_control_plane_tables.sql',sha256:OLD42},{filename:'040_system_tables_rls.sql',sha256:H44}],p=buildMigrationPlan(files,ledger,['042_control_plane_tables.sql']);assert.equal(p.blockers.length,0);assert.deepEqual(p.pending.map(x=>x.filename),['043_work_order_context_privileged_definer.sql','045_password_reset_token_definer_hardening.sql','046_migration_ledger_access_lockdown.sql']);});
test('unknown ledger records block the plan',()=>{const p=buildMigrationPlan([{filename:'046_migration_ledger_access_lockdown.sql',sha256:'6'.repeat(64)}],[{filename:'099_unknown_old.sql',sha256:'9'.repeat(64)}]);assert.equal(p.blockers[0].code,'MIGRATION_LEDGER_ORPHANED_ROW');});

const OPTIONAL_APP_MIGRATIONS=[
 ['023_contextual_sync_and_rls.sql','56377ea333a5b85035385b4bcd85a12a01657cde28e50004f236f46151f3f113'],
 ['043_work_order_context_privileged_definer.sql','89aaccd220355d8af6e8693aac13edcfd1a8ca3f61236af1c0ee6e6554c94dc5'],
 ['044_system_tables_rls.sql','01e18ca761e6ca97c3ac259f1a67df95a7523ba5ca57b090d0d25ffa836ef338'],
 ['046_migration_ledger_access_lockdown.sql','e33072aafa38af8fabbc2ed98a8de6caf8aa5e35c2b0eb58aa4e7376f3311487'],
 ['047_control_plane_runtime_privileges.sql','d86b5290d243aae02163e49ccb9cc8a3da0e4adc5d416ea80e18dc6ffd22ec37'],
 ['048_system_table_app_grants.sql','093534137ed72ef5972f2fd203abc369aa89933c48bdc373620c25c23f6baea1'],
 ['049_app_role_table_privileges.sql','d2225d45849b029cb611d918fbf09eacd88c7df29b17f1f14029c0cb95ed8e7b'],
 ['050_app_role_schema_create.sql','417e6ac6d00e8b393d71f2ba833df15fce91947633a6bb3043991ca7b939a900'],
 ['051_revoke_runtime_role_ddl_privileges.sql','b1057ee7c46e81322cf9e3e5a4feae72322bed5f56f9501d08d164b134ddc2b5'],
 ['061_operational_autopilot_tenant_persistence.sql','c44f383e0095ac3815743b754876f7403cc8eb69e33b3faddbf1bbef5bd286dd']
];
test('optional legacy app-role migration checksum reconciliations are exact and catalog-gated',()=>{
 const dir=path.join(__dirname,'..','sql','postgres');
 for(const [filename,ledgerSha] of OPTIONAL_APP_MIGRATIONS){
  const record=LEGACY_CHECKSUM_RECONCILIATIONS[filename];
  assert.ok(record,filename+' reconciliation missing');
  assert.equal(record.ledgerFilename,filename);
  assert.equal(record.ledgerSha256,ledgerSha);
  assert.equal(record.verifier,'legacy_app_role_optional_catalog_equivalence_v1');
  const source=fs.readFileSync(path.join(dir,filename));
  const actual=crypto.createHash('sha256').update(source).digest('hex');
  assert.equal(record.sourceSha256,actual,filename+' source digest mismatch');
  const migration={filename,sha256:actual};
  const ledger=[{filename,sha256:ledgerSha}];
  assert.equal(buildMigrationPlan([migration],ledger).blockers[0].code,'MIGRATION_CHECKSUM_MISMATCH');
  const verified=buildMigrationPlan([migration],ledger,[filename]);
  assert.equal(verified.blockers.length,0,filename+' should reconcile only after catalog proof');
  assert.equal(verified.pending.length,0);
  assert.equal(verified.skipped[0].verifier,'legacy_app_role_optional_catalog_equivalence_v1');
 }
});

const FORWARD_REPAIR_LEGACY=[
 ['071_signed_rls_context_all_access_modes.sql','46645f6b199e17f55ac46f63518b611c77171980ece6efed8b3ef9be7d4886f6','7bca595ec6df163425a09d79f0d29ff755235e9c99c8483c54af9f58937b476f'],
 ['075_signed_rls_spatial_viewport_query.sql','22d8290b3d028018b3ccccb7a8be2ea082ad01266c272eddfbf31871cde7e549','072050e50d9357f5626cf193aebad7468479098a2590f514cce9a58be80afe44'],
 ['078_security_definer_execute_and_search_path_closure.sql','a04e57b884d00a6814c9f472d2f3691b7c08644bfd18ab21421aaf9a3cd95b9b','3a6759b8ae06b178627e2a205a5e98fac03cd262fc113c772896b2c7627b7506']
];
test('079 forward repair is pinned and must be pending or exactly recorded before legacy 071/075/078 drift can reconcile',()=>{
 const dir=path.join(__dirname,'..','sql','postgres');
 const bytes=fs.readFileSync(path.join(dir,'079_forward_repair_security_definer_closure.sql'));
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),FORWARD_REPAIR_079_SHA256);
 const file={filename:'079_forward_repair_security_definer_closure.sql',sha256:FORWARD_REPAIR_079_SHA256};
 assert.equal(isForwardRepair079Available([file],[]),true);
 assert.equal(isForwardRepair079Available([file],[{filename:file.filename,sha256:FORWARD_REPAIR_079_SHA256}]),true);
 assert.equal(isForwardRepair079Available([file],[{filename:file.filename,sha256:'f'.repeat(64)}]),false);
 assert.equal(isForwardRepair079Available([{...file,sha256:'e'.repeat(64)}],[]),false);
 assert.equal(isForwardRepair079Available([],[]),false);
});
test('known 071/075/078 checksum drift is accepted only through the pinned forward repair contract',()=>{
 const dir=path.join(__dirname,'..','sql','postgres');
 for(const [filename,ledgerSha,sourceSha] of FORWARD_REPAIR_LEGACY){
  const record=LEGACY_CHECKSUM_RECONCILIATIONS[filename];
  assert.ok(record,filename+' reconciliation missing');
  assert.equal(record.ledgerSha256,ledgerSha);
  assert.equal(record.sourceSha256,sourceSha);
  assert.equal(record.verifier,'forward_repair_079_v1');
  const actual=crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,filename))).digest('hex');
  assert.equal(actual,sourceSha,filename+' source digest changed');
  const migration={filename,sha256:actual};
  const ledger=[{filename,sha256:ledgerSha}];
  assert.equal(buildMigrationPlan([migration],ledger).blockers[0].code,'MIGRATION_CHECKSUM_MISMATCH');
  const verified=buildMigrationPlan([migration],ledger,[filename]);
  assert.equal(verified.blockers.length,0);
  assert.equal(verified.pending.length,0);
  assert.equal(verified.skipped[0].reason,'legacy-checksum-drift-forward-repair-verified');
  assert.equal(verified.skipped[0].verifier,'forward_repair_079_v1');
  const unknown=buildMigrationPlan([migration],[{filename,sha256:'f'.repeat(64)}],[filename]);
  assert.equal(unknown.blockers[0].code,'MIGRATION_CHECKSUM_MISMATCH');
 }
});


test('canonical 000 reconciliation pins current bootstrap and forward 080 SQL bytes',()=>{
 const dir=path.join(__dirname,'..','sql','postgres');
 const record=LEGACY_CHECKSUM_RECONCILIATIONS['000_canonical_schema.sql'];
 assert.ok(record);
 assert.equal(record.ledgerSha256,'be710b3fefe78005a6fb613ed9cf236cf0b777f2e601ca968a99947bcc15cc6c');
 assert.equal(record.sourceSha256,'3dc66567c7749affd0746fd52f55571736329fba0e485c2ea76b1d1608a1701f');
 assert.equal(record.verifier,'canonical_000_technician_trail_forward_080_v1');
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,'000_canonical_schema.sql'))).digest('hex'),record.sourceSha256);
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,'080_sync_events_technician_trail.sql'))).digest('hex'),FORWARD_REPAIR_080_SHA256);
});

test('canonical 000 checksum drift remains blocked without the explicit verifier signal',()=>{
 const record=LEGACY_CHECKSUM_RECONCILIATIONS['000_canonical_schema.sql'];
 const file={filename:'000_canonical_schema.sql',sha256:record.sourceSha256};
 const ledger=[{filename:file.filename,sha256:record.ledgerSha256}];
 assert.equal(buildMigrationPlan([file],ledger).blockers[0].code,'MIGRATION_CHECKSUM_MISMATCH');
 const verified=buildMigrationPlan([file],ledger,['000_canonical_schema.sql']);
 assert.equal(verified.blockers.length,0);
 assert.equal(verified.pending.length,0);
 assert.equal(verified.skipped[0].verifier,record.verifier);
 const unknown=buildMigrationPlan([file],[{filename:file.filename,sha256:'f'.repeat(64)}],['000_canonical_schema.sql']);
 assert.equal(unknown.blockers[0].code,'MIGRATION_CHECKSUM_MISMATCH');
});


test('numeric prefix collisions are reported as suffix-distinguished migrations', () => {
  assert.deepEqual(findNumericPrefixCollisions([
    '031_digital_twin_chain_hardening.sql',
    '031b_sessions_organization_id.sql',
    '081_attachment_legal_holds.sql',
    '081a_attachment_legal_holds_signed_rls.sql',
    '082_revoke_public_execute_on_app_functions.sql'
  ]), [
    {
      prefix: '031',
      filenames: ['031_digital_twin_chain_hardening.sql', '031b_sessions_organization_id.sql'],
      classification: 'suffix-distinguished-migrations',
      note: 'Distinct suffixes are separate migration IDs; do not rename historical files without ledger reconciliation.'
    },
    {
      prefix: '081',
      filenames: ['081_attachment_legal_holds.sql', '081a_attachment_legal_holds_signed_rls.sql'],
      classification: 'suffix-distinguished-migrations',
      note: 'Distinct suffixes are separate migration IDs; do not rename historical files without ledger reconciliation.'
    }
  ]);
});
