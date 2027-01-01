#!/usr/bin/env python3
"""Real-browser Web Vitals for the three standalone web sections.

Serves backend/web over localhost, answers /api/v1/* with deterministic fixtures
by intercepting fetch (Playwright page.route), throttles the network + CPU, then
records LCP / CLS / Event-Timing interaction latency (INP approximation) and the
time each section needs to render its table.

Run: python3 scripts/perf/web-sections-browser-vitals.py [--rows 5000] [--json out.json]
"""
import argparse
import functools
import http.server
import json
import os
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WEB = os.path.join(ROOT, "backend", "web")

STOCK_ROWS = 5000
COLUMNS = ["id", "sku", "name", "warehouse", "bin", "on_hand", "reserved", "reorder_point"]


def stock_fixture(rows):
    out = []
    for i in range(rows):
        out.append({
            "id": i + 1,
            "sku": "SKU-%05d" % i,
            "name": "Item %d" % i,
            "warehouse": "WH-%d" % (i % 4 + 1),
            "bin": "A%d-%02d" % (i % 9, i % 40),
            "on_hand": (i * 7) % 900 + 1,
            "reserved": (i * 3) % 20,
            "reorder_point": 25,
        })
    return out


def small_rows(n, prefix):
    return [{"id": i + 1, "number": "%s-%04d" % (prefix, i + 1), "status": "open" if i % 3 else "closed",
             "total": 100 + i * 3, "created_at": "2026-12-30T10:00:00Z"} for i in range(n)]


def catalog_fixture(n):
    return [{"id": i + 1, "sku": "P-%04d" % i, "name": "Product %d" % i, "category_code": "C%d" % (i % 6 + 1),
             "list_price": 10 + i % 90, "currency": "USD"} for i in range(n)]


FIXTURES = {
    "/api/v1/me": {"id": 1, "email": "ops@example.test", "workspace": "Acme"},
    "/api/v1/portal/overview": {"customer_name": "Acme", "open_orders": 12, "open_invoices": 3,
                                "open_cases": 2, "balance_due": 4200},
    "/api/v1/portal/orders": {"data": small_rows(40, "SO")},
    "/api/v1/portal/orders/1": {"data": {"id": 1, "number": "SO-0001", "status": "open", "total": 100}},
    "/api/v1/portal/documents": {"data": small_rows(25, "DOC")},
    "/api/v1/portal/documents/1": {"data": {"id": 1, "number": "DOC-0001", "status": "issued"}},
    "/api/v1/portal/cases": {"data": small_rows(18, "CASE")},
    "/api/v1/portal/work-orders": {"data": small_rows(22, "WO")},
    "/api/v1/portal/appointments": {"data": small_rows(9, "APPT")},
    "/api/v1/portal/preferences": {"email_enabled": True, "sms_enabled": False, "locale": "en"},
    "/api/v1/supply/warehouses": {"data": small_rows(4, "WH")},
    "/api/v1/supply/items": {"data": small_rows(120, "ITM")},
    "/api/v1/supply/bins": {"data": small_rows(60, "BIN")},
    "/api/v1/supply/suppliers": {"data": small_rows(15, "SUP")},
    "/api/v1/supply/supplier-offers": {"data": small_rows(45, "OFF")},
    "/api/v1/supply/purchase-orders": {"data": small_rows(30, "PO")},
    "/api/v1/supply/cycle-counts": {"data": small_rows(12, "CC")},
    "/api/v1/commerce/store/orders": {"data": small_rows(20, "SF")},
}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(web_root):
    handler = functools.partial(Quiet, directory=web_root)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port


INIT_JS = """
window.__vitals = { lcp: 0, lcpEl: '', cls: 0, events: [], shifts: [] };
try {
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) {
      window.__vitals.lcp = Math.round(e.startTime * 10) / 10;
      window.__vitals.lcpEl = (e.element && (e.element.tagName + (e.element.className ? '.' + String(e.element.className).split(' ')[0] : ''))) || '';
    }
  }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) if (!e.hadRecentInput) window.__vitals.cls += e.value;
  }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) {
      window.__vitals.events.push({ name: e.name, dur: Math.round(e.duration * 10) / 10,
        interactionId: e.interactionId || 0 });
    }
  }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
} catch (err) { window.__vitals.error = String(err); }
"""

MEASURE_JS = """
() => {
  const nav = performance.getEntriesByType('navigation')[0] || {};
  const res = performance.getEntriesByType('resource');
  const bytes = res.reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0);
  const v = window.__vitals;
  const maxEv = v.events.reduce((m, e) => Math.max(m, e.dur), 0);
  const withId = v.events.filter(e => e.interactionId > 0);
  const inp = withId.reduce((m, e) => Math.max(m, e.dur), 0);
  return {
    lcp: v.lcp, lcpEl: v.lcpEl, cls: Math.round(v.cls * 10000) / 10000,
    ttfb: Math.round((nav.responseStart || 0)),
    domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0),
    load: Math.round(nav.loadEventEnd || 0),
    resources: res.length, transferBytes: bytes,
    maxEventMs: Math.round(maxEv), inpMs: Math.round(inp), events: v.events.length
  };
}
"""

PAGES = [
    ("customer-portal", "/customer-portal.html", {"kind": "tab", "view": "orders"}),
    ("warehouse-console", "/warehouse-console.html", {"kind": "tab", "view": "purchase-orders"}),
    ("storefront", "/storefront.html", {"kind": "search", "text": "Product 4"}),
]


def run(rows, use_throttle, port):
    results = []
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        for name, path, steps in PAGES:
            ctx = browser.new_context(viewport={"width": 1440, "height": 900}, locale="en-US")
            ctx.add_init_script(INIT_JS)
            page = ctx.new_page()

            def route_handler(route, request):
                url = request.url.split("//")[-1]
                path_only = "/" + url.split("/", 1)[1].split("?")[0] if "/" in url else "/"
                if path_only == "/api/v1/supply/stock":
                    return route.fulfill(status=200, content_type="application/json",
                                         body=json.dumps({"data": stock_fixture(rows)}))
                if path_only == "/api/v1/commerce/store/catalog":
                    return route.fulfill(status=200, content_type="application/json",
                                         body=json.dumps({"data": catalog_fixture(500)}))
                if path_only.startswith("/api/v1/"):
                    body = FIXTURES.get(path_only, {"data": []})
                    return route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
                return route.continue_()

            page.route("**/*", route_handler)
            cdp = ctx.new_cdp_session(page)
            if use_throttle:
                cdp.send("Network.enable")
                cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 150,
                                                             "downloadThroughput": 1.6 * 1024 * 1024 / 8,
                                                             "uploadThroughput": 675 * 1024 / 8})
                cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})

            page.goto("http://127.0.0.1:%d%s" % (port, path), wait_until="load")
            page.wait_for_timeout(1200)

            if steps["kind"] == "tab":
                sel = steps["view"]
                el = page.query_selector('[data-view="%s"]' % sel)
                before = page.evaluate("() => performance.now()")
                el.click()
                page.wait_for_function(
                    "() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))")
                after = page.evaluate("() => performance.now()")
                per = {"step": "tab:" + sel, "firstPaintMs": round(after - before, 1)}
                if name == "warehouse-console":
                    per["sectionPerfLine"] = page.eval_on_selector("#wcPerf", "e => e.textContent")
                    per["tableRows"] = page.eval_on_selector_all("#wcHost tbody tr", "r => r.length")
                results.append({"page": name, **per})
            else:
                before = page.evaluate("() => performance.now()")
                page.fill("#sfQuery", steps["text"])
                page.wait_for_function(
                    "() => /[0-9]+ items/.test(document.getElementById('sfCount').textContent)")
                page.wait_for_timeout(120)
                after = page.evaluate("() => performance.now()")
                results.append({"page": name, "step": "search:" + steps["text"],
                                "firstPaintMs": round(after - before, 1),
                                "count": page.eval_on_selector("#sfCount", "e => e.textContent"),
                                "tableRows": page.eval_on_selector_all("#sfCatalog .sf-card", "r => r.length")})

            m = page.evaluate(MEASURE_JS)
            m["page"] = name
            m["throttle"] = use_throttle
            m["viewport"] = "1440x900"
            results.append({"page": name, "step": "summary", **m})
            ctx.close()
        browser.close()
    return results


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rows", type=int, default=STOCK_ROWS)
    ap.add_argument("--json", default="")
    args = ap.parse_args()

    httpd, port = serve(WEB)
    out = []
    out += run(args.rows, True, port)
    out += run(args.rows, False, port)
    httpd.shutdown()

    print("%-18s %-22s %8s %8s %8s %8s %8s %9s %6s" % (
        "page", "step", "LCP", "TTFB", "DCL", "load", "INP", "bytes", "CLS"))
    for r in out:
        if r.get("step") == "summary":
            print("%-18s %-22s %8s %8s %8s %8s %8s %9s %6s" % (
                r["page"], "summary" + ("(4x cpu, slow4g)" if r["throttle"] else "(unthrottled)"),
                r["lcp"], r["ttfb"], r["domContentLoaded"], r["load"], r["inpMs"], r["transferBytes"], r["cls"]))
        else:
            print("%-18s %-22s %8s %8s" % (r["page"], r["step"], r["firstPaintMs"],
                                           r.get("sectionPerfLine") or ("rows=" + str(r.get("tableRows", "")))))
    if args.json:
        with open(args.json, "w", encoding="utf-8") as fh:
            json.dump(out, fh, indent=2)
        print("json ->", args.json)


if __name__ == "__main__":
    sys.exit(main())
