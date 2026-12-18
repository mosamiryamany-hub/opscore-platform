'use strict';
const fs=require('node:fs');
const path=require('node:path');
function migrate40(db,storedVersion){
 if(storedVersion>=40)return;
 db.exec(fs.readFileSync(path.resolve(__dirname,'../sql/sqlite/101_geofence_transition_persistence.sql'),'utf8'));
}
function migrate41(db,storedVersion){
 if(storedVersion>=41)return;
 db.exec(fs.readFileSync(path.resolve(__dirname,'../sql/sqlite/102_geofence_transition_tenant_guards.sql'),'utf8'));
}
function migrate42(db,storedVersion){
 if(storedVersion>=42)return;
 const columns=db.prepare('PRAGMA table_info(geofences)').all().map(row=>row.name);
 if(!columns.includes('transition_config_json'))db.exec("ALTER TABLE geofences ADD COLUMN transition_config_json TEXT NOT NULL DEFAULT '{\"debounceSamples\":2,\"debounceMs\":1000,\"dwellMs\":5000,\"replayWindow\":256,\"enterBufferM\":10,\"exitBufferM\":15}'");
}
module.exports={migrate40,migrate41,migrate42};
