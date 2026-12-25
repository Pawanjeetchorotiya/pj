/* PJ RGHS One - small helper in the MAIN world of the portal pages (assist.js cannot see the page's own scripts).
   Answers: is the page busy, which tables are on it (all DataTable pages), show all rows; and clicks one link that assist.js has marked
   (Chrome blocks "javascript:" links when an extension clicks them from outside the page). It changes no portal data. */
(function () {
  'use strict';
  if (window.__pjHelp) return; window.__pjHelp = true;
  let open = 0;
  const X = XMLHttpRequest.prototype, send = X.send;
  X.send = function () { open++; let done = false; const end = () => { if (!done) { done = true; open--; } }; this.addEventListener('loadend', end); try { return send.apply(this, arguments); } catch (e) { end(); throw e; } };
  const f = window.fetch;
  if (f) window.fetch = function () { open++; return f.apply(this, arguments).finally(() => { open--; }); };
  const jq = () => (window.jQuery && window.jQuery.fn && window.jQuery.fn.dataTable ? window.jQuery : null);
  const box = document.createElement('textarea');
  const strip = (v) => { let s = String(v == null ? '' : v && typeof v === 'object' ? (v.display != null ? v.display : '') : v); if (s.indexOf('<') !== -1) s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' '); if (s.indexOf('&') !== -1) { box.innerHTML = s; s = box.value; } return s.replace(/\s+/g, ' ').trim(); };
  const seen = (el) => !!(el && el.getClientRects().length);
  const dt = (n) => { const $ = jq(); return $ && $.fn.dataTable.isDataTable(n) ? new $.fn.dataTable.Api(n) : null; };
  function tables() {
    const out = [];
    document.querySelectorAll('table').forEach((n, i) => {
      if (n.closest('.dataTables_scrollHead')) return; // the copy of the header that DataTables makes
      let heads = [], rows = [];
      try {
        const a = dt(n);
        if (a) { heads = a.columns().header().toArray().map((h) => strip(h.textContent)); rows = a.rows().data().toArray().map((r) => (Array.isArray(r) ? r.map(strip) : null)); if (rows.some((r) => !r)) rows = a.rows().nodes().toArray().map((r) => Array.from(r.cells, (c) => strip(c.textContent))); }
        else { const tr = Array.from(n.rows), h = tr.find((r) => r.querySelector('th')); if (!h) return; heads = Array.from(h.cells, (c) => strip(c.textContent)); rows = tr.filter((r) => r !== h && r.querySelector('td')).map((r) => Array.from(r.cells, (c) => strip(c.textContent))); }
      } catch (e) { return; }
      if (heads.length) { n.setAttribute('data-pj-t', i); out.push({ i, id: n.id, seen: seen(n) || seen(n.closest('.dataTables_wrapper')), heads, rows: rows.slice(0, 5000) }); }
    });
    return out;
  }
  const LOAD = '.loader,.loading,.spinner-border,.blockUI,.pace-active,#loader,#loading,.loading-overlay,.preloader,.dataTables_processing';
  window.addEventListener('message', (ev) => {
    const m = ev.data; if (ev.source !== window || !m || m.src !== 'PJ_HELP_ASK') return;
    let a = {};
    try {
      if (m.type === 'busy') a = { active: Math.max(open, (window.jQuery && window.jQuery.active) || 0), loader: Array.from(document.querySelectorAll(LOAD)).some((e) => seen(e) && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.05) };
      else if (m.type === 'tables') a = { tables: tables() };
      else if (m.type === 'click') { const e = document.querySelector('[data-pj-click]'); if (e) { e.removeAttribute('data-pj-click'); e.click(); } a = { ok: !!e }; }
      else if (m.type === 'all') { const n = document.querySelector('table[data-pj-t="' + Number(m.i) + '"]'), t = n && dt(n); if (t) t.page.len(-1).draw(false); a = { ok: !!t }; }
    } catch (e) { a = { error: String(e && e.message || e) }; }
    window.postMessage(Object.assign(a, { src: 'PJ_HELP_ANS', id: m.id }), location.origin);
  });
})();
