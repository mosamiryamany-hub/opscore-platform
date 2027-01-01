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
  // Localized provenance notice. Machine translation must never look hand-approved.
  const MACHINE_NOTICE = {
    "ar": "ترجمة آلية — لم تُراجع بعد من متحدث أصلي.",
    "fa": "ترجمه ماشینی — هنوز توسط گویشور بومی بازبینی نشده است.",
    "tr": "Makine çevirisi — henüz ana dili konuşuru tarafından incelenmedi.",
    "ku": "Wergera makînê — hêj ji aliyê axêverekî zikmakî ve nehatiye venihêrtin.",
    "am": "የማሽን ትርጉም — እስካሁን በአፍ መፍቻ ተናጋሪ አልተገመገመም።",
    "om": "Hiikkaa makinaa — hamma yeroo ammaa dubbataa dhalootaan hin ilaalamne.",
    "so": "Turjumaad mishiin — wali laguma hubin qof ku hadla afka hooyo.",
    "ti": "ትርጉም መሽን — ክሳብ ሕጂ ብተዛራቢ ወላዲ ኣይተረጋገጸን።",
    "ha": "Fassarar inji — ba a duba ta da mai magana na asali ba tukuna.",
    "yo": "Ìtumọ̀ ẹ̀rọ — a kò tí ì ṣàyẹ̀wò rẹ̀ pẹ̀lú olùsọ̀rọ̀ ìbílẹ̀.",
    "ig": "Nsụgharị igwe — onye na-asụ asụsụ ala ahụ enyochabeghị ya.",
    "zu": "Ukuhumusha komshini — akukahlolwanga ngumkhulumeli womdabu.",
    "xh": "Uguqulelo lomatshini — akukahlolwanga ngumthethi womthonyama.",
    "af": "Masjienvertaling — nog nie deur 'n moedertaalspreker nagegaan nie.",
    "ff": "Firooraandi masiŋ — haa teeŋtinaa e haalooɓe ɗemngal.",
    "wo": "Tekki ci machine — bañu ko seet na wax nit.",
    "bm": "Bayɛlɛmabɔ masin — ma lajɛ ni kumakanfɔla fɔlɔ fɛ.",
    "mg": "Dikantekantem-panjaitra — tsy mbola nohamarinin'ny teratany.",
    "rw": "Guhindura mu buryo bw'ikoranabuhanga — ntibirasuzumwa n'umuvuga kavukire.",
    "rn": "Guhindura ku buryo bw'ubwenge — ntibirasubirwamwo n'umuvuzi w'iryo zina.",
    "st": "Phetolelo ya motšhene — ha e so hlahlobisoe ke sebui sa tlhaho.",
    "tn": "Thanolo ya motšhini — ga e ise e tlhotlhomisiwe ke sebui sa tlholego.",
    "ss": "Kuhumusha kwematshini — akukahlolwanga ngumkhulumi womdabu.",
    "ts": "Muhundzuluxo wa muchini — a wu si kambisisiwa hi muvulavuri wa ndzalo.",
    "ve": "Tshandukiso ya mutshini — a yo senguluswa nga mutambi wa mveledziso.",
    "nr": "Ukuhumusha komtjhini — akukahlolwanga ngumkhulumi womdabu.",
    "sn": "Kushandura kwemuchina — hazvina kuongororwa nemutauri wechivanhu.",
    "ny": "Kumasulira kwa makina — sizinayang'anidwe ndi wolankhula wachibadwa.",
    "ln": "Bɔlɔ́kɔ ya masini — esɛngɛlɛmɛ na mwǎna ya monɔkɔ ya mbóka.",
    "ktu": "Kusoba ya masini — ke yo kufimpa na muntu ya ndinga ya bwala ve.",
    "sg": "Gbëgë ti masini — a bâa na zo ti ndîngo ti kodoro pëpe.",
    "tig": "ትርጉም መሽን — ክሳብ ሕጂ ብተዛራቢ ወላዲ ኣይተረጋገጸን።",
    "ber": "Tasuqilt n umecṭi — ur tettwasenqed ara s umeslay aneṣli.",
    "zh": "机器翻译 —— 尚未经过母语者审校。",
    "yue": "機器翻譯 —— 未經母語者審核。",
    "ja": "機械翻訳 — ネイティブスピーカーによる確認は未実施です。",
    "ko": "기계 번역 — 아직 원어민 검수를 받지 않았습니다.",
    "hi": "मशीन अनुवाद — अभी मूल वक्ता द्वारा समीक्षा नहीं की गई है।",
    "ur": "مشینی ترجمہ — ابھی تک مقامی بولنے والے نے جائزہ نہیں لیا۔",
    "bn": "মেশিন অনুবাদ — এখনও স্থানীয় ভাষাভাষীর দ্বারা পর্যালোচিত নয়।",
    "pa": "ਮਸ਼ੀਨ ਅਨੁਵਾਦ — ਹਾਲੇ ਮੂਲ ਬੋਲਣ ਵਾਲੇ ਵੱਲੋਂ ਸਮੀਖਿਆ ਨਹੀਂ ਹੋਈ।",
    "ta": "இயந்திர மொழிபெயர்ப்பு — சொந்த மொழி பேசுபவரால் இன்னும் சரிபார்க்கப்படவில்லை.",
    "mr": "मशीन भाषांतर — मूळ भाषिकांकडून अद्याप तपासले गेले नाही.",
    "gu": "મશીન અનુવાદ — હજી સ્થાનિક ભાષક દ્વારા સમીક્ષા થઈ નથી.",
    "kn": "ಯಂತ್ರ ಅನುವಾದ — ಸ್ಥಳೀಯ ಭಾಷಿಗರಿಂದ ಇನ್ನೂ ಪರಿಶೀಲಿಸಲಾಗಿಲ್ಲ.",
    "as": "মেচিন অনুবাদ — স্থানীয় ভাষীৰ দ্বাৰা এতিয়াও পৰ্যালোচনা হোৱা নাই।",
    "or": "ମେସିନ ଅନୁବାଦ — ସ୍ଥାନୀୟ ବକ୍ତାଙ୍କ ଦ୍ୱାରା ଏପର୍ଯ୍ୟନ୍ତ ସମୀକ୍ଷା ହୋଇନାହିଁ।",
    "sat": "ᱢᱮᱥᱤᱱ ᱛᱚᱨᱡᱚᱢᱟ — ᱛᱟᱞᱟ ᱛᱮ ᱟᱹᱫᱤᱵᱟᱹᱥᱤ ᱵᱟᱝ ᱧᱮᱞ ᱟᱠᱟᱱᱟ ᱾",
    "ks": "مشین ترجمہ — از تام مقامی بولن وال تصدیق نہ چھِ۔",
    "ne": "मेसिन अनुवाद — स्थानीय वक्ताद्वारा अझै समीक्षा गरिएको छैन।",
    "si": "යන්ත්‍ර පරිවර්තනය — මව් භාෂකයෙකු විසින් තවම සමාලෝචනය කර නැත.",
    "dv": "މެޝިން ތަރުޖަމާ — ދިވެހި ބަހުން ވާހަކަދައްކާ މީހަކު އަދި ބައެއް ނުލައެވެ.",
    "ps": "ماشیني ژباړه — تر اوسه د اصلي ویونکي لخوا نه ده کتل شوې.",
    "id": "Terjemahan mesin — belum ditinjau oleh penutur asli.",
    "th": "การแปลด้วยเครื่อง — ยังไม่ได้รับการตรวจทานโดยเจ้าของภาษา",
    "vi": "Bản dịch máy — chưa được người bản ngữ rà soát.",
    "km": "ការបកប្រែដោយម៉ាស៊ីន — មិនទាន់បានពិនិត្យដោយអ្នកនិយាយដើមភាសាទេ។",
    "lo": "ການແປດ້ວຍເຄື່ອງ — ຍັງບໍ່ໄດ້ກວດສອບໂດຍຜູ້ເວົ້າເດີມ.",
    "tl": "Pagsasaling makina — hindi pa nasusuri ng katutubong tagapagsalita.",
    "az": "Maşın tərcüməsi — hələ ana dili daşıyıcısı tərəfindən yoxlanmayıb.",
    "ka": "მანქანური თარგმანი — ჯერ არ შემოწმებულა მშობლიური მოსაუბრეს მიერ.",
    "mn": "Машины орчуулга — төрөлх хэлтэн хянаагүй байна.",
    "en": "Translations in this interface are machine-generated and are not human-certified. Operators must verify critical operational wording with a native reviewer before production use.",
    "fr": "Traduction automatique — pas encore relue par un locuteur natif.",
    "ru": "Машинный перевод — ещё не проверен носителем языка.",
    "de": "Maschinenübersetzung — noch nicht von einem Muttersprachler geprüft.",
    "it": "Traduzione automatica — non ancora rivista da un madrelingua.",
    "pt": "Tradução automática — ainda não revista por um falante nativo.",
    "nl": "Machinevertaling — nog niet nagekeken door een moedertaalspreker.",
    "el": "Μηχανική μετάφραση — δεν έχει ακόμη ελεγχθεί από φυσικό ομιλητή.",
    "sq": "Përkthim makine — nuk është rishikuar ende nga një folës amtare.",
    "hr": "Strojni prijevod — još nije pregledao izvorni govornik.",
    "bs": "Mašinski prijevod — još nije pregledao izvorni govornik.",
    "mk": "Машински превод — сè уште не е прегледан од мајчин говорник.",
    "bg": "Машинен превод — все още не е прегледан от носител на езика.",
    "ro": "Traducere automată — încă nerevizuită de un vorbitor nativ.",
    "hu": "Gépi fordítás — még nem ellenőrizte anyanyelvi beszélő.",
    "cs": "Strojový překlad — dosud nezkontroloval rodilý mluvčí.",
    "sk": "Strojový preklad — zatiaľ neskontroloval rodený hovorca.",
    "pl": "Tłumaczenie maszynowe — jeszcze nie sprawdzone przez native speakera.",
    "uk": "Машинний переклад — ще не перевірено носієм мови.",
    "be": "Машынны пераклад — яшчэ не правераны носьбітам мовы.",
    "lt": "Mašininis vertimas — dar neperžiūrėtas gimtakalbio.",
    "lv": "Mašīntulkojums — vēl nav pārbaudījis dzimtās valodas runātājs.",
    "et": "Masintõlge — emakeelekõneleja pole veel üle vaadanud.",
    "fi": "Konekäännös — äidinkielinen puhuja ei ole vielä tarkistanut.",
    "sv": "Maskinöversättning — ännu inte granskad av en modersmålstalare.",
    "no": "Maskinoversettelse — ikke gjennomgått av morsmålstalende ennå.",
    "da": "Maskinoversættelse — endnu ikke gennemgået af en modersmålstalende.",
    "is": "Vélþýðing — ekki enn yfirfarin af móðurmálshöfunda.",
    "kk": "Машиналық аударма — ана тілінде сөйлейтін адам әлі тексермеген.",
    "tk": "Maşyn terjime — ene dilinde gürleýän tarapyndan entek barlanmady.",
    "tg": "Тарҷумаи мошинӣ — ҳанӯз аз ҷониби бавуҷудзабон баррасӣ нашудааст.",
    "qu": "Antakuy makina — manaraq yachaq runap qhawasqanchu.",
    "ay": "Qillqawi makina — janiw yaqha arsiri uñakipkiti.",
    "gn": "Ñe'ẽmbohasáva mákina — ndaipóri gueteri ojehecha peteĩ yvypóra ñe'ẽ rehegua.",
    "mi": "Whakamāoritanga mīhini — kāore anō kia arotakengia e tētahi kaikōrero māori.",
    "fj": "Vakadewa ni misini — e se bera ni raica e dua na dauvosavosa dina.",
    "sm": "Faaliliuga faʻamasini — e lei iloiloina e se tagata tautala moni.",
    "to": "Liliu lea ʻaki e misini — ʻoku teʻeki sivi ʻe ha tokotaha lea ʻiloa.",
  };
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
      applyNotice();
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
      if (!parent || parent.closest('script,style,noscript,textarea,input,select,option,pre,code,[contenteditable="true"]')) return;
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

  function machineNotice(code) {
    const selected = String(code || locale || 'en').trim().toLowerCase();
    // Always localize the provenance notice to the active UI language.
    // Never force Arabic (or any fixed language) on non-contact-center pages.
    if (MACHINE_NOTICE[selected]) return MACHINE_NOTICE[selected];
    const base = selected.split('-')[0];
    if (MACHINE_NOTICE[base]) return MACHINE_NOTICE[base];
    return MACHINE_NOTICE.en || 'Machine translation — not yet reviewed by a native speaker.';
  }
  function applyNotice() {
    // Provenance is metadata, not customer-facing copy: the notice is never rendered as
    // visible text. It is kept as a data attribute so release documentation and tests
    // can still prove the translation source (docs/i18n/LANGUAGE_SINGLE_SOURCE_2027-01-01.md).
    document.querySelectorAll('[data-i18n-machine-notice]').forEach(element => {
      element.textContent = '';
      element.setAttribute('data-i18n-provenance', machineNotice(locale));
      element.hidden = true;
    });
  }
  const api = { get locale() { return locale; }, machineNotice, applyNotice, t, apply, reapply: apply, init, setLocale, supported: ACTIVE_SUPPORTED.slice(), get ready() { return initialReady; }, get currentLocale() { return locale; } };
  window.OpsCoreI18n = api;
  const initialReady = init();
})();
