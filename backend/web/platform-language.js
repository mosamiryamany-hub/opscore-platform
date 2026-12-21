/* OpsCore platform-wide language and account controls. */
'use strict';
(() => {
  const doc=document, header=doc.querySelector('header'), main=doc.querySelector('main');
  const mount=header || main || doc.body;
  if(!mount || mount.dataset.opscoreGlobalTools==='ready') return;
  mount.dataset.opscoreGlobalTools='ready';
  const tools=doc.createElement('div'); tools.className='platform-language-tools';
  tools.setAttribute('aria-label','Platform language and account actions');
  const signIn=doc.createElement('a'); signIn.className='btn btn--sm btn--ghost'; signIn.href='/login'; signIn.textContent='Sign in'; signIn.setAttribute('data-i18n','surfaces.secureSignIn');
  const create=doc.createElement('a'); create.className='btn btn--sm btn--ghost'; create.href='/control-plane.html?intent=create-account'; create.textContent='Create account';
  const select=doc.createElement('select'); select.className='platform-language-select'; select.id='opscorePlatformLanguage'; select.setAttribute('aria-label','Interface language');
  const notice=doc.createElement('span'); notice.className='platform-machine-translation'; notice.textContent='Machine Translation';
  tools.append(signIn,create,select,notice);
  if(header) header.appendChild(tools);
  else if(mount===doc.body){
    const skip=doc.querySelector('a.skip');
    if(skip && skip.parentElement===doc.body) skip.insertAdjacentElement('afterend',tools);
    else doc.body.insertBefore(tools,doc.body.firstChild);
  } else mount.insertBefore(tools,mount.firstChild);
  function loadLoader(){if(window.OpsCoreI18n)return Promise.resolve(window.OpsCoreI18n);return new Promise((resolve,reject)=>{const s=doc.createElement('script');s.src='/i18n/i18n-loader.js';s.onload=()=>window.OpsCoreI18n?resolve(window.OpsCoreI18n):reject(new Error('I18N_LOADER_UNAVAILABLE'));s.onerror=()=>reject(new Error('I18N_LOADER_UNAVAILABLE'));doc.head.appendChild(s);});}
  loadLoader().then(async i18n=>{
    await i18n.ready;let entries=[];
    try{const r=await fetch('/i18n/locales/manifest.json',{headers:{Accept:'application/json'}});if(!r.ok)throw Error();const m=await r.json();entries=Array.isArray(m.locales)?m.locales:[];}catch(_){}
    const names=new Map(entries.map(x=>[x.code,x.nativeName]));const frag=doc.createDocumentFragment();
    for(const code of i18n.supported){const o=doc.createElement('option');o.value=code;o.textContent=(names.get(code)||code)+' ('+code+')';frag.appendChild(o);}
    select.replaceChildren(frag);select.value=i18n.locale||'en';
    select.addEventListener('change',()=>i18n.setLocale(select.value).then(()=>{select.value=i18n.locale;notice.textContent='Machine Translation';}).catch(()=>{select.value=i18n.locale;}));
    window.addEventListener('opscore:localechange',()=>{select.value=i18n.locale;notice.textContent='Machine Translation';});
    notice.textContent='Machine Translation';
  }).catch(()=>{select.disabled=true;notice.textContent='Machine Translation';});
})();