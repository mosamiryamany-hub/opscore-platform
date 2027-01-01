'use strict';
/* OpsCore hub-kit v2 — shared runtime for the three standalone sections.
   Contract: DOM is built with createElement + textContent only (no markup parsing),
   every request is coalesced + cached for a short window, tables are virtualised
   above 60 rows, and all numbers are re-rendered per locale, not per-string. */
(function () {
  'use strict';

  var cache = new Map();      // key -> { at, data }
  var pending = new Map();    // key -> Promise  (in-flight coalescing)
  var TTL_MS = 15000;

  function api(path, options) {
    var opts = Object.assign({ credentials: 'include' }, options || {});
    opts.headers = Object.assign({ Accept: 'application/json' }, (options && options.headers) || {});
    return fetch(path, opts).then(function (res) {
      return res.text().then(function (text) {
        var body = null;
        try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
        if (!res.ok) {
          var msg = (body && (body.error && (body.error.message || body.error.code) || body.error || body.message)) || ('HTTP_' + res.status);
          var err = new Error(String(msg)); err.status = res.status; err.body = body; throw err;
        }
        return body;
      });
    });
  }

  /* GET with coalescing + TTL cache + manual invalidate. Two tabs asking for the same
     path at the same moment share one network request. */
  function get(path, opts) {
    opts = opts || {};
    var key = path;
    var hit = cache.get(key);
    if (!opts.fresh && hit && (Date.now() - hit.at) < (opts.ttl || TTL_MS)) return Promise.resolve(hit.data);
    if (pending.has(key)) return pending.get(key);
    var p = api(path).then(function (data) {
      cache.set(key, { at: Date.now(), data: data });
      pending.delete(key);
      return data;
    }, function (err) { pending.delete(key); throw err; });
    pending.set(key, p);
    return p;
  }
  function invalidate(prefix) {
    if (!prefix) { cache.clear(); return; }
    Array.from(cache.keys()).forEach(function (k) { if (k.indexOf(prefix) === 0) cache.delete(k); });
  }

  function listOf(payload) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== 'object') return [];
    var keys = ['data', 'items', 'rows', 'records', 'results', 'list', 'entries'];
    for (var i = 0; i < keys.length; i += 1) {
      var v = payload[keys[i]];
      if (Array.isArray(v)) return v;
      if (v && typeof v === 'object') { var inner = listOf(v); if (inner.length) return inner; }
    }
    var out = [];
    Object.keys(payload).forEach(function (k) { if (Array.isArray(payload[k])) out = payload[k]; });
    return out;
  }

  var PRIORITY = ['order_number', 'orderNumber', 'reference', 'document_number', 'ticket_number', 'case_number',
    'sku', 'code', 'name', 'title', 'status', 'quantity', 'available', 'on_hand', 'unit_price', 'amount', 'currency',
    'created_at', 'createdAt', 'updated_at', 'label', 'warehouse_name', 'customer_name', 'subject'];

  function cellsOf(row) {
    if (row === null || typeof row !== 'object') return [['value', String(row)]];
    var out = [], seen = {};
    PRIORITY.forEach(function (k) {
      if (row[k] !== undefined && row[k] !== null && typeof row[k] !== 'object') { out.push([k, row[k]]); seen[k] = 1; }
    });
    Object.keys(row).forEach(function (k) {
      if (seen[k]) return;
      var v = row[k];
      if (v === null || v === undefined || typeof v === 'object') return;
      if (out.length >= 8) return;
      out.push([k, v]);
    });
    return out;
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') node.textContent = attrs[k];
      else if (k === 'class') node.className = attrs[k];
      else if (k.indexOf('on') === 0 && typeof attrs[k] === 'function') node.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }

  function state(host, kind, message) {
    clear(host);
    var cls = kind === 'error' ? 'hub-state hub-state--error' : (kind === 'empty' ? 'hub-state hub-state--empty' : 'hub-state hub-state--loading');
    host.appendChild(el('p', { class: cls, role: kind === 'error' ? 'alert' : 'status', text: message || '' }));
  }

  /* ---- formatting: one Intl instance per locale, cached; only ISO-shaped strings get parsed ---- */
  var FMT = {};
  function fmts(locale) {
    return FMT[locale] || (FMT[locale] = {
      n: new Intl.NumberFormat(locale),
      d: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }),
      m: {}
    });
  }
  var ISO_RE = /^\d{4}-\d{2}-\d{2}([T ]|$)/;

  function money(amount, currency, locale) {
    var c = currency || 'USD';
    var f = fmts(locale);
    try {
      return (f.m[c] || (f.m[c] = new Intl.NumberFormat(locale, { style: 'currency', currency: c }))).format(Number(amount) || 0);
    } catch (e) { return (Number(amount) || 0).toFixed(2) + ' ' + c; }
  }
  function date(value, locale) {
    if (value === null || value === undefined || value === '') return '—';
    var d = value instanceof Date ? value : new Date(value);
    if (d.getTime() !== d.getTime()) return String(value);
    try { return fmts(locale).d.format(d); }
    catch (e) { return d.toISOString().slice(0, 16).replace('T', ' '); }
  }
  /* hot path: no Date/Intl work for plain strings, no regex per numeric cell */
  function cellText(key, value, locale) {
    if (value === null || value === undefined || value === '') return '—';
    if (typeof value === 'number') return fmts(locale).n.format(value);
    if (typeof value === 'string') {
      if (value.charCodeAt(4) === 45 && value.charCodeAt(7) === 45 && ISO_RE.test(value)) {
        var t = Date.parse(value);
        if (t === t) return date(t, locale);
      }
      return value;
    }
    return String(value);
  }

  /* ---- rAF-batched render: many list refreshes in one frame coalesce to one paint ---- */
  var queue = new Map();
  var scheduled = false;
  function paint() {
    scheduled = false;
    queue.forEach(function (fn) { try { fn(); } catch (e) { /* one failing cell must not kill the frame */ } });
    queue.clear();
  }
  function schedule(key, fn) {
    queue.set(key, fn);
    if (scheduled) return;
    scheduled = true;
    (window.requestAnimationFrame || function (f) { setTimeout(f, 16); })(paint);
  }

  /* ---- table: plain for <= 60 rows, virtualised window for bigger sets ---- */
  var VIRTUAL_ABOVE = 60;
  var WINDOW = 24;

  function table(host, rows, options) {
    options = options || {};
    var locale = options.locale || document.documentElement.lang || 'en';
    clear(host);
    if (!rows || !rows.length) { state(host, 'empty', options.emptyText || 'No records yet.'); return; }

    var cols = [];
    rows.forEach(function (r) { cellsOf(r).forEach(function (c) { if (cols.indexOf(c[0]) === -1 && cols.length < (options.maxCols || 8)) cols.push(c[0]); }); });

    var thead = el('thead', {}, [el('tr', {}, cols.map(function (c) { return el('th', { scope: 'col', text: c.replace(/_/g, ' ') }); }))]);
    var tbody = el('tbody');
    var wrap = el('div', { class: 'hub-table-wrap', tabindex: '0', role: 'region', 'aria-label': options.label || 'Records table' }, [el('table', {}, [thead, tbody])]);

    function rowFor(r) {
      var map = {};
      cellsOf(r).forEach(function (c) { map[c[0]] = cellText(c[0], c[1], locale); });
      return el('tr', {}, cols.map(function (c) { return el('td', { text: map[c] === undefined ? '—' : map[c] }); }));
    }

    if (rows.length <= VIRTUAL_ABOVE) {
      var frag = document.createDocumentFragment();
      rows.forEach(function (r) { frag.appendChild(rowFor(r)); });
      tbody.appendChild(frag);
      host.appendChild(wrap);
      var meta = el('p', { class: 'hub-meta', text: rows.length + ' rows' });
      host.appendChild(meta);
      return;
    }

    // virtualised: spacer rows keep the scroll height, only the visible window is in the DOM
    var ROW_H = 40;
    var top = el('tr', { class: 'hub-spacer' }, [el('td', { colspan: String(cols.length), style: 'padding:0;border:0' })]);
    var bottom = el('tr', { class: 'hub-spacer' }, [el('td', { colspan: String(cols.length), style: 'padding:0;border:0' })]);
    wrap.style.maxHeight = '620px';
    tbody.appendChild(top); tbody.appendChild(bottom);

    var start = -1, end = -1;
    function renderWindow() {
      var scrolled = wrap.scrollTop || 0;
      var s = Math.max(0, Math.floor(scrolled / ROW_H) - 6);
      var e = Math.min(rows.length, s + WINDOW + 12);
      if (s === start && e === end) return;
      start = s; end = e;
      top.firstChild.style.height = (s * ROW_H) + 'px';
      bottom.firstChild.style.height = Math.max(0, (rows.length - e) * ROW_H) + 'px';
      while (tbody.childNodes.length > 2) tbody.removeChild(tbody.childNodes[1]);
      var frag = document.createDocumentFragment();
      for (var i = s; i < e; i += 1) frag.appendChild(rowFor(rows[i]));
      tbody.insertBefore(frag, bottom);
    }
    var ticking = false;
    wrap.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      (window.requestAnimationFrame || function (f) { setTimeout(f, 16); })(function () { ticking = false; renderWindow(); });
    }, { passive: true });
    renderWindow();
    host.appendChild(wrap);
    host.appendChild(el('p', { class: 'hub-meta', text: rows.length + ' rows (virtualised, ' + cols.length + ' columns)' }));
  }

  function toast(node, message, isError) {
    if (!node) return;
    node.textContent = message || '';
    node.className = 'hub-toast' + (isError ? ' hub-toast--error' : '');
    node.setAttribute('role', isError ? 'alert' : 'status');
  }

  /* load = cached GET + rAF-scheduled paint; keeps the caller free of render bookkeeping */
  function load(host, path, options) {
    options = options || {};
    state(host, 'loading', options.loadingText || 'Loading…');
    return get(path, options).then(function (payload) {
      var rows = listOf(payload);
      schedule(host.id || path, function () { table(host, rows, options); });
      return rows;
    }).catch(function (err) {
      var msg = err.status === 401 ? 'Sign-in required. Open your invitation or sign in again.' :
        err.status === 403 ? 'Your role does not include this resource.' :
        err.status === 404 ? 'This resource is not enabled for your tenant.' : ('Request failed: ' + err.message);
      state(host, 'error', msg);
      return [];
    });
  }

  window.OpsHub = {
    api: api, get: get, invalidate: invalidate,
    listOf: listOf, cellsOf: cellsOf, cellText: cellText,
    el: el, clear: clear, state: state, table: table, toast: toast, load: load,
    schedule: schedule, money: money, date: date
  };
}());
