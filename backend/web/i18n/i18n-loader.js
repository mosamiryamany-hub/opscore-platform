/*! OpsCore FIELD contact-center localization loader.
 * Loads only supported, package-owned locale codes; updates text through textContent.
 * Browser/provider language quality remains unqualified until native-speaker acceptance.
 */
'use strict';
(() => {
  const SUPPORTED = ['ar','fa','tr','ku','am','om','so','ti','ha','yo','ig','zu','xh','af','ff','wo','bm','mg','rw','rn','st','tn','ss','ts','ve','nr','sn','ny','ln','ktu','sg','tig','ber','zh','yue','ja','ko','hi','ur','bn','pa','ta','mr','gu','kn','as','or','sat','ks','ne','si','dv','ps','id','th','vi','km','lo','tl','az','ka','mn','en','fr','ru','de','it','pt','nl','el','sq','hr','bs','mk','bg','ro','hu','cs','sk','pl','uk','be','lt','lv','et','fi','sv','no','da','is','kk','tk','tg','qu','ay','gn','mi','fj','sm','to'];
  const SITE_SUPPORTED = ['en','ar','pt','yue','zh','zu','fr','de','it','hi','ru','ja','tr','ko','id','nl','pl','bn','ur','vi','th','uk','el'];
  const isContactCenterPage = (() => {
    try {
      const pathname = typeof location.pathname === 'string' ? location.pathname : new URL(location.href).pathname;
      let base = pathname;
      while (base.length > 1 && base.endsWith('/')) base = base.slice(0, -1);
      if (!base) base = '/';
      return (
        base.endsWith('/contact-center.html')
        || base.endsWith('/contact-center')
        || base.endsWith('/contact-center-room.html')
        || base.endsWith('/contact-center-room')
        || /\/contact-center(?:-room)?(?:\.html)?$/i.test(base)
      );
    } catch {
      return false;
    }
  })();
  const ACTIVE_SUPPORTED = isContactCenterPage ? SUPPORTED : SITE_SUPPORTED;
  const RTL = new Set(['ar','fa','ur','ks','dv','ps']);
  const scriptUrl = document.currentScript && document.currentScript.src;
  const LOADER_BASE = new URL('.', scriptUrl || location.href);
  let dict = {};
  let locale = 'en';
  let requestGeneration = 0;
  let manifestPromise;
  let visibleMapPromise;
  let visibleTextMap = {};
  const visibleSourceById = new Map();
  const visibleTextReverse = new Map();
  const ambiguousVisibleText = new Set();
  const visibleTextOriginals = new WeakMap();
  let changeListenerAttached = false;

  // Dynamic application code can replace a translated text node. Keep a reverse
  // index of translations already loaded in this session so a later locale switch
  // can recover the canonical source even when the original node was recreated.
  function rememberVisibleTextTranslations(bundle) {
    if (!bundle || !bundle.visible || typeof bundle.visible !== 'object') return;
    for (const [id, translated] of Object.entries(bundle.visible)) {
      const source = visibleSourceById.get(id);
      if (typeof source !== 'string' || typeof translated !== 'string') continue;
      const normalized = translated.replace(/\s+/g, ' ').trim();
      if (!normalized || ambiguousVisibleText.has(normalized)) continue;
      const previous = visibleTextReverse.get(normalized);
      if (previous && previous !== source) {
        visibleTextReverse.delete(normalized);
        ambiguousVisibleText.add(normalized);
      } else {
        visibleTextReverse.set(normalized, source);
      }
    }
  }

  function lookup(key) {
    if (typeof key !== 'string' || !key || key.length > 180) return undefined;
    return key.split('.').reduce((value, part) => {
      if (!value || typeof value !== 'object' || !Object.prototype.hasOwnProperty.call(value, part)) return undefined;
      return value[part];
    }, dict);
  }
  function t(key, params, fallback) {
    let value = lookup(key);
    if (typeof value !== 'string') value = typeof fallback === 'string' ? fallback : key;
    if (params && typeof params === 'object') {
      for (const [name, replacement] of Object.entries(params)) {
        if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(name)) continue;
        value = value.split('{' + name + '}').join(String(replacement ?? ''));
      }
    }
    return value;
  }
  function setText(element, key, params, fallback) {
    element.textContent = t(key, params, fallback);
  }
  function apply(root = document) {
    const collect = selector => {
      const nodes = [];
      if (root && root.nodeType === 1 && root.matches(selector)) nodes.push(root);
      if (root && typeof root.querySelectorAll === 'function') nodes.push(...root.querySelectorAll(selector));
      return nodes;
    };
    collect('[data-i18n]').forEach(element => {
      setText(element, element.getAttribute('data-i18n'), null, element.getAttribute('data-i18n-fallback'));
    });
    collect('[data-i18n-dynamic-key]').forEach(element => {
      let params = {};
      try { params = JSON.parse(element.getAttribute('data-i18n-params') || '{}'); } catch { params = {}; }
      setText(element, element.getAttribute('data-i18n-dynamic-key'), params, element.getAttribute('data-i18n-fallback'));
    });
    for (const [selector, attribute] of [['[data-i18n-placeholder]','placeholder'],['[data-i18n-aria-label]','aria-label'],['[data-i18n-title]','title']]) {
      collect(selector).forEach(element => {
        const attr = attribute === 'placeholder' ? 'data-i18n-placeholder' : attribute === 'aria-label' ? 'data-i18n-aria-label' : 'data-i18n-title';
        const translated = t(element.getAttribute(attr));
        if (translated && translated !== element.getAttribute(attr)) element.setAttribute(attribute, translated);
      });
    }
    if (root === document) {
      document.documentElement.lang = locale;
      document.documentElement.dir = RTL.has(locale) ? 'rtl' : 'ltr';
      clearLegacyProvenance();
    }
  }
  // Re-translate explicitly marked controls created after initial page load.
  // Text nodes are ignored, so applying textContent does not create an observer loop.
  if (typeof MutationObserver === 'function' && document.documentElement) {
    const dynamicObserver = new MutationObserver(records => {
      for (const record of records) {
        for (const added of record.addedNodes) {
          if (added.nodeType === 1) { apply(added); applyVisibleText(added); }
          else if (added.nodeType === 3) applyVisibleText(added);
        }
      }
    });
    dynamicObserver.observe(document.documentElement, { childList: true, subtree: true });
  }
  function detect() {
    let forced = null;
    try { forced = localStorage.getItem('opscore.locale'); } catch { /* storage can be blocked */ }
    // English is the predictable default; a user's explicit saved choice always wins.
    const rawCandidates = forced ? [forced] : ['en'];
    for (const candidate of rawCandidates) {
      if (typeof candidate !== 'string') continue;
      const normalized = candidate.trim().toLowerCase();
      let code = null;
      // Map BCP-47 browser tags onto the supported package-owned codes (zh-CN/zh-TW -> zh, yue/zh-HK -> yue, fil -> tl, nb/nn -> no).
      if (normalized.startsWith('yue') || normalized.startsWith('zh-hk')) code = 'yue';
      else if (normalized.startsWith('zh')) code = 'zh';
      else if (normalized.startsWith('fil') || normalized === 'tl' || normalized.startsWith('tl-')) code = 'tl';
      else if (normalized.startsWith('nn') || normalized === 'no' || normalized.startsWith('no-') || normalized.startsWith('nb')) code = 'no';
      else code = SUPPORTED.find(item => item.toLowerCase() === normalized.split('-')[0]) || null;
      if (code && ACTIVE_SUPPORTED.includes(code)) return code;
    }
    return 'en';
  }
  async function fetchJson(relativePath) {
    const response = await fetch(new URL(relativePath, LOADER_BASE), { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('I18N_RESOURCE_UNAVAILABLE');
    return response.json();
  }
  function loadVisibleTextMap() {
    if (!visibleMapPromise) {
      visibleMapPromise = fetchJson('visible-string-map.json').then(data => {
        if (!data || data.schemaVersion !== 'opscore.visible-string-map.v1' || !data.strings || typeof data.strings !== 'object') throw new Error('I18N_VISIBLE_MAP_INVALID');
        visibleSourceById.clear();
        for (const [source, key] of Object.entries(data.strings)) {
          if (typeof source === 'string' && typeof key === 'string' && key.startsWith('visible.')) {
            const id = key.slice('visible.'.length);
            if (!visibleSourceById.has(id)) visibleSourceById.set(id, source);
            else if (visibleSourceById.get(id) !== source) visibleSourceById.delete(id);
          }
        }
        return data;
      }).catch(() => null);
    }
    return visibleMapPromise;
  }
  function applyVisibleText(root = document) {
    if (!visibleTextMap || !Object.keys(visibleTextMap).length) return;
    const base = root === document ? document.body : root;
    if (!base) return;
    const visit = (node) => {
      if (!node || node.nodeType !== 3) return;
      const parent = node.parentElement;
      if (!parent || parent.closest('script,style,noscript,textarea,input,select,option,pre,code,[contenteditable="true"],[data-branding-platform]')) return;
      const current = node.nodeValue || '';
      const record = visibleTextOriginals.get(node);
      let source = record && current === record.rendered ? record.source : current;
      if (!record || current !== record.rendered) {
        const recovered = visibleTextReverse.get(current.replace(/\s+/g, ' ').trim());
        if (recovered) {
          const leading = (current.match(/^\s*/) || [''])[0];
          const trailing = (current.match(/\s*$/) || [''])[0];
          source = leading + recovered + trailing;
        }
      }
      const normalized = source.replace(/\s+/g, ' ').trim();
      const key = visibleTextMap[normalized];
      const translated = key ? lookup(key) : undefined;
      const leading = (source.match(/^\s*/) || [''])[0];
      const trailing = (source.match(/\s*$/) || [''])[0];
      const rendered = typeof translated === 'string' && translated.trim() ? leading + translated + trailing : source;
      if (rendered !== current) node.nodeValue = rendered;
      visibleTextOriginals.set(node, { source, rendered });
    };
    if (base.nodeType === 3) { visit(base); return; }
    if (typeof document.createTreeWalker !== 'function') return;
    const walker = document.createTreeWalker(base, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) visit(node);
  }
  function loadManifest() {
    if (!manifestPromise) {
      manifestPromise = fetchJson('locales/manifest.json').then(data => {
        if (!data || !Array.isArray(data.locales)) throw new Error('I18N_MANIFEST_INVALID');
        const allow = isContactCenterPage ? SUPPORTED : SITE_SUPPORTED;
        const entries = data.locales.filter(item => item && typeof item.code === 'string' && allow.includes(item.code) && typeof item.nativeName === 'string' && item.nativeName.trim());
        const unique = new Map(entries.map(item => [item.code, item.nativeName.trim()]));
        const expected = isContactCenterPage ? SUPPORTED.length : SITE_SUPPORTED.length;
        if (entries.length !== expected || unique.size !== expected) throw new Error('I18N_MANIFEST_INCOMPLETE');
        return unique;
      }).catch(() => null);
    }
    return manifestPromise;
  }
  function populatePicker(nativeNames) {
    const picker = document.getElementById('interfaceLanguageSelect');
    if (!picker) return;
    const fragment = document.createDocumentFragment();
    for (const code of ACTIVE_SUPPORTED) {
      const option = document.createElement('option');
      option.value = code;
      const name = nativeNames && nativeNames.get(code);
      option.textContent = `${name || code} (${code})`;
      fragment.appendChild(option);
    }
    picker.replaceChildren(fragment);
    picker.value = locale;
    if (!changeListenerAttached) {
      picker.addEventListener('change', () => { setLocale(picker.value).catch(() => {}); });
      changeListenerAttached = true;
    }
  }
  async function init(requested, options = {}) {
    const generation = ++requestGeneration;
    const candidate = typeof requested === 'string' && ACTIVE_SUPPORTED.includes(requested) ? requested : detect();
    const [nativeNames, visibleMap] = await Promise.all([loadManifest(), loadVisibleTextMap()]);
    visibleTextMap = visibleMap?.strings || {};
    let selectedLocale = candidate;
    let selectedDict;
    try {
      selectedDict = await fetchJson('locales/' + candidate + '.json');
      if (!selectedDict || typeof selectedDict !== 'object' || Array.isArray(selectedDict) || typeof selectedDict.nativeName !== 'string') throw new Error('I18N_LOCALE_INVALID');
    } catch {
      selectedLocale = 'en';
      try {
        selectedDict = await fetchJson('locales/en.json');
      } catch {
        selectedDict = {};
      }
    }
    if (generation !== requestGeneration) return locale;
    try {
      const visibleBundle = await fetchJson('visible-translations/' + selectedLocale + '.json');
      if (visibleBundle?.locale === selectedLocale && visibleBundle?.sourceCommit === visibleMap?.sourceCommit && visibleBundle?.visible && typeof visibleBundle.visible === 'object') {
        selectedDict.visible = visibleBundle.visible;
        rememberVisibleTextTranslations(visibleBundle);
      }
    } catch { /* locales without a completed visible-text bundle remain visibly untranslated */ }
    if (generation !== requestGeneration) return locale;
    locale = selectedLocale;
    dict = selectedDict;
    if (options.emit && selectedLocale !== candidate) {
      try { localStorage.setItem('opscore.locale', selectedLocale); } catch { /* storage can be blocked */ }
    }
    apply();
    applyVisibleText();
    populatePicker(nativeNames);
    if (options.emit && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('opscore:localechange', { detail: { locale } }));
    }
    return locale;
  }
  async function setLocale(requested) {
    const canonical = typeof requested === 'string' ? ACTIVE_SUPPORTED.find(item => item.toLowerCase() === requested.trim().toLowerCase()) : undefined;
    if (!canonical) return locale;
    try { localStorage.setItem('opscore.locale', canonical); } catch { /* selection still applies for this page */ }
    return init(canonical, { emit: true });
  }

  function clearLegacyProvenance() {
    // Remove legacy customer-facing provenance notices. Translation provenance is
    // retained only in release evidence and bundle metadata, never in the DOM.
    document.querySelectorAll('[data-i18n-legacy-provenance]').forEach(element => {
      element.textContent = '';
      element.removeAttribute('data-i18n-provenance');
      element.hidden = true;
    });
  }
  const api = { get locale() { return locale; }, clearLegacyProvenance, t, apply, reapply: apply, init, setLocale, supported: ACTIVE_SUPPORTED.slice(), get ready() { return initialReady; }, get currentLocale() { return locale; } };
  window.OpsCoreI18n = api;
  const initialReady = init();
})();
