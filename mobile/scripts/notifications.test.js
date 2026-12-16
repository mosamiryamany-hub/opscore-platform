'use strict';
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const backend=p=>fs.readFileSync(path.resolve(__dirname,'../../backend',p),'utf8');

test('mobile notifications use the authenticated user-scoped API and explicit read mutation',()=>{
 const api=read('src/api.js');
 const screen=read('src/components/NotificationsCenter.js');
 const app=read('App.js');
 const dashboard=read('src/components/CommandDashboard.js');
 const server=backend('src/server.js');
 assert.match(api,/notifications: \(\) => request\('\/api\/v1\/notifications'\)/);
 assert.match(api,/markNotificationRead: id => request\(.*\/read/);
 assert.ok(server.includes(String.raw`const nr = url.pathname.match(/^\/api\/v1\/notifications\/([^/]+)\/read$/);`));
 assert.match(screen,/api\.notifications\(\)/);
 assert.match(screen,/api\.markNotificationRead\(id\)/);
 assert.match(screen,/status:'read'/);
 assert.match(screen,/minHeight:48/);
 assert.match(app,/NotificationsCenter/);
 assert.match(app,/onOpenNotifications/);
 assert.match(dashboard,/OPEN INBOX/);
});

test('backend notification list and read mutation remain scoped to the signed-in user and organization',()=>{
 const server=backend('src/server.js');
 const store=backend('src/store.js');
 assert.match(server,/url\.pathname === '\/api\/v1\/notifications'[\s\S]{0,220}store\.notifications\(c\)/);
 assert.match(server,/const nr = url\.pathname\.match/);
 assert.ok(server.includes('store.markNotificationRead(c, nr[1])'));
 assert.match(server,/requireScope\(c, 'write'\)/);
 assert.match(server,/requireScope\(c, 'read'\)/);
 assert.match(server,/cache-control': 'no-store'/);
 assert.match(store,/SELECT id,channel,event_type,title,body,status,created_at,read_at FROM notifications WHERE organization_id=\? AND user_id=\? AND channel='in_app' ORDER BY created_at DESC LIMIT 100/);
 assert.match(store,/SELECT id FROM notifications WHERE id=\? AND organization_id=\? AND user_id=\? AND channel='in_app'/);
 assert.match(store,/WHERE id=\? AND organization_id=\? AND user_id=\?/);
 assert.match(store,/UPDATE notifications SET status='read',read_at=\? WHERE id=\? AND organization_id=\? AND user_id=\? AND channel='in_app'/);
});
