import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const api=fs.readFileSync(path.join(root,'src/api.js'),'utf8');
const workspace=fs.readFileSync(path.join(root,'src/components/EnterpriseWorkspace.js'),'utf8');

test('native customer chat uses the existing server-owned Contact Center contract',()=>{
  for(const route of ['/api/v1/contact-center/status','/api/v1/contact-center/languages','/api/v1/contact-center/conversations'])
    assert.ok(api.includes(route),`missing API route ${route}`);
  assert.match(api,/contactCenterCreateConversation[\s\S]*consentAccepted: consentAccepted === true/);
  assert.match(api,/contactCenterSendMessage[\s\S]*clientMessageId/);
  assert.match(api,/contactCenterRequestHuman[\s\S]*priority: 'high'/);
});

test('native customer chat requires consent and confirmed service configuration',()=>{
  assert.match(workspace,/function CustomerChatWorkspace\(\)/);
  assert.match(workspace,/if\(!consent\)return Alert\.alert\('Consent required'/);
  assert.match(workspace,/status\?\.enabled===true&&status\?\.encryptionConfigured===true&&status\?\.textAssistantConfigured===true/);
  assert.match(workspace,/I consent to processing this conversation/);
  assert.match(workspace,/Start secure chat/);
});

test('native customer chat distinguishes queued handoff from a connected human',()=>{
  assert.match(workspace,/Human handoff request accepted by the service/);
  assert.match(workspace,/A live agent connection is not implied/);
  assert.match(workspace,/This is a queue request, not proof that an agent is connected/);
});

test('customer chat is a distinct employee workspace, not merged into portal/store',()=>{
  assert.match(workspace,/\['customerChat','Customer Chat'\]/);
  assert.match(workspace,/tab==='customerChat'\?<CustomerChatWorkspace\/>/);
  assert.match(workspace,/standalone\?tabs\.filter\(\(\[v\]\)=>v==='customer'\|\|v==='store'\):tabs/);
});
