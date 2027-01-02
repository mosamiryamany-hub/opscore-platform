'use strict';
/* OpsCore store localization — the standalone Commerce Store is labelled in every
   website language the platform exposes (see SITE_SUPPORTED in i18n/i18n-loader.js).
   Provenance: these strings are MACHINE TRANSLATIONS and have not been reviewed by a
   native speaker. They are kept in one dictionary so a reviewer can replace them
   without touching layout or logic. */
(function () {
  'use strict';
  var DICT = {"en":{"title":"Commerce Store","lead":"Browse the live catalog, build a cart and submit a purchase request the warehouse fulfils.","go":"Open store","catalog":"Catalog","search":"Search products, SKU or category","cart":"Cart","add":"Add","submit":"Submit purchase request","requests":"My requests","total":"Total"},"ar":{"title":"متجر","lead":"تصفّح الكتالوج المباشر، وابنِ سلة، وأرسل طلب شراء ينفّذه المخزن.","go":"افتح المتجر","catalog":"الكتالوج","search":"ابحث عن منتج أو رمز SKU أو تصنيف","cart":"السلة","add":"أضف","submit":"إرسال طلب الشراء","requests":"طلباتي","total":"الإجمالي"},"pt":{"title":"Loja","lead":"Veja o catálogo ao vivo, monte um carrinho e envie um pedido de compra que o armazém atende.","go":"Abrir loja","catalog":"Catálogo","search":"Pesquisar produtos, SKU ou categoria","cart":"Carrinho","add":"Adicionar","submit":"Enviar pedido de compra","requests":"Meus pedidos","total":"Total"},"yue":{"title":"網店","lead":"瀏覽即時目錄、建立購物車，再提交由倉庫處理嘅採購要求。","go":"開啟網店","catalog":"目錄","search":"搜尋產品、SKU 或分類","cart":"購物車","add":"加入","submit":"提交採購要求","requests":"我嘅訂單","total":"總計"},"zh":{"title":"商城","lead":"浏览实时目录，加入购物车并提交由仓库处理的采购请求。","go":"打开商城","catalog":"目录","search":"搜索产品、SKU 或分类","cart":"购物车","add":"加入","submit":"提交采购请求","requests":"我的请求","total":"合计"},"zu":{"title":"Isitolo","lead":"Buka ikhathalogu, yakha inqola bese uthumela isicelo sokuthenga esigcwaliswa yilabhorethri.","go":"Vula isitolo","catalog":"Ikhathalogu","search":"Sesha imikhiqizo, i-SKU noma isigaba","cart":"Inqola","add":"Engeza","submit":"Thumela isicelo sokuthenga","requests":"Izicelo zami","total":"Isamba"},"fr":{"title":"Boutique","lead":"Parcourez le catalogue en direct, composez un panier et envoyez une demande d'achat que l'entrepôt traite.","go":"Ouvrir la boutique","catalog":"Catalogue","search":"Rechercher un produit, un SKU ou une catégorie","cart":"Panier","add":"Ajouter","submit":"Envoyer la demande d'achat","requests":"Mes demandes","total":"Total"},"de":{"title":"Shop","lead":"Durchsuchen Sie den Live-Katalog, füllen Sie den Warenkorb und senden Sie eine Bestellanfrage, die das Lager bearbeitet.","go":"Shop öffnen","catalog":"Katalog","search":"Produkte, SKU oder Kategorie suchen","cart":"Warenkorb","add":"Hinzufügen","submit":"Bestellanfrage senden","requests":"Meine Anfragen","total":"Gesamt"},"it":{"title":"Negozio","lead":"Sfoglia il catalogo live, riempi il carrello e invia una richiesta d'acquisto gestita dal magazzino.","go":"Apri il negozio","catalog":"Catalogo","search":"Cerca prodotti, SKU o categoria","cart":"Carrello","add":"Aggiungi","submit":"Invia richiesta d'acquisto","requests":"Le mie richieste","total":"Totale"},"hi":{"title":"स्टोर","lead":"लाइव कैटलॉग ब्राउज़ करें, कार्ट बनाएँ और वेयरहाउस द्वारा पूरा किया जाने वाला खरीद अनुरोध भेजें।","go":"स्टोर खोलें","catalog":"कैटलॉग","search":"उत्पाद, SKU या श्रेणी खोजें","cart":"कार्ट","add":"जोड़ें","submit":"खरीद अनुरोध भेजें","requests":"मेरे अनुरोध","total":"कुल"},"ru":{"title":"Магазин","lead":"Просматривайте актуальный каталог, собирайте корзину и отправляйте заявку на закупку, которую выполнит склад.","go":"Открыть магазин","catalog":"Каталог","search":"Поиск по товару, SKU или категории","cart":"Корзина","add":"Добавить","submit":"Отправить заявку","requests":"Мои заявки","total":"Итого"},"ja":{"title":"ストア","lead":"ライブカタログを見てカートに入れ、倉庫が処理する購入依頼を送信できます。","go":"ストアを開く","catalog":"カタログ","search":"商品・SKU・カテゴリで検索","cart":"カート","add":"追加","submit":"購入依頼を送信","requests":"自分の依頼","total":"合計"},"tr":{"title":"Mağaza","lead":"Canlı kataloğa göz atın, sepet oluşturun ve deponun karşılayacağı satın alma talebini gönderin.","go":"Mağazayı aç","catalog":"Katalog","search":"Ürün, SKU veya kategori ara","cart":"Sepet","add":"Ekle","submit":"Satın alma talebi gönder","requests":"Taleplerim","total":"Toplam"},"ko":{"title":"스토어","lead":"실시간 카탈로그를 둘러보고 장바구니를 만든 뒤 창고가 처리할 구매 요청을 제출하세요.","go":"스토어 열기","catalog":"카탈로그","search":"제품, SKU 또는 카테고리 검색","cart":"장바구니","add":"추가","submit":"구매 요청 제출","requests":"내 요청","total":"합계"},"id":{"title":"Toko","lead":"Jelajahi katalog langsung, buat keranjang, dan kirim permintaan pembelian yang dipenuhi gudang.","go":"Buka toko","catalog":"Katalog","search":"Cari produk, SKU, atau kategori","cart":"Keranjang","add":"Tambah","submit":"Kirim permintaan pembelian","requests":"Permintaan saya","total":"Total"},"nl":{"title":"Winkel","lead":"Blader door de live catalogus, vul een winkelwagen en dien een bestelaanvraag in die het magazijn afhandelt.","go":"Winkel openen","catalog":"Catalogus","search":"Zoek producten, SKU of categorie","cart":"Winkelwagen","add":"Toevoegen","submit":"Bestelaanvraag versturen","requests":"Mijn aanvragen","total":"Totaal"},"pl":{"title":"Sklep","lead":"Przeglądaj katalog na żywo, zbuduj koszyk i złóż zapytanie zakupowe, które zrealizuje magazyn.","go":"Otwórz sklep","catalog":"Katalog","search":"Szukaj produktów, SKU lub kategorii","cart":"Koszyk","add":"Dodaj","submit":"Wyślij zapytanie zakupowe","requests":"Moje zapytania","total":"Suma"},"bn":{"title":"স্টোর","lead":"লাইভ ক্যাটালগ দেখুন, কার্ট তৈরি করুন এবং গুদাম যে ক্রয় অনুরোধ পূরণ করে তা পাঠান।","go":"স্টোর খুলুন","catalog":"ক্যাটালগ","search":"পণ্য, SKU বা ক্যাটাগরি খুঁজুন","cart":"কার্ট","add":"যোগ করুন","submit":"ক্রয় অনুরোধ পাঠান","requests":"আমার অনুরোধ","total":"মোট"},"ur":{"title":"اسٹور","lead":"لائیو کیٹلاگ دیکھیں، کارٹ بنائیں اور گودام سے پوری ہونے والی خریداری کی درخواست بھیجیں۔","go":"اسٹور کھولیں","catalog":"کیٹلاگ","search":"پروڈکٹ، SKU یا زمرہ تلاش کریں","cart":"کارٹ","add":"شامل کریں","submit":"خریداری کی درخواست بھیجیں","requests":"میری درخواستیں","total":"کل"},"vi":{"title":"Cửa hàng","lead":"Duyệt danh mục trực tiếp, thêm vào giỏ và gửi yêu cầu mua hàng do kho xử lý.","go":"Mở cửa hàng","catalog":"Danh mục","search":"Tìm sản phẩm, SKU hoặc danh mục","cart":"Giỏ hàng","add":"Thêm","submit":"Gửi yêu cầu mua hàng","requests":"Yêu cầu của tôi","total":"Tổng"},"th":{"title":"ร้านค้า","lead":"เรียกดูแคตตาล็อกสด ใส่ตะกร้า และส่งคำขอซื้อที่คลังสินค้าดำเนินการ","go":"เปิดร้านค้า","catalog":"แคตตาล็อก","search":"ค้นหาสินค้า SKU หรือหมวดหมู่","cart":"ตะกร้า","add":"เพิ่ม","submit":"ส่งคำขอซื้อ","requests":"คำขอของฉัน","total":"รวม"},"uk":{"title":"Магазин","lead":"Переглядайте актуальний каталог, збирайте кошик і надсилайте заявку на закупівлю, яку виконає склад.","go":"Відкрити магазин","catalog":"Каталог","search":"Пошук товару, SKU або категорії","cart":"Кошик","add":"Додати","submit":"Надіслати заявку","requests":"Мої заявки","total":"Разом"},"el":{"title":"Κατάστημα","lead":"Περιηγηθείτε στον ζωντανό κατάλογο, φτιάξτε καλάθι και στείλτε αίτημα αγοράς που εκτελεί η αποθήκη.","go":"Άνοιγμα καταστήματος","catalog":"Κατάλογος","search":"Αναζήτηση προϊόντων, SKU ή κατηγορίας","cart":"Καλάθι","add":"Προσθήκη","submit":"Αποστολή αιτήματος αγοράς","requests":"Τα αιτήματά μου","total":"Σύνολο"}};
  var RTL = ['ar','fa','ur','he','dv','ps'];
  var listeners = [];

  function supported() { return Object.keys(DICT); }
  function pick(code) {
    var c = String(code || '').trim().toLowerCase();
    if (!c) return 'en';
    if (DICT[c]) return c;
    var base = c.split('-')[0];
    if (DICT[base]) return base;
    return 'en';
  }
  function storedLocale() {
    try { return window.localStorage.getItem('opscore.locale'); } catch (e) { return null; }
  }
  function currentLocale() {
    return pick(storedLocale() || document.documentElement.getAttribute('lang') || 'en');
  }
  function t(key, fallback) {
    var row = DICT[currentLocale()] || DICT.en;
    return (row && row[key]) || (DICT.en && DICT.en[key]) || fallback || key;
  }
  function each(selector, setter) {
    var nodes = document.querySelectorAll(selector);
    Array.prototype.forEach.call(nodes, setter);
  }
  function applyLocale(code) {
    /* Single-source guard: when the platform i18n loader is present it owns every
       DOM text node mapped in visible-string-map.json. Rewriting the same nodes from
       this dictionary produced two different translations for one string. */
    if (window.OpsCoreI18n && window.OpsCoreI18n.supported) return;
    var loc = pick(code || currentLocale());
    var row = DICT[loc] || DICT.en;
    each('[data-store-i18n]', function (node) {
      var key = node.getAttribute('data-store-i18n');
      if (row && row[key]) node.textContent = row[key];
    });
    each('[data-store-i18n-placeholder]', function (node) {
      var key = node.getAttribute('data-store-i18n-placeholder');
      if (row && row[key]) node.setAttribute('placeholder', row[key]);
    });
    each('[data-store-i18n-aria-label]', function (node) {
      var key = node.getAttribute('data-store-i18n-aria-label');
      if (row && row[key]) node.setAttribute('aria-label', row[key]);
    });
    var direction = RTL.indexOf(loc) !== -1 ? 'rtl' : 'ltr';
    // The lang observer calls refresh(); avoid emitting another mutation when
    // the normalized locale is already active, otherwise same-value writes loop.
    if (document.documentElement.getAttribute('lang') !== loc) {
      document.documentElement.setAttribute('lang', loc);
    }
    if (document.documentElement.getAttribute('dir') !== direction) {
      document.documentElement.setAttribute('dir', direction);
    }
  }
  function onChange(fn) { if (typeof fn === 'function') listeners.push(fn); }
  function notify(loc) {
    for (var i = 0; i < listeners.length; i += 1) {
      try { listeners[i](loc); } catch (e) { /* one listener must not stop the rest */ }
    }
  }
  function refresh(code) {
    applyLocale(code);
    notify(currentLocale());
  }

  window.addEventListener('opscore:localechange', function (event) {
    var loc = event && event.detail && (event.detail.locale || event.detail.code);
    refresh(loc || storedLocale());
  });
  try {
    new MutationObserver(function () { refresh(); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  } catch (e) { /* MutationObserver is optional */ }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { refresh(); });
  } else {
    refresh();
  }
  window.addEventListener('load', function () {
    refresh();
    setTimeout(function () { refresh(); }, 80);
  });

  window.OpsStoreLocale = {
    t: t,
    apply: applyLocale,
    refresh: refresh,
    onChange: onChange,
    locale: currentLocale,
    supported: supported,
    dictionary: DICT
  };
  /* apply immediately too: commerce-store.html does not load i18n-loader.js */
  if (document.readyState !== 'loading') refresh();
})();
