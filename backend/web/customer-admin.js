'use strict';
(() => {
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const formData=form=>Object.fromEntries(new FormData(form).entries());
 async function api(path,options={}) {
  const headers={...(options.body?{'content-type':'application/json'}:{}),...(options.headers||{})};
  if(options.method&&options.method!=='GET'&&!headers['Idempotency-Key'])headers['Idempotency-Key']=crypto.randomUUID();
  const response=await fetch(path,{...options,headers,credentials:'same-origin',cache:'no-store'});
  const data=await response.json().catch(()=>null);
  if(!response.ok){const error=new Error(data?.error?.code||'REQUEST_FAILED');error.status=response.status;throw error;}
  return data;
 }
 function selectCustomers(customers) {
  $('customerSelect').innerHTML='<option value="">Choose customer</option>'+customers.map(customer=>'<option value="'+esc(customer.id)+'">'+esc(customer.name)+' · '+esc(customer.email||customer.id)+'</option>').join('');
  $('customerCards').innerHTML=customers.map(customer=>'<article class="sc-mini-card"><h3>'+esc(customer.name)+'</h3><p>'+esc(customer.email||'No email on file')+'</p><span>'+esc(customer.id)+'</span></article>').join('')||'<p class="muted">No customer accounts found.</p>';
 }
 async function load() {
  $('message').textContent='Loading customer accounts…';
  try { selectCustomers(await api('/api/v1/customers')); $('message').textContent='Customer access directory refreshed.'; }
  catch(error) { $('message').textContent=error.message; }
 }
 async function establish() {
  try {
   const identity=await api('/api/v1/me');
   if(!['owner','admin'].includes(String(identity.role||'').toLowerCase())) throw new Error('CUSTOMER_ACCESS_ADMIN_ROLE_REQUIRED');
   $('identity').textContent=(identity.organization?.name||'Organization')+' · '+identity.role;
   $('loginPanel').hidden=true;$('appPanel').hidden=false;await load();
  } catch(error) { $('loginPanel').hidden=false;$('appPanel').hidden=true;if(error.status!==401)$('loginMessage').textContent=error.message; }
 }
 $('loginForm').addEventListener('submit',async event=>{
  event.preventDefault();const button=event.target.querySelector('button');button.disabled=true;
  try { await api('/api/v1/auth/login',{method:'POST',body:JSON.stringify(formData(event.target))});await establish(); }
  catch(error) { $('loginMessage').textContent=error.message; }
  finally { button.disabled=false; }
 });
 $('inviteForm').addEventListener('submit',async event=>{
  event.preventDefault();const button=event.target.querySelector('button');button.disabled=true;$('inviteResult').textContent='Generating one-time invitation…';
  try {
   const values=formData(event.target);
   const invite=await api('/api/v1/portal/access',{method:'POST',body:JSON.stringify({customerId:values.customerId,ttlHours:Number(values.ttlHours)})});
   const href=location.origin+'/portal.html?token='+encodeURIComponent(invite.token);
   $('inviteResult').innerHTML='<strong>Invitation created · expires '+esc(new Date(invite.expiresAt).toLocaleString())+'</strong><p><a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">Open customer service portal invitation</a></p><button type="button" class="btn btn--sm" data-copy-invite="'+esc(href)+'">Copy invitation link</button><p class="sc-note">This single-use link is displayed once. Share it only with the selected customer through an approved channel.</p>';
  } catch(error) { $('inviteResult').textContent=error.message; }
  finally { button.disabled=false; }
 });
 document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-copy-invite]');if(!button)return;
  try { await navigator.clipboard.writeText(button.dataset.copyInvite);button.textContent='Copied'; }
  catch { button.textContent='Copy unavailable — select the link above'; }
 });
 $('refresh').addEventListener('click',load);
 $('logout').addEventListener('click',async()=>{try{await api('/api/v1/auth/logout',{method:'POST'});}finally{location.reload();}});
 establish();
})();
