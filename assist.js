/* PJ RGHS One - helper on three portal pages: Claim Query Panel, Appeal Against Rejected TIDs, Appeal Against less paid TIDs.
   Reads the queries, writes the reply / appeal text and puts the PDF in the form.
   It never presses the portal's Submit: the person checks the form and presses it. */
(function () {
  'use strict';
  const url = location.pathname;
  const KIND = /hosQueryPanel/i.test(url) ? 'query' : /tmsRejectedReopenHospital/i.test(url) ? 'rejected' : /tmsShortPayment(?!Status)/i.test(url) ? 'less' : '';
  if (!KIND || window.top !== window) return;
  const PJ = self.PJ, QL = self.PJQuery;
  const TITLE = { query: 'Auto reply', rejected: 'Auto appeal · Reject', less: 'Auto appeal · Kam paise' }[KIND];
  const st = { list: [], sel: '', msg: '', tone: '', run: false, stop: false, filled: '', open: true, auto: true, at: 0, edit: {} };
  const send = (m) => new Promise((r) => { try { chrome.runtime.sendMessage(m, (x) => r(chrome.runtime.lastError ? { error: 'Extension update hua hai. Page reload karein.' } : x || {})); } catch (e) { r({ error: 'Extension update hua hai. Page reload karein.' }); } });
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inr = (n) => (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const seen = (e) => !!(e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  const hk = (s) => clean(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const words = (e) => clean([e.innerText || e.value, e.title, e.id, e.name, e.getAttribute('onclick'), e.getAttribute('aria-label')].filter(Boolean).join(' '));
  const FORBID = /submit|save|final|delete|remove|reject|forward|approve|send|upload/i;
  /** click from inside the page, so that links like href="javascript:open(1)" work too */
  const press = async (e) => { e.setAttribute('data-pj-click', ''); const r = await PJ.ask({ type: 'click' }, 3000); if (!r || !r.ok) { e.removeAttribute('data-pj-click'); e.click(); } };
  const tables = async () => ((await PJ.ask({ type: 'tables' }, 6000)) || {}).tables || [];

  /* ---------- finding things on the portal page ---------- */
  const isList = (t) => { const h = t.heads.map(hk); return h.some((x) => /^transactionid|^tid/.test(x)) && h.some((x) => /querydate/.test(x)) && h.some((x) => /amount|patient/.test(x)); };
  const isDetail = (t) => { const h = t.heads.map(hk); return !isList(t) && h.some((x) => /createdby/.test(x)) && h.some((x) => /^query$|querytext|querydetail|^remarks?$/.test(x)); };
  const selWith = (...res) => Array.from(document.querySelectorAll('select')).find((s) => res.every((re) => Array.from(s.options).some((o) => re.test(o.text))));
  const searchBtn = () => Array.from(document.querySelectorAll('button,input[type=button],input[type=submit],a.btn')).find((b) => seen(b) && /^(search|show|get\s*details?)$/i.test(clean(b.innerText || b.value)));
  const labelOf = (e) => clean([e.id, e.name, e.placeholder, e.title, e.labels && e.labels[0] && e.labels[0].innerText, e.closest('td,div') && e.closest('td,div').previousElementSibling && e.closest('td,div').previousElementSibling.innerText].filter(Boolean).join(' '));
  function tidBox() { return Array.from(document.querySelectorAll('input')).filter((e) => seen(e) && !e.readOnly && !e.disabled && /^(text|search|number|tel|)$/.test(e.type || '') && !e.closest('.dataTables_filter')).find((e) => /transaction|\btid\b|tid(no|id|number)?$/i.test(labelOf(e))) || null; }
  function replyBox() {
    const all = Array.from(document.querySelectorAll('textarea,input[type=text]')).filter((e) => seen(e) && !e.readOnly && !e.disabled && !e.closest('.dataTables_filter'));
    const score = (e) => (e.tagName === 'TEXTAREA' ? 2 : 0) + (/reply|remark|response|reason|appeal|comment|justif|clarif/i.test(labelOf(e)) ? 3 : 0);
    return all.map((e) => [score(e), e]).filter((x) => x[0] >= 2).sort((a, b) => b[0] - a[0]).map((x) => x[1])[0] || null;
  }
  function fileBoxes(near) {
    const ok = (e) => !e.disabled && (!e.accept || /pdf|\*/i.test(e.accept));
    for (let p = near; p; p = p.parentElement) { const f = Array.from(p.querySelectorAll('input[type=file]')).filter(ok); if (f.length) return f; }
    return [];
  }
  const submitBtn = (near) => { for (let p = near; p; p = p.parentElement) { const b = Array.from(p.querySelectorAll('button,input[type=button],input[type=submit]')).find((e) => seen(e) && /submit|send|reply|save/i.test(clean(e.innerText || e.value))); if (b) return b; } return null; };
  /** is this TID the one the open form belongs to? */
  async function pageTid() {
    const d = (await tables()).filter((t) => t.seen && isDetail(t));
    for (const t of d) { const c = t.heads.map(hk).findIndex((h) => /^transactionid|^tid/.test(h)); const v = t.rows.map((r) => clean(r[c])).find((x) => /^\d{8,}$/.test(x)); if (c >= 0 && v) return v; }
    const box = Array.from(document.querySelectorAll('input')).find((e) => seen(e) && /^\d{12,20}$/.test(clean(e.value)) && /transaction|tid/i.test(labelOf(e)));
    return box ? clean(box.value) : '';
  }

  /* ---------- reading the queries ---------- */
  async function takeTexts(only) {
    const out = [];
    for (const t of await tables()) {
      if (!t.seen || !isDetail(t)) continue;
      const c = t.heads.map(hk).findIndex((h) => /^transactionid|^tid/.test(h)), ids = c >= 0 ? Array.from(new Set(t.rows.map((r) => clean(r[c])).filter((x) => /^\d{8,}$/.test(x)))) : [];
      for (const tid of ids) { if (only && tid !== only) continue; const texts = QL.textsFromDetail(t.heads, t.rows, tid); if (texts.length) out.push({ tid, texts }); }
    }
    return out;
  }
  function rowLink(tid) {
    const row = Array.from(document.querySelectorAll('table tbody tr')).find((r) => seen(r) && Array.from(r.cells).some((c) => clean(c.innerText) === tid));
    if (!row) return null;
    const l = Array.from(row.querySelectorAll('a,button,[onclick]')).filter((e) => seen(e) && !FORBID.test(words(e)));
    return l.find((e) => clean(e.innerText) === tid) || l.find((e) => /view|detail|open|query|reply/i.test(words(e))) || l[0] || null;
  }
  async function openRow(tid) {
    const lt = (await tables()).find((t) => isList(t) && t.rows.some((r) => r.some((c) => clean(c) === tid)));
    if (!lt) return false;
    await PJ.ask({ type: 'all', i: lt.i }); await PJ.sleep(150);
    const l = rowLink(tid); if (!l) return false;
    await press(l); await PJ.waitIdle({ timeout: 45000, stop: () => st.stop });
    return true;
  }
  async function closeDetail() {
    const m = Array.from(document.querySelectorAll('.modal.show,.modal.in,[role=dialog]')).find(seen);
    const b = m ? m.querySelector('[data-dismiss=modal],[data-bs-dismiss=modal],.close,.btn-close') : Array.from(document.querySelectorAll('button,a')).find((e) => seen(e) && /^(back|close)$/i.test(clean(e.innerText)));
    if (b) await press(b);
  }
  /** the panel's own filters: statuses that wait for the hospital, and departments */
  function filters() {
    const S = document.querySelector('#qpStatus') || selWith(/pending with hospital/i), D = selWith(/opd/i, /ipd/i);
    return { S, D, so: S ? Array.from(S.options).filter((o) => /hospital/i.test(o.text) && /pending/i.test(o.text)) : [], dp: D ? Array.from(D.options).filter((o) => /opd|ipd|day|dc/i.test(o.text)) : [null] };
  }
  async function search(F, o, d) {
    PJ.pick(F.S, o.value); if (d) PJ.pick(F.D, d.value);
    await PJ.sleep(120); await press(searchBtn());
    return PJ.waitIdle({ timeout: 90000, stop: () => st.stop });
  }
  const inList = async (tid) => (await tables()).some((t) => isList(t) && t.rows.some((r) => r.some((c) => clean(c) === tid)));
  /** bring the TID's row into the list: first its own status and department, then the others */
  async function findRow(k) {
    if (await inList(k.tid)) return true;
    const F = filters(); if (!F.S || !searchBtn()) return false;
    const opd = (d) => !d || /opd/i.test(d.text) === (k.dept === 'OPD'), own = (o) => clean(o.text) === clean(k.status), pairs = [];
    for (const o of F.so) for (const d of F.dp) pairs.push([o, d, (own(o) ? 2 : 0) + (opd(d) ? 1 : 0)]);
    for (const [o, d] of pairs.sort((a, b) => b[2] - a[2])) { if (st.stop) return false; await search(F, o, d); if (await inList(k.tid)) return true; }
    return false;
  }
  async function readAll() {
    const F = filters(), { S, so, dp } = F;
    if (!S || !searchBtn()) return say('Status ya Search button nahi mila. Portal ka page badla ho sakta hai.', 'bad');
    st.run = true; st.stop = false;
    const list = [], texts = []; let complete = !!so.length, last = '', n = 0, noText = 0;
    const known = new Set((await send({ type: 'assist:known' })).tids || []);
    for (const o of so) for (const d of dp) {
      if (st.stop) { complete = false; break; }
      say('Padh raha hoon ' + (++n) + '/' + so.length * dp.length + ': ' + clean(o.text) + (d ? ' · ' + clean(d.text) : ''));
      if ((await search(F, o, d)) !== 'idle') { complete = false; continue; }
      const t = (await tables()).filter((x) => isList(x)).sort((a, b) => b.seen - a.seen || b.rows.length - a.rows.length)[0];
      const rows = t ? QL.rowsFromList(t.heads, t.rows, { dept: d ? (/opd/i.test(d.text) ? 'OPD' : 'IPD') : '' }) : [];
      const sig = rows.map((r) => r.tid).join();
      if (!t && !/no\s*(data|record|result)/i.test(document.body.innerText)) complete = false;
      if (sig && sig === last) { complete = false; continue; } // the table did not change: an old answer
      last = sig; list.push(...rows);
      for (const r of rows) {
        if (st.stop) break;
        if (known.has(r.tid + '|' + r.qDate)) continue;
        say('Query ka text: ' + r.tid);
        if (!(await openRow(r.tid))) { noText++; continue; }
        const x = await takeTexts(r.tid); if (x.length) texts.push(...x); else noText++;
        await closeDetail(); await PJ.sleep(350);
      }
    }
    const res = await send({ type: 'queries:put', list, texts, complete });
    st.run = false;
    say(res.error || (list.length + ' query mili.' + (noText ? ' ' + noText + ' ka text nahi khula: us TID ko khud kholein, tool padh lega.' : '') + (complete ? '' : ' Kuch hissa nahi padha gaya, purani list rakhi hai.')), res.error || !complete ? 'warn' : 'ok');
    await load();
  }
  let lastText = '';
  async function watchDetail() { // the person opened a TID by hand: read its text
    if (st.run || document.hidden) return;
    if (KIND !== 'query') { // appeal pages: note the reject remark next to the TID
      const list = [];
      for (const t of await tables()) { const h = t.heads.map(hk), i = h.findIndex((x) => /^transactionid|^tid/.test(x)), j = h.findIndex((x) => /remark|reason/.test(x)); if (i >= 0 && j >= 0) for (const r of t.rows) if (/^\d{8,}$/.test(clean(r[i])) && clean(r[j])) list.push({ tid: clean(r[i]), remark: clean(r[j]) }); }
      const sg = JSON.stringify(list); if (list.length && sg !== lastText) { lastText = sg; const r = await send({ type: 'case:remark', kind: KIND, list }); if (r.n) await load(); }
      return;
    }
    const x = await takeTexts(); if (!x.length) return;
    const sig = JSON.stringify(x); if (sig === lastText) return; lastText = sig;
    await send({ type: 'queries:put', texts: x }); await load();
    const c = st.list.find((k) => k.tid === x[0].tid); if (c && !st.sel) { st.sel = c.id; paint(); }
  }

  /* ---------- filling ---------- */
  const mark = (e, c) => { if (!e) return; e.style.outline = '3px solid ' + c; e.style.outlineOffset = '2px'; };
  async function fill(id) {
    const k = st.list.find((x) => x.id === id); if (!k || st.run) return;
    st.run = true; st.stop = false; st.sel = id; st.filled = '';
    const end = (m, t) => { st.run = false; say(m, t); };
    if (k.stop) return end('Bill aur claim match nahi. Pehle use theek karein.', 'bad');
    const text = clean(st.edit[id] != null ? st.edit[id] : k.text);
    if (/\[[^\]]+\]/.test(text)) return end('Text mein abhi [khali jagah] hai. Pehle bharein.', 'bad');
    say('TID khol raha hoon…');
    if (KIND === 'query') { if ((await pageTid()) !== k.tid) { if (await findRow(k)) await openRow(k.tid); else return end('TID ' + k.tid + ' portal ki query list mein nahi mila. Ho sakta hai jawab ja chuka ho.', 'warn'); } }
    else {
      const b = tidBox();
      if (b && (clean(b.value) !== k.tid || !replyBox())) { PJ.typeInto(b, k.tid); const s = searchBtn(); if (s) { await press(s); await PJ.waitIdle({ timeout: 60000, stop: () => st.stop }); } }
      if (!replyBox()) { const l = rowLink(k.tid); if (l) { await press(l); await PJ.waitIdle({ timeout: 45000, stop: () => st.stop }); } }
    }
    const on = await pageTid();
    if (on !== k.tid) return end(on ? 'Page par doosra TID khula hai (' + on + '). ' + k.tid + ' ko khud kholein, phir "Form bharein" dabayein.' : 'TID ' + k.tid + ' ka form nahi khula. Use khud kholein, phir "Form bharein" dabayein.', 'bad');
    const box = replyBox(); if (!box) return end('Jawab likhne ka box nahi mila. Text copy karke khud chipka dein.', 'bad');
    if (box.maxLength > 0 && text.length > box.maxLength) return end('Portal sirf ' + box.maxLength + ' akshar leta hai, text ' + text.length + ' ka hai. Yahan chhota karein.', 'bad');
    PJ.typeInto(box, text); mark(box, '#17a2a2');
    const f = fileBoxes(box); let note = '';
    if (k.pdf) {
      if (!f.length) note = ' File ka box nahi mila: PDF khud lagayein.';
      else {
        const p = await send({ type: 'assist:pdf', id });
        if (!p || !p.b64) note = ' PDF nahi mili: One mein dobara banayein.';
        else {
          const bin = atob(p.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
          const dt = new DataTransfer(); dt.items.add(new File([u], p.name, { type: 'application/pdf' }));
          f[0].files = dt.files; f[0].dispatchEvent(new Event('input', { bubbles: true })); f[0].dispatchEvent(new Event('change', { bubbles: true }));
          mark(f[0], '#17a2a2'); if (f.length > 1) note = ' Page par ' + f.length + ' file box hain: dekh lein ki PDF sahi box mein lagi.';
          await PJ.sleep(200); if (!f[0].files.length) note = ' Portal ne PDF nahi li: khud lagayein.';
        }
      }
    } else note = ' PDF nahi jodi gayi.';
    const s = submitBtn(box); mark(s, '#f2b01e'); (s || box).scrollIntoView({ block: 'center' });
    st.filled = id; try { sessionStorage.setItem('pjFilled', JSON.stringify({ id, tid: k.tid, at: Date.now() })); } catch (e) { /* ignore */ }
    end('Form bhar gaya.' + note + ' Ek baar check karein, phir portal ka Submit aap dabayein.', note ? 'warn' : 'ok');
  }
  async function sent(id) {
    const k = st.list.find((x) => x.id === id); await send({ type: 'case:sent', id });
    try { sessionStorage.removeItem('pjFilled'); } catch (e) { /* ignore */ }
    st.filled = ''; st.sel = ''; st.undo = id; await load();
    const nx = st.auto && st.list.find((x) => x.ready);
    say((k ? k.tid : 'TID') + ' bheja hua mark ho gaya.' + (nx ? ' Agla khol raha hoon: ' + nx.tid : ''), 'ok');
    if (nx) { await PJ.sleep(1200); await closeDetail(); await PJ.sleep(400); fill(nx.id); }
  }
  // the person pressed the portal's Submit after we filled the form: wait for the portal's own success message
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button,input[type=button],input[type=submit]');
    if (!st.filled || !b || !/submit|send|reply|save/i.test(clean(b.innerText || b.value))) return;
    const id = st.filled, until = Date.now() + 30000;
    const t = setInterval(() => {
      if (Date.now() > until || st.filled !== id) return clearInterval(t);
      const d = Array.from(document.querySelectorAll('.swal2-popup,.sweet-alert,.swal-modal,.modal.show,.modal.in,.alert,.toast,.jconfirm,[role=alert],[role=dialog]')).filter(seen).map((x) => clean(x.innerText)).join(' ');
      if (/success/i.test(d) && !/unsuccess|not\s+success|fail|error/i.test(d)) { clearInterval(t); sent(id); }
    }, 400);
  }, true);

  /* ---------- panel ---------- */
  const host = document.createElement('div'); host.setAttribute('data-pj-rghs', 'assist');
  host.style.cssText = 'all:initial;display:block;position:fixed;right:14px;bottom:14px;z-index:2147483100;';
  const sh = host.attachShadow({ mode: 'open' });
  const CSS = `*{box-sizing:border-box;margin:0;padding:0}:host{--b:#1746a2;--b2:#0f2f73;--t:#0e7c7c;--tl:#dff3f1;--m:#f2b01e;--ml:#fff3d1;--r:#b3261e;--rl:#fde7e5;--ink:#14213d;--mut:#56637d;--ln:#d9e1ee;--bg:#fff;--soft:#f3f6fb}
@media (prefers-color-scheme:dark){:host{--b:#2f63cc;--t:#5fd0c8;--tl:#123b3f;--ml:#43350f;--r:#ffb4ab;--rl:#4b1f1c;--ink:#eaf0fb;--mut:#a7b4cc;--ln:#2b3a57;--bg:#111c33;--soft:#18253f}}
.p{width:372px;max-width:calc(100vw - 28px);max-height:min(640px,calc(100vh - 28px));display:flex;flex-direction:column;background:var(--bg);color:var(--ink);border:1px solid var(--ln);border-radius:14px;overflow:hidden;font:14px/1.45 Mukta,"Nirmala UI","Segoe UI",system-ui,sans-serif;box-shadow:0 12px 34px rgba(15,47,115,.28)}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}button:focus-visible,textarea:focus-visible{outline:3px solid var(--m);outline-offset:1px}
.h{display:flex;align-items:center;gap:9px;background:#0f2f73;color:#fff;padding:9px 12px}.h b{font-size:15px;font-weight:700}.h small{display:block;font-size:12px;color:#c9d8f7}.h>div{flex:1;min-width:0}.h button{width:32px;height:32px;border-radius:8px;font-size:18px}.h button:hover{background:#1746a2}
.s{padding:9px 12px;font-size:13px;background:var(--soft);border-bottom:1px solid var(--ln)}.s.ok{background:var(--tl)}.s.warn{background:var(--ml)}.s.bad{background:var(--rl);color:var(--r)}.s button{text-decoration:underline;font-weight:700;margin-left:6px}
.g{overflow:auto;flex:1;min-height:0}.k{display:block;width:100%;text-align:left;padding:9px 12px;border-bottom:1px solid var(--ln)}.k:hover{background:var(--soft)}.k.on{background:var(--soft);box-shadow:inset 4px 0 0 var(--b)}
.l1{display:flex;gap:8px;align-items:baseline}.l1 code{font:600 13px Consolas,"Roboto Mono",monospace}.l1 span{margin-left:auto;font-size:12.5px;font-weight:700;white-space:nowrap}.l2{font-size:12.5px;color:var(--mut);display:flex;gap:8px}.l2 i{font-style:normal;margin-left:auto;font-weight:700}.go{color:var(--t)}.no{color:var(--mut)}.late{color:var(--r)}
.f{padding:10px 12px;border-bottom:1px solid var(--ln);background:var(--soft)}textarea{width:100%;min-height:104px;font:13.5px/1.45 inherit;font-family:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--ln);border-radius:8px;padding:8px;resize:vertical}
.pdf{font-size:12.5px;margin:6px 0 9px;color:var(--mut)}.bt{display:flex;gap:7px;flex-wrap:wrap}.b{min-height:38px;padding:0 13px;border-radius:8px;border:1px solid var(--ln);background:var(--bg);font-weight:600}.b.x{background:#1746a2;border-color:#1746a2;color:#fff}.b.y{background:var(--m);border-color:var(--m);color:#2a1d00}.b:disabled{opacity:.5;cursor:default}
.t{display:flex;gap:7px;align-items:center;padding:9px 12px;border-top:1px solid var(--ln);flex-wrap:wrap}.t label{font-size:12.5px;display:flex;gap:6px;align-items:center;margin-left:auto}.e{padding:18px 14px;color:var(--mut);font-size:13.5px}
.pill{display:flex;gap:8px;align-items:center;background:#0f2f73;color:#fff;border-radius:12px;padding:10px 14px;font:600 14px Mukta,"Segoe UI",sans-serif;box-shadow:0 8px 24px rgba(15,47,115,.35)}.pill em{font-style:normal;background:var(--m);color:#2a1d00;border-radius:6px;padding:0 7px}`;
  function say(m, tone) { st.msg = m; st.tone = tone || ''; paint(); }
  const leftTxt = (n) => (n == null ? '' : n < 0 ? -n + ' din late' : n === 0 ? 'aaj aakhri din' : n + ' din baaki');
  function paint() {
    if (!host.isConnected) document.documentElement.appendChild(host);
    if (!st.open) { sh.innerHTML = '<style>' + CSS + '</style><button class="pill" data-a="open">' + esc(TITLE) + ' <em>' + st.list.length + '</em></button>'; return; }
    const top = sh.querySelector('.g') ? sh.querySelector('.g').scrollTop : 0, act = sh.activeElement && sh.activeElement.tagName === 'TEXTAREA' ? sh.activeElement.selectionStart : null;
    const rows = st.list.map((k) => {
      const on = k.id === st.sel, t = st.edit[k.id] != null ? st.edit[k.id] : k.text;
      return '<button class="k' + (on ? ' on' : '') + '" data-a="sel" data-id="' + k.id + '"><div class="l1"><code>' + esc(k.tid) + '</code><span class="' + (k.left != null && k.left < 0 ? 'late' : '') + '">' + leftTxt(k.left) + '</span></div><div class="l2"><span>' + esc(k.name || '') + ' · ₹' + inr(k.amount) + (k.round > 1 ? ' · round ' + k.round : '') + '</span><i class="' + (k.ready ? 'go' : 'no') + '">' + (k.ready ? 'Taiyar' : esc(k.why)) + '</i></div></button>' +
        (on ? '<div class="f"><textarea data-id="' + k.id + '" aria-label="Jawab">' + esc(t) + '</textarea><p class="pdf">' + (k.pdf ? 'PDF: ' + esc(k.pdf.name) + ' (' + (k.pdf.size > 1048576 ? (k.pdf.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(k.pdf.size / 1024)) + ' KB') + ')' : 'PDF abhi nahi bani') + '</p><div class="bt">' +
          (st.filled === k.id ? '<button class="b y" data-a="sent" data-id="' + k.id + '">Submit ho gaya</button>' : '<button class="b x" data-a="fill" data-id="' + k.id + '"' + (st.run || k.stop ? ' disabled' : '') + '>Form bharein</button>') +
          '<button class="b" data-a="one" data-id="' + k.id + '">One mein kholein</button><button class="b" data-a="copy" data-id="' + k.id + '">Text copy</button></div></div>' : '');
    }).join('');
    const n = st.list.filter((k) => k.ready).length;
    sh.innerHTML = '<style>' + CSS + '</style><section class="p" aria-label="PJ RGHS One"><div class="h">' + PJ.logoSVG(28) + '<div><b>' + esc(TITLE) + '</b><small>' + st.list.length + ' baaki · ' + n + ' taiyar</small></div><button data-a="close" title="Chhota karein" aria-label="Chhota karein">–</button></div>' +
      (st.msg ? '<div class="s ' + st.tone + '" role="status">' + esc(st.msg) + (st.undo && st.tone === 'ok' ? '<button data-a="undo">Wapas lein</button>' : '') + '</div>' : '') +
      '<div class="g">' + (rows || '<p class="e">' + (KIND === 'query' ? 'Koi query baaki nahi dikhi. "Sab query padhein" dabayein, tool list khud padh lega.' : 'Is page ke liye koi appeal baaki nahi. Naye reject TID Transaction ID Tracker kholne par apne aap aate hain.') + '</p>') + '</div>' +
      '<div class="t">' + (KIND === 'query' ? '<button class="b x" data-a="' + (st.run ? 'stop' : 'read') + '">' + (st.run ? 'Rokein' : 'Sab query padhein') + '</button>' : '') + '<button class="b" data-a="one">PJ RGHS One</button><label><input type="checkbox" data-a="auto"' + (st.auto ? ' checked' : '') + '> Submit ke baad agla kholein</label></div></section>';
    sh.querySelector('.g').scrollTop = top;
    if (act != null) { const x = sh.querySelector('textarea'); if (x) { x.focus(); x.setSelectionRange(act, act); } }
  }
  sh.addEventListener('input', (e) => { if (e.target.tagName === 'TEXTAREA') st.edit[e.target.dataset.id] = e.target.value; });
  sh.addEventListener('change', (e) => { if (e.target.dataset.a === 'auto') st.auto = e.target.checked; if (e.target.tagName === 'TEXTAREA') { const k = st.list.find((x) => x.id === e.target.dataset.id); if (k) send({ type: 'case:patch', id: k.id, facts: k.id.indexOf('query') === 0 ? { text: e.target.value } : { short: e.target.value } }).then(load); } });
  sh.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, id = b.dataset.id;
    if (a === 'open' || a === 'close') { st.open = a === 'open'; paint(); }
    else if (a === 'sel') { st.sel = st.sel === id ? '' : id; paint(); }
    else if (a === 'fill') fill(id);
    else if (a === 'sent') sent(id);
    else if (a === 'undo') send({ type: 'case:unsent', id: st.undo }).then(() => { st.undo = ''; say('Wapas "baaki" mein rakh diya.'); load(); });
    else if (a === 'one') send({ type: 'open:one', hash: id ? 'case/' + id : KIND === 'query' ? 'query' : 'appeal' });
    else if (a === 'copy') { const k = st.list.find((x) => x.id === id); PJ.copy(st.edit[id] != null ? st.edit[id] : k.text); say('Text copy ho gaya.', 'ok'); }
    else if (a === 'read') readAll();
    else if (a === 'stop') { st.stop = true; say('Rok raha hoon…'); }
  });
  async function load() { const r = await send({ type: 'assist:list', kind: KIND }); if (r.error) return say(r.error, 'bad'); st.list = r.list || []; st.at = r.queriesAt; if (st.sel && !st.list.some((k) => k.id === st.sel)) st.sel = ''; paint(); }

  /** PJ RGHS One asked to fill this case: find its row, then fill the form */
  async function openCase(id) {
    if (st.run) return say('Abhi list padh raha hoon. Khatam hone par TID chun kar "Form bharein" dabayein.', 'warn');
    await load(); const k = st.list.find((x) => x.id === id); if (!k) return say('Ye TID baaki list mein nahi hai.', 'warn');
    st.open = true; st.sel = id; paint(); if (!k.ready) return say('Abhi taiyar nahi: ' + k.why, 'warn');
    await fill(id);
  }
  chrome.runtime.onMessage.addListener((m, f, reply) => { if (m && m.type === 'PJ_ASSIST_CASE') { reply({ ok: true }); openCase(m.id); } });

  (async () => {
    await load();
    const want = /pjcase=([\w:]+)/.exec(location.hash);
    let was = null; try { was = JSON.parse(sessionStorage.getItem('pjFilled') || 'null'); } catch (e) { /* ignore */ }
    if (was && Date.now() - was.at < 300000 && st.list.some((k) => k.id === was.id)) { st.sel = was.id; st.filled = was.id; say('TID ' + was.tid + ' portal par submit ho gaya? Haan to "Submit ho gaya" dabayein.', 'warn'); }
    else if (want && st.list.some((k) => k.id === want[1])) { await PJ.waitIdle({ timeout: 30000 }); await openCase(want[1]); }
    else if (KIND === 'query' && Date.now() - st.at > 3600000) say(st.at ? 'Query list ' + Math.round((Date.now() - st.at) / 3600000) + ' ghante purani hai. "Sab query padhein" dabayein.' : 'Pehli baar: "Sab query padhein" dabayein.', 'warn');
    setInterval(watchDetail, 2500);
    chrome.storage.onChanged.addListener((c) => { if (!st.run && (c.cases || c.queries)) load(); });
  })();
})();
