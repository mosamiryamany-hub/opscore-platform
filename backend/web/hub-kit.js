'use strict';
/* Shared, dependency-free helpers for the three opscore sections.
   DOM is built with createElement + textContent only; no markup string is parsed. */
(function () {
  async function api(path, options) {
    var opts = Object.assign({ credentials: 'include' }, options || {});
    opts.headers = Object.assign({ Accept: 'application/json' }, (options && options.headers) || {});
    var res = await fetch(path, opts);
    var text = await res.text();
    var body = null;
    try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
    if (!res.ok) {
      var err = new Error((body && (body.error || body.message)) || ('HTTP_' + res.status));
      err.status = res.status; err.body = body; throw err;
    }
    return body;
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
      if (row[k] !== undefined && row[k] !== null && typeof row[k] !== 'object') { out.push([k, String(row[k])]); seen[k] = 1; }
    });
    Object.keys(row).forEach(function (k) {
      if (seen[k]) return;
      var v = row[k];
      if (v === null || v === undefined) return;
      if (typeof v === 'object') return;
      if (out.length >= 8) return;
      out.push([k, String(v)]);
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
  function table(host, rows) {
    clear(host);
    if (!rows.length) { state(host, 'empty', 'No records yet.'); return; }
    var cols = [];
    rows.forEach(function (r) { cellsOf(r).forEach(function (c) { if (cols.indexOf(c[0]) === -1 && cols.length < 8) cols.push(c[0]); }); });
    var thead = el('thead', {}, [el('tr', {}, cols.map(function (c) { return el('th', { scope: 'col', text: c.replace(/_/g, ' ') }); }))]);
    var tbody = el('tbody', {}, rows.map(function (r) {
      var map = {}; cellsOf(r).forEach(function (c) { map[c[0]] = c[1]; });
      return el('tr', {}, cols.map(function (c) { return el('td', { text: map[c] === undefined ? '—' : map[c] }); }));
    }));
    var wrap = el('div', { class: 'hub-table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Records table' }, [el('table', {}, [thead, tbody])]);
    host.appendChild(wrap);
  }
  function toast(node, message, isError) {
    if (!node) return;
    node.textContent = message || '';
    node.className = 'hub-toast' + (isError ? ' hub-toast--error' : '');
    node.setAttribute('role', isError ? 'alert' : 'status');
  }
  function load(host, path) {
    state(host, 'loading', 'Loading…');
    return api(path).then(function (payload) { var rows = listOf(payload); table(host, rows); return rows; })
      .catch(function (err) {
        var msg = err.status === 401 ? 'Sign-in required. Open your invitation or sign in again.' :
          err.status === 403 ? 'Your role does not include this resource.' :
          err.status === 404 ? 'This resource is not enabled for your tenant.' : ('Request failed: ' + err.message);
        state(host, 'error', msg); return [];
      });
  }
  window.OpsHub = { api: api, listOf: listOf, cellsOf: cellsOf, el: el, clear: clear, state: state, table: table, toast: toast, load: load };
}());
