'use strict';
const fs=require('node:fs');
const path=require('node:path');
function migrate40(db,storedVersion){
 if(storedVersion>=40)return;
 db.exec(fs.readFileSync(path.resolve(__dirname,'../sql/sqlite/101_geofence_transition_persistence.sql'),'utf8'));
}
module.exports={migrate40};
