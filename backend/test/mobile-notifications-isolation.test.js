'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {openDb}=require('../src/db');
const {Store}=require('../src/store');
function fixture(t){
 const db=openDb(':memory:');t.after(()=>db.close());
 const store=new Store(db,{sessionTtlHours:24});
 store.bootstrap({orgName:'Notification A',email:'inbox-a@example.test',password:'Acceptance-only-password-2026'});
 const a=store.login('inbox-a@example.test','Acceptance-only-password-2026');
 const at=new Date().toISOString();
 db.prepare('INSERT INTO organizations (id,name,created_at) VALUES (?,?,?)').run('notification-org-b','Notification B',at);
 db.prepare('INSERT INTO users (id,email,password_hash,created_at) VALUES (?,?,?,?)').run('notification-user-b','inbox-b@example.test','not-a-login-hash',at);
 const insert=(id,org,user,channel='in_app')=>db.prepare('INSERT INTO notifications (id,organization_id,user_id,channel,event_type,title,body,status,created_at,read_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(id,org,user,channel,'test','Title','Private body','delivered',at,null);
 insert('own',a.organizationId,a.userId);insert('other-user',a.organizationId,'notification-user-b');insert('other-org','notification-org-b',a.userId);insert('email',a.organizationId,a.userId,'email');
 return{db,store,a};
}
test('inbox returns only current user + current tenant + in_app; no external-channel content',t=>{
 const{store,a}=fixture(t);const rows=store.notifications(a);
 assert.deepEqual(rows.map(r=>r.id),['own']);assert.equal(rows[0].status,'delivered');
 assert.deepEqual(Object.keys(rows[0]).sort(),['id','channel','event_type','title','body','status','created_at','read_at'].sort());
});
test('foreign tenant, foreign user, email channel and guessed id cannot be marked read',t=>{
 const{store,a,db}=fixture(t);
 for(const id of ['other-user','other-org','email','missing'])assert.throws(()=>store.markNotificationRead(a,id),/NOT_FOUND/);
 assert.throws(()=>store.markNotificationRead({...a,organizationId:'notification-org-b'},'own'),/NOT_FOUND/);
 assert.throws(()=>store.markNotificationRead({...a,userId:'notification-user-b'},'own'),/NOT_FOUND/);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE status='read'").get().n,0);
});
test('mark-read updates only owned in_app row and unread count; replay cannot mutate another record',t=>{
 const{store,a,db}=fixture(t);
 assert.equal(store.notifications(a).filter(n=>n.status!=='read').length,1);
 assert.deepEqual(store.markNotificationRead(a,'own'),{ok:true});
 assert.equal(store.notifications(a).filter(n=>n.status!=='read').length,0);
 assert.ok(store.notifications(a)[0].read_at);
 assert.deepEqual(store.markNotificationRead(a,'own'),{ok:true});
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE status='read'").get().n,1);
});
