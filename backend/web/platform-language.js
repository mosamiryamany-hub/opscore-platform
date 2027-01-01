/* OpsCore platform-wide language and account controls. */
'use strict';
(() => {
  const doc=document, header=doc.querySelector('header'), main=doc.querySelector('main');
  const mount=header || main || doc.body;
  if(!mount || mount.dataset.opscoreGlobalTools==='ready') return;
  mount.dataset.opscoreGlobalTools='ready';
  const tools=doc.createElement('div'); tools.className='platform-language-tools';
  tools.setAttribute('aria-label','Platform language and account actions');
  const select=doc.createElement('select'); select.className='platform-language-select'; select.id='opscorePlatformLanguage'; select.setAttribute('aria-label','Interface language');
  const notice=doc.createElement('span'); notice.className='platform-provenance-placeholder'; notice.setAttribute('data-i18n-legacy-provenance','');
  tools.append(select,notice);
  if(header) header.appendChild(tools);
  else if(mount===doc.body){
    const skip=doc.querySelector('a.skip');
    if(skip && skip.parentElement===doc.body) skip.insertAdjacentElement('afterend',tools);
    else doc.body.insertBefore(tools,doc.body.firstChild);
  } else mount.insertBefore(tools,mount.firstChild);
  function loadLoader(){if(window.OpsCoreI18n)return Promise.resolve(window.OpsCoreI18n);return new Promise((resolve,reject)=>{const s=doc.createElement('script');s.src='/i18n/i18n-loader.js';s.onload=()=>window.OpsCoreI18n?resolve(window.OpsCoreI18n):reject(new Error('I18N_LOADER_UNAVAILABLE'));s.onerror=()=>reject(new Error('I18N_LOADER_UNAVAILABLE'));doc.head.appendChild(s);});}
  const isContactCenter = /(?:^|\/)contact-center(?:-room)?(?:\.html)?$/i.test(location.pathname);
  loadLoader().then(async i18n=>{
    await i18n.ready;let entries=[];
    try{const r=await fetch('/i18n/site-locales.json',{headers:{Accept:'application/json'}});if(!r.ok)throw Error();const m=await r.json();entries=(Array.isArray(m.locales)?m.locales:[]).filter(x=>x&&x.code);}catch(_){try{const r2=await fetch('/i18n/locales/manifest.json',{headers:{Accept:'application/json'}});if(!r2.ok)throw Error();const m2=await r2.json();entries=Array.isArray(m2.locales)?m2.locales:[];}catch(_2){}}
    const names=new Map(entries.map(x=>[x.code,x.nativeName]));
    const avail=i18n.supported;const single=entries.map(x=>x.code);const available=single.length?single.filter(c=>avail.includes(c)):avail;
    if(!isContactCenter&&!available.length)throw new Error('APPROVED_WEB_LOCALES_UNAVAILABLE');
    if(!isContactCenter&&!available.includes(i18n.locale))await i18n.setLocale('en');
    const frag=doc.createDocumentFragment();
    for(const code of available){const o=doc.createElement('option');o.value=code;o.textContent=(names.get(code)||code)+' ('+code+')';frag.appendChild(o);}
    select.replaceChildren(frag);select.value=available.includes(i18n.locale)?i18n.locale:'en';
    select.addEventListener('change',()=>i18n.setLocale(select.value).then(()=>{select.value=i18n.locale;i18n.applyNotice();}).catch(()=>{select.value=i18n.locale;i18n.applyNotice();}));
    window.addEventListener('opscore:localechange',()=>{select.value=i18n.locale;i18n.applyNotice();});
    i18n.applyNotice();
  })
})();