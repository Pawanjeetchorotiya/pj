/* PJ RGHS One - the desk: today's work, query replies, appeals, documents, payments, notifications, settings.
   Same page in the Chrome extension (data comes from the portal by itself) and on the phone / web (backup file or typed in). */
(function () {
  'use strict';
  const PJ = self.PJ, AU = self.PJAuto, QL = self.PJQuery, DS = self.DailySheet, KV = self.PJKV, GD = self.PJGuide;
  const EXT = KV.IS_EXT, $ = (id) => document.getElementById(id), main = $('main');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rs = (n) => '₹' + AU.inr(n), W = (n, a) => n + ' ' + a;
  if (self.pdfjsLib) self.pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
  const I = (d) => '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const IC = { kaam: I('<path d="M4 6h10M4 12h16M4 18h8"/><path d="m16 5 1.8 1.8L21 3.5"/>'), query: I('<path d="M20 15a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z"/><path d="M9 9h7M9 12.500h4"/>'), appeal: I('<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.500h4.500M12 8v4.500l3 2"/>'),
    paise: I('<path d="M7 4h11M7 8.500h11M15 20 7.5 13H10a4.5 4.5 0 0 0 0-9"/>'), sheet: I('<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 9.500h16M4 15h16M10 4v16"/>'), suchna: I('<path d="M6 9.500a6 6 0 0 1 12 0c0 5 2 6.5 2 6.500H4s2-1.5 2-6.500M10 19.500a2.2 2.2 0 0 0 4 0"/>'),
    guide: I('<path d="M12 6.500C10 5 7 4.5 4 5v13.500c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.500V5c-3-.5-6 0-8 1.500zM12 6.500V20"/>'), settings: I('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'), aur: I('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'),
    yes: '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect width="20" height="20" rx="5" fill="#1b7a3d"/><path d="m5.5 10.5 3 3 6-7" fill="none" stroke="#fff" stroke-width="2"/></svg>', no: '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect x="1" y="1" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 2.5"/></svg>', x: I('<path d="m7 7 10 10M17 7 7 17"/>') };
  const NAV = [['kaam', 'Aaj ka kaam'], ['query', 'Query'], ['appeal', 'Appeal'], ['paise', 'Paise'], ['sheet', 'Daily sheet', 1], 0, ['suchna', 'Suchna', 1], ['guide', 'Portal guide', 1], ['settings', 'Settings', 1], ['aur', 'Aur', 2]];
  const KIND = { query: 'Query', rejected: 'Reject', less: 'Kam paise', follow: 'Status dekhein', upload: 'Upload' };

  /* ---------- data ---------- */
  let demo = null, core, S = null, IDX = {}, view = 'kaam', filt = { kaam: 'all', query: 'todo', appeal: 'todo' }, cur = null, parts = [], out = null, busy = '';
  const mem = { p: {}, o: {}, parts: async (i) => mem.p[i] || [], setParts: async (i, l) => { mem.p[i] = l; }, out: async (i) => mem.o[i], setOut: async (i, v) => { if (v) mem.o[i] = v; else delete mem.o[i]; }, index: async () => mem.p };
  const Docs = () => (demo ? mem : self.PJDocs);
  const io = {
    get: async (k) => { if (demo) return k === null ? demo : { [k]: demo[k] }; return k === null ? KV.getAll() : { [k]: await KV.get(k) }; },
    set: async (o) => { for (const k of Object.keys(o)) { if (demo) demo[k] = JSON.parse(JSON.stringify(o[k])); else await KV.set(k, o[k]); } }
  };
  core = self.PJCore.makeCore(io);
  const act = (type, m) => (EXT && !demo ? new Promise((r) => chrome.runtime.sendMessage(Object.assign({ type }, m), (x) => r(chrome.runtime.lastError ? { error: chrome.runtime.lastError.message } : x || {}))) : core.act[type](m || {}));
  async function load() { S = await core.state(); IDX = await Docs().index(); }
  let tt = 0; function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 3600); }
  const go = (h) => { if (location.hash === '#' + h) route(); else location.hash = h; };
  const empty = () => !Object.keys(S.records).length && !Object.keys(S.cases).length && !Object.keys(S.payments).length;

  /* ---------- small pieces ---------- */
  const leftTxt = (n) => (n == null ? '' : n < 0 ? -n + ' din late' : n === 0 ? 'Aaj aakhri din' : n + ' din baaki');
  const leftCls = (t) => (t.left == null || t.kind === 'follow' ? '' : t.left < 0 ? ' late' : t.left <= (t.kind === 'query' ? AU.rulesOf(S.rules).queryWarn : 2) ? ' soon' : '');
  function strip(t, big) {
    if (t.left == null || !t.total || t.total > 31) return '';
    const used = Math.min(t.total, Math.max(0, t.total - t.left)); let h = '';
    for (let i = 0; i < t.total; i++) h += '<i class="' + (i < used ? 'u' : i >= t.total - Math.min(3, Math.floor(t.total / 2)) ? 'w' : '') + '"></i>';
    return '<div class="days' + (big ? ' big' : '') + (t.left < 0 ? ' late' : '') + '" role="img" aria-label="' + t.total + ' din mein se ' + used + ' nikal gaye">' + h + '</div>';
  }
  function readyTag(k) {
    if (k.state === 'sent') return '<span class="tag">Bheja</span>'; if (k.state === 'review') return '<span class="tag">RGHS dekh raha hai</span>'; if (k.state === 'won') return '<span class="tag ok">Mil gaya</span>'; if (k.state === 'lost') return '<span class="tag bad">Band</span>'; if (k.state === 'info') return '<span class="tag">Sirf jaankari</span>';
    const d = core.draft(S, k, IDX[k.id] || []);
    return d.stop ? '<span class="tag bad">Bill theek karein</span>' : d.ready ? '<span class="tag ok">Taiyar</span>' : '<span class="tag">' + (d.need.every((n) => n.ok) && (IDX[k.id] || []).length ? 'Text bharna baaki' : 'Document baaki') + '</span>';
  }
  const taskOf = (k) => { const t = AU.tasks(S).find((x) => x.id === k.id); return t || { kind: k.kind, left: null, total: 0, amount: k.kind === 'less' ? k.less : k.amount }; };
  function row(t) {
    const k = S.cases[t.id], on = cur && cur.id === t.id, href = k ? 'case/' + t.id : 'tid/' + t.tid;
    return '<a class="row' + (on ? ' on' : '') + '" href="#' + esc(href) + '"' + (on ? ' aria-current="true"' : '') + '><div class="a"><b>' + esc(t.name || 'Naam nahi') + '</b><span>' + rs(t.amount) + '</span></div>' +
      '<div class="m"><code>' + esc(t.tid) + '</code><span class="due' + leftCls(t) + '">' + leftTxt(t.left) + '</span></div>' +
      '<div class="m" style="margin-top:5px"><span class="tag">' + KIND[t.kind] + (t.round > 1 ? ' · round ' + t.round : '') + '</span>' + (k ? readyTag(k) : '<span class="tag">72 ghante ka niyam</span>') + '</div>' + strip(t) + '</a>';
  }
  const rowOf = (k) => { const t = taskOf(k); return row(Object.assign({ id: k.id, tid: k.tid, name: k.name, round: k.round }, t)); };

  /* ---------- list pages ---------- */
  function moneyLine() {
    const m = AU.summary(S), all = Object.values(S.cases), sum = (f, v) => all.filter(f).reduce((a, k) => a + (Number(v(k)) || 0), 0);
    const seg = [['query', 'Query', 'query', sum((k) => k.kind === 'query' && k.state === 'todo', (k) => k.amount), m.queries], ['rejected', 'Reject, appeal baaki', 'appeal', sum((k) => k.kind === 'rejected' && k.state === 'todo', (k) => k.amount), all.filter((k) => k.kind === 'rejected' && k.state === 'todo').length],
      ['less', 'Kam paise mile', 'appeal', sum((k) => k.kind === 'less' && k.state === 'todo', (k) => k.less), all.filter((k) => k.kind === 'less' && k.state === 'todo').length], ['wait', 'Appeal bheji, jawab baaki', 'appeal', m.waitingAmt, m.waiting], ['won', 'Appeal se mil gaya', 'appeal', m.wonAmt, m.won]].filter((x) => x[4]);
    const stuck = seg.filter((x) => x[0] !== 'won').reduce((a, x) => a + x[3], 0), n = seg.filter((x) => x[0] !== 'won').reduce((a, x) => a + x[4], 0), tot = seg.reduce((a, x) => a + x[3], 0) || 1;
    const h = n ? n + ' claim mein <b>' + rs(stuck) + '</b> atke hain' : 'Koi claim atka nahi hai';
    const p = [m.late ? m.late + ' ki date nikal gayi.' : '', m.urgent - m.late > 0 ? (m.urgent - m.late) + ' ki date 3 din ke andar hai.' : '', m.uploads ? m.uploads + ' TID ka claim upload karna baaki hai.' : ''].filter(Boolean).join(' ') || 'Aaj kisi ki date paas nahi hai.';
    return '<div class="stuck"><h2>' + h + '</h2><p>' + p + '</p>' + (seg.length ? '<div class="bar" aria-hidden="true">' + seg.map((x) => '<i class="c-' + x[0] + '" style="flex:' + Math.max(x[3] / tot, 0.015) + '"></i>').join('') + '</div><div class="leg">' + seg.map((x) => '<a href="#' + x[2] + '"><i class="c-' + x[0] + '"></i><span>' + x[1] + '</span> <b>' + rs(x[3]) + '</b></a>').join('') + '</div>' : '') + '</div>';
  }
  function listHTML() {
    const cs = Object.values(S.cases); let chips, items, f = filt[view];
    if (view === 'kaam') {
      const T = AU.tasks(S), is = { all: () => true, query: (t) => t.kind === 'query', appeal: (t) => /rejected|less|follow/.test(t.kind), upload: (t) => t.kind === 'upload' };
      chips = [['all', 'Sab'], ['query', 'Query'], ['appeal', 'Appeal'], ['upload', 'Upload']].map((c) => [c[0], c[1], T.filter(is[c[0]]).length]); items = T.filter(is[f]).map(row);
    } else {
      const mine = cs.filter((k) => (view === 'query' ? k.kind === 'query' : k.kind !== 'query')), is = { todo: (k) => k.state === 'todo', sent: (k) => k.state === 'sent' || k.state === 'review', done: (k) => /won|lost|info/.test(k.state) }, T = AU.tasks(S), pos = (k) => { const i = T.findIndex((t) => t.id === k.id); return i < 0 ? 9999 : i; };
      chips = [['todo', 'Baaki'], ['sent', 'Bheja'], ['done', 'Khatam']].map((c) => [c[0], c[1], mine.filter(is[c[0]]).length]); items = mine.filter(is[f]).sort((a, b) => pos(a) - pos(b) || String(b.openedAt).localeCompare(String(a.openedAt))).map(rowOf);
    }
    const none = view === 'query' && f === 'todo' ? ['Koi query baaki nahi', EXT ? 'Portal ka Claim Query Panel kholein aur "Sab query padhein" dabayein. Naye sawal yahan jawab ke saath aa jayenge.' : 'PC wale extension ki backup file kholein, ya query khud likhein.'] : view === 'appeal' && f === 'todo' ? ['Koi appeal baaki nahi', 'Reject ya kam paise wala TID milte hi uski appeal ka draft yahan ban jata hai.'] : ['Yahan abhi kuch nahi', 'Is list mein koi TID nahi hai.'];
    return '<div class="chips" role="group" aria-label="Filter">' + chips.map((c) => '<button data-a="filt" data-v="' + c[0] + '" aria-pressed="' + (c[0] === f) + '">' + c[1] + ' ' + c[2] + '</button>').join('') + '</div>' +
      '<div class="chips" style="gap:9px;padding:10px 14px"><button class="btn sm pc" data-a="folder">Scan folder jodein</button><button class="btn sm" data-a="new">Naya case</button>' + (items.length ? '<button class="btn sm" data-a="share">WhatsApp list</button>' : '') + '</div>' +
      (items.length ? items.join('') : '<div class="empty"><h3>' + none[0] + '</h3><p>' + none[1] + '</p>' + (view === 'query' && f === 'todo' ? '<div class="bt">' + portalBtn('hosQueryPanel', 'Query Panel kholein', 'btn p') + '</div>' : '') + '</div>');
  }
  function portalBtn(page, text, cls, hash) { return '<a class="' + (cls || 'btn') + '" data-a="portal" target="_blank" rel="noopener" href="' + esc(GD.PORTAL + page + (hash || '')) + '">' + text + '</a>'; }

  /* ---------- one case ---------- */
  const DOCSEL = (t) => Object.keys(AU.DOCS).map((d) => '<option value="' + d + '"' + (d === t ? ' selected' : '') + '>' + AU.DOCS[d] + '</option>').join('');
  const quote = (t) => esc(t).replace(/\[[^\]]+\]/g, (m) => '<mark style="background:var(--musb);color:var(--musx);border-radius:4px;padding:0 3px">' + m + '</mark>');
  function needHTML(d) { return d.need.filter((n) => n.docs.length < 9).map((n) => { const names = n.any ? n.docs.map((x) => AU.DOCS[x]).join(' ya ') : n.docs.map((x) => AU.DOCS[x]).join(' + '); return '<li>' + (n.ok ? IC.yes : IC.no) + '<span>' + esc(names) + (n.alt && n.alt.length ? ' (ya ' + n.alt.map((x) => AU.DOCS[x]).join(', ') + ')' : '') + '</span></li>'; }).join(''); }
  function filesHTML() {
    return '<div class="files">' + parts.map((p, i) => '<div class="fl"><span>' + esc(p.name) + '<small>' + (p.size > 1048576 ? (p.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(p.size / 1024)) + ' KB') + '</small></span><select data-a="ptype" data-i="' + i + '" aria-label="' + esc(p.name) + ' kaunsa document hai">' + DOCSEL(p.type) + '</select><button class="x" data-a="pdel" data-i="' + i + '" aria-label="' + esc(p.name) + ' hatayein" title="Hatayein">' + IC.x + '</button></div>').join('') +
      '<div class="drop" id="drop"><button class="btn sm" data-a="add">Document jodein</button><span>PDF ya photo. Yahan drag bhi kar sakte hain.</span></div></div>';
  }
  function checkHTML(k) {
    const h = S.hospedia[k.tid]; if (!h) return '<div class="note warn">Hospital software ka bill is TID ke liye nahi mila. ' + (EXT ? 'Us din ki report hospital software mein kholein, bill apne aap save ho jayega.' : '') + '</div>';
    const d = Math.round((k.amount - h.total) * 100) / 100, bad = Math.abs(d) > 0.009 || (h.dupItems || []).length || h.consults > 1;
    return '<div class="note ' + (bad ? 'bad' : 'ok') + '">' + (Math.abs(d) > 0.009 ? 'Claim ' + rs(k.amount) + ' hai, hospital bill ' + rs(h.total) + '. ' + rs(Math.abs(d)) + ' ka farak. Pehle ise theek karein.' : 'Hospital bill ' + rs(h.total) + ' aur claim barabar hain.') + (h.consults > 1 ? ' Is TID mein ' + h.consults + ' consultation hain.' : '') + ((h.dupItems || []).length ? ' Do baar: ' + esc(h.dupItems.join(', ')) + '.' : '') + '</div>' +
      ((h.lines || []).length ? '<details><summary>Bill ke item (' + h.lines.length + ')</summary><div><div class="tb"><table>' + h.lines.map((l) => '<tr><td>' + esc(l.i) + '</td><td class="n">' + rs(l.a) + '</td></tr>').join('') + '</table></div></div></details>' : '');
  }
  const field = (key, label, hint, area) => '<label class="f" style="margin-bottom:12px">' + label + (hint ? '<small>' + hint + '</small>' : '') + (area ? '<textarea data-f="' + key + '" style="min-height:76px">' : '<input type="text" data-f="' + key + '" value="' + esc(cur.facts[key] || '') + '">') + (area ? esc(cur.facts[key] || '') + '</textarea>' : '') + '</label>';
  function caseHTML() {
    const k = cur, t = taskOf(k), d = core.draft(S, k, parts), q = S.queries[k.tid], isQ = k.kind === 'query', due = AU.dueOf(k, S.rules), open = k.state === 'todo';
    let h = '<button class="btn sm back" data-a="back">Wapas list par</button><h2>' + esc(k.name || 'Naam nahi') + '</h2><div class="sub"><code>' + esc(k.tid) + '</code><button class="lnk" data-a="copy" data-t="' + esc(k.tid) + '">TID copy</button><span>' + esc(k.dept || '') + '</span><b>' + rs(t.amount) + '</b>' + (k.round > 1 ? '<span class="tag">Round ' + k.round + '</span>' : '') + (open ? '' : readyTag(k)) + '</div>' +
      (due && open ? strip(t, true) + '<div class="due' + leftCls(t) + '" style="font-weight:600">' + leftTxt(t.left) + ' <span style="font-weight:400">(aakhri din ' + AU.dmy(due) + ')</span></div>' : '');
    if (k.kind === 'less') h += '<section class="blk"><h3>Kitne kam mile</h3><p>Claim ' + rs(k.amount) + ', approve ' + rs(k.approved) + '. <b>' + rs(k.less) + ' kam.</b></p>' + (k.state === 'info' ? '<div class="note warn">Portal par ye appeal sirf IPD / Day Care ke liye hai, isliye OPD ka TID sirf jaankari ke liye hai.</div>' : '') + '</section>';
    if (isQ) { const x = (q && q.texts) || [], last = x[x.length - 1]; h += '<section class="blk"><h3>RGHS ne kya poocha</h3>' + (last ? '<div class="say">' + esc(last.text) + '<small>' + [AU.dmy(last.date), last.by, q.status].filter(Boolean).map(esc).join(' · ') + '</small></div>' : '<div class="note warn">Query ka text abhi nahi padha gaya. Portal ke Query Panel mein ye TID kholein.</div>') + (x.length > 1 ? '<details><summary>Purani query (' + (x.length - 1) + ')</summary><div>' + x.slice(0, -1).reverse().map((y) => '<p>' + AU.dmy(y.date) + ': ' + esc(y.text) + '</p>').join('') + '</div></details>' : '') + '</section>'; }
    else if (k.kind === 'rejected') h += '<section class="blk"><h3>Reject kyon hua</h3>' + field('remark', 'Portal par likha remark', 'Jaisa portal par hai waisa hi likhein. Letter isi se banta hai.').replace('value=""', 'value="' + esc(k.remark || '') + '"') + '<label class="f">Kaaran<select data-f="reasonKey"><option value="">Remark se apne aap: ' + esc(AU.reasonOf(k.facts.remark || k.remark, '').label) + '</option>' + AU.REASONS.map((r) => '<option value="' + r.key + '"' + (k.facts.reasonKey === r.key ? ' selected' : '') + '>' + esc(r.label) + '</option>').join('') + '</select></label></section>';
    h += '<section class="blk"><h3>Bill check</h3>' + checkHTML(k) + '</section>';
    h += '<section class="blk"><h3>Document <small>Ye chahiye:</small></h3><ul class="need" data-live="need">' + needHTML(d) + '</ul>' + filesHTML() + '</section>';
    if (isQ) {
      const kk = new Set(d.kinds.map((x) => x.key)); let ask = '';
      if (kk.has('rx')) ask += field('complaints', 'Chief complaints aur kitne din se', 'Parchi dekh kar English mein. Jaise: knee pain since 15 days');
      if (kk.has('justify')) ask += field('reason', 'Doctor ka clinical reason', 'Treating doctor se poochh kar, English mein', 1);
      if (kk.has('sign')) ask += '<label class="ck"><input type="checkbox" data-f="signChecked"' + (k.facts.signChecked ? ' checked' : '') + '> File par doctor ke sign aur seal dekh liye</label>';
      h += '<section class="blk"><h3>Jawab <small>English mein, portal ke liye</small></h3>' + ask + '<textarea data-f="text" id="text" aria-label="Portal ka jawab">' + esc(d.text) + '</textarea><div data-live="blank"></div></section>';
    } else {
      h += '<section class="blk"><h3>Appeal ka letter</h3>' + (d.reason.ask ? field('reason', esc(d.reason.ask), 'Sach likhein, English mein. Letter mein yahi jayega.', 1) : '') + '<div data-live="advice"></div><label class="f">Portal ka remark box<textarea data-f="short" id="short">' + esc(d.short) + '</textarea></label><details' + (d.blanks.length ? '' : ' open') + ' style="margin-top:12px"><summary>Poora letter (PDF ka pehla page)</summary><div><textarea class="tall" data-f="letter" id="letter" aria-label="Appeal letter">' + esc(d.letter) + '</textarea></div></details><div data-live="blank"></div></section>';
      if (k.round > 1 || (k.sentAt || []).length) h += '<section class="blk"><h3>Ab tak</h3><ul class="hist">' + (k.sentAt || []).map((x, i) => '<li>Appeal ' + (i + 1) + ' bheji: ' + AU.dmy(x) + '</li>').join('') + (k.state === 'won' ? '<li>' + rs(k.got) + ' mile</li>' : k.state === 'todo' ? '<li>Round ' + k.round + ' ka draft abhi khula hai</li>' : '') + '</ul></section>';
    }
    return h + '<div class="foot" data-live="foot"></div>';
  }
  function footHTML(k, d) {
    const isQ = k.kind === 'query', page = AU.PAGE[k.kind];
    if (k.state === 'sent' || k.state === 'review') return '<p><b>' + (isQ ? 'Jawab bhej diya' : 'Appeal bhej di') + '</b>' + AU.dmy((k.sentAt || []).slice(-1)[0]) + '</p>' + (isQ ? '' : '<button class="btn" data-a="next">Phir reject hua</button><button class="btn" data-a="won">Paise mil gaye</button>') + '<button class="btn" data-a="unsent">Galti se dabaya</button>';
    if (k.state === 'won' || k.state === 'lost') return '<p><b>' + (k.state === 'won' ? 'Ye case poora hua' : 'Ye case band hai') + '</b></p><button class="btn" data-a="reopen">Dobara kholein</button>';
    if (k.state === 'info') return '<p>Is TID par portal mein appeal ka page nahi hai.</p>';
    const st = busy ? [busy, ''] : d.stop ? ['Ruk jaiye', 'Bill aur claim pehle theek karein.'] : !d.ready ? ['Abhi taiyar nahi', !parts.length || !d.need.every((n) => n.ok) ? 'Upar wale document jodein.' : 'Peeli jagah bharein.'] : out ? ['Taiyar', out.pages + ' page, ' + (out.size > 1048576 ? (out.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(out.size / 1024)) + ' KB') + ' PDF ban gayi.'] : ['Taiyar', 'PDF ban rahi hai.'];
    const ok = d.ready && out && !busy;
    return '<p role="status"><b>' + st[0] + '</b> ' + st[1] + '</p>' + (ok ? '<button class="btn" data-a="pdf">PDF save</button>' : '') + (EXT ? '' : '<button class="btn" data-a="copytext">Text copy</button>') +
      (ok || !EXT ? portalBtn(page, EXT ? 'Portal mein bharein' : 'Portal kholein', 'btn p' + (ok ? '' : ' off'), '#pjcase=' + k.id) : '<button class="btn p" disabled>Portal mein bharein</button>') + '<button class="btn' + (ok ? ' y' : '') + '" data-a="sent">Bhej diya</button>';
  }
  /** update the parts that depend on the text without touching the box the person is typing in */
  function live() {
    if (!cur) return; const box = main.querySelector('.case'); if (!box) return;
    const d = core.draft(S, cur, parts), L = (n) => box.querySelector('[data-live=' + n + ']');
    const put = (id, v) => { const e = $(id); if (e && e !== document.activeElement && e.value !== v) e.value = v; };
    if (cur.kind === 'query') put('text', d.text); else { put('short', d.short); put('letter', d.letter); }
    L('need').innerHTML = needHTML(d);
    const ed = cur.kind === 'query' ? cur.facts.text : cur.facts.letter || cur.facts.short;
    L('blank').innerHTML = (d.blanks.length ? '<div class="note warn"><b>Ye bharna baaki hai</b><br>' + d.blanks.map(quote).join('<br>') + '</div>' : '') + (ed ? '<button class="lnk" data-a="auto">Apna badlav hatayein, auto text wapas layein</button>' : '');
    if (L('advice')) L('advice').innerHTML = d.advice ? '<div class="note ' + (d.stop ? 'bad' : 'warn') + '" style="margin:0 0 12px">' + esc(d.advice) + '</div>' : '';
    L('foot').innerHTML = footHTML(cur, d);
    const r = main.querySelector('.row.on'); if (r) { const x = document.createElement('div'); x.innerHTML = rowOf(cur); const n = x.firstChild; r.replaceWith(n); }
    plan(d);
  }
  const sigOf = (d) => JSON.stringify([cur.kind === 'query' ? '' : d.letter, parts.map((p) => p.id + p.type), AU.rulesOf(S.rules).maxPdfMB]);
  let bt = 0;
  function plan(d) { // the PDF is made by itself as soon as the case is ready
    clearTimeout(bt); const sig = sigOf(d);
    if (out && (!d.ready || out.sig !== sig)) { out = null; Docs().setOut(cur.id, null); }
    if (!d.ready || out || busy || cur.state !== 'todo') return;
    bt = setTimeout(async () => {
      const k = cur; busy = 'PDF ban rahi hai'; paintFoot();
      try {
        const r = await self.PJDocs.build({ letter: k.kind === 'query' ? '' : d.letter, parts, maxMB: AU.rulesOf(S.rules).maxPdfMB, title: k.tid });
        const v = { name: k.tid + (k.kind === 'query' ? '_reply.pdf' : '_appeal_' + k.round + '.pdf'), bytes: r.bytes, size: r.size, pages: r.pages, sig, at: Date.now() };
        await Docs().setOut(k.id, v); if (cur && cur.id === k.id) out = v;
      } catch (e) { toast(e.message); }
      busy = ''; if (cur && cur.id === k.id) { paintFoot(); if (!out) return; }
    }, 500);
  }
  function paintFoot() { const f = main.querySelector('[data-live=foot]'); if (f && cur) f.innerHTML = footHTML(cur, core.draft(S, cur, parts)); }

  /* ---------- other pages ---------- */
  const PAGES = {
    paise() {
      const all = {}; const add = (m, k, v) => { (all[m] = all[m] || { claim: 0, n: 0, paid: 0, pn: 0, tds: 0, less: 0 })[k] += Number(v) || 0; };
      for (const r of Object.values(S.records)) if (r.amount > 0) { const m = DS.monthOf(r.created || DS.tidDate(r.tid)); add(m, 'claim', r.amount); add(m, 'n', 1); }
      let less = 0; for (const tid of Object.keys(S.payments)) { const f = DS.paymentFields(S.payments[tid]), m = DS.monthOf(DS.tidDate(tid)); if (!f.isPaid) continue; add(m, 'paid', f.paid); add(m, 'pn', 1); add(m, 'tds', f.tds); const c = f.claim || (S.records[tid] || {}).amount || 0; if (c && f.approved && c > f.approved) { add(m, 'less', c - f.approved); less += c - f.approved; } }
      const ms = Object.keys(all).sort().reverse(), T = ms.reduce((a, m) => { for (const k of Object.keys(all[m])) a[k] = (a[k] || 0) + all[m][k]; return a; }, {});
      return '<div class="stuck"><h2>' + (T.paid ? '<b>' + rs(T.paid) + '</b> bank mein aa chuke hain' : 'Abhi payment ka data nahi hai') + '</h2><p>' + (T.paid ? T.pn + ' TID ka payment mila. ' + (less ? rs(less) + ' kam mile.' : 'Kisi mein kami nahi.') : EXT ? 'Portal ka Payment Tracker ek baar kholein, sab apne aap save ho jayega.' : 'PC ki backup file kholein, ya Payment report mein Excel import karein.') + '</p></div><div class="pad"><div class="bt" style="margin-bottom:20px"><a class="btn p" href="app/payments.html">UTR ke saath poori report</a>' + portalBtn('tmsPaymentTrack', 'Payment Tracker kholein') + '</div>' +
        (ms.length ? '<h2>TID ke mahine ke hisab se</h2><div class="tb"><table><thead><tr><th>Mahina</th><th class="n">Claim</th><th class="n">Mila</th><th class="n">TDS</th><th class="n">Kam mila</th></tr></thead><tbody>' + ms.map((m) => '<tr><td>' + DS.monthName(m) + ' ' + m.slice(0, 4) + '</td><td class="n">' + rs(all[m].claim) + '</td><td class="n">' + rs(all[m].paid) + '</td><td class="n">' + rs(all[m].tds) + '</td><td class="n">' + rs(all[m].less) + '</td></tr>').join('') + '</tbody></table></div>' : '') + '</div>';
    },
    suchna() {
      const L = S.inbox; return '<div class="pad"><p class="l">Nayi query, reject, kam paise aur paas aati date yahan dikhti hai. ' + (EXT ? 'PC par Chrome chalu ho to screen par bhi notification aata hai.' : 'Screen par notification PC wale extension se aata hai.') + '</p>' + (L.length ? '<ul class="in">' + L.slice(0, 120).map((n) => '<li><a href="#' + esc(n.caseId && S.cases[n.caseId] ? 'case/' + n.caseId : 'tid/' + n.tid) + '"><i class="' + (n.read ? '' : 'new') + '"></i><b>' + esc(n.title) + '</b><small>' + when(n.at) + '</small><p>' + esc(n.body) + '</p></a></li>').join('') + '</ul>' : '<div class="empty" style="padding:10px 0"><h3>Koi suchna nahi</h3><p>Portal ka Transaction ID Tracker ya Query Panel kholte hi yahan bharna shuru hoga.</p></div>') + '</div>';
    },
    guide() {
      return '<div class="pad"><h2>Portal ke page</h2><p class="l">Kaam ke naam se dhundhein, seedha wahi page khulega. Pehle portal mein login hona chahiye.</p>' + GD.groups.map((g, i) => '<details' + (i < 2 ? ' open' : '') + '><summary>' + g[0] + '</summary><div class="go">' + g[1].map((p) => portalBtn(p[0], '<b>' + p[1] + '</b><small>' + p[2] + '</small>', ' ')).join('') + '</div></details>').join('') +
        '<h2>Upload se pehle checklist</h2>' + GD.checks.map((c) => '<details><summary>' + c[1] + '</summary><div><p class="l">' + c[2] + '</p>' + c[3].map((x) => '<label class="ck"><input type="checkbox"> ' + x + '</label>').join('') + '</div></details>').join('') +
        '<h2>Claim kyon atakta hai</h2><div class="tb"><table><tbody>' + GD.rejects.map((r) => '<tr><td style="width:40%;font-weight:600">' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('') + '</tbody></table></div>' +
        '<h2>Official order</h2><p class="l">Niyam badalte rehte hain. Date aur limit in order se mila lein.</p><div class="go">' + GD.links.map((l) => '<a href="' + esc(l[1]) + '" target="_blank" rel="noopener"><b>' + l[0] + '</b><small>' + l[2] + '</small></a>').join('') + '</div></div>';
    },
    settings() {
      const p = S.profile, R = AU.RULES, v = AU.rulesOf(S.rules), hos = S.hospital || {}, th = lsGet('pjTheme') || '', inp = (k, l, h) => '<label class="f">' + l + '<input type="text" data-p="' + k + '" value="' + esc(p[k] || '') + '">' + (h ? '<small>' + h + '</small>' : '') + '</label>';
      return '<div class="pad"><h2>Hospital ki jaankari</h2><p class="l">Appeal letter ke neeche yahi chhapta hai.</p><div class="g2">' + inp('name', 'Hospital ka naam') + inp('id', 'RGHS Hospital ID') + inp('addr', 'Pata') + inp('phone', 'Phone') + inp('sign', 'Sign karne wale ka naam aur pad') + '</div>' +
        '<h2>Hospital software</h2><p class="l">' + (EXT ? 'Link daal kar jodein. Uske baad report kholte hi har TID ka bill yahan save hota hai aur claim se milaya jata hai. Report ki table mein TID aur Item Name ke column hone chahiye.' : 'Hospital software PC wale Chrome extension se judta hai.') + '</p>' + (EXT ? '<div class="g2"><label class="f">Software ka link<input type="url" id="hosUrl" placeholder="http://" value="' + esc(hos.url || 'http://117.211.8.251/') + '"></label><div style="align-self:end"><button class="btn p" data-a="hos">Jodein</button></div></div><details style="margin-top:12px"><summary>Column ke naam alag hain?</summary><div class="g2">' + [['tid', 'TID wala column'], ['item', 'Item wala column'], ['mr', 'MR / UHID wala column'], ['date', 'Date wala column'], ['amount', 'Amount wala column'], ['patient', 'Patient wala column']].map((c) => '<label class="f">' + c[1] + '<input type="text" data-h="' + c[0] + '" value="' + esc((hos.map || {})[c[0]] || '') + '"></label>').join('') + '</div></details><div class="note' + (Object.keys(S.hospedia).length ? ' ok' : '') + '">' + (Object.keys(S.hospedia).length ? Object.keys(S.hospedia).length + ' TID ke bill save hain.' : 'Abhi koi bill save nahi hai.') + '</div>' : '') +
        '<h2>Din ki limit</h2><p class="l">RGHS ka naya order aaye to yahan badlein. Poora tool isi se date nikalta hai.</p><div class="g2">' + Object.keys(R).map((k) => '<label class="f">' + R[k].label + ' (' + R[k].unit + ')<input type="number" step="any" min="0" data-r="' + k + '" value="' + v[k] + '"><small>' + R[k].src + '</small></label>').join('') + '</div>' +
        '<h2>Suchna aur dikhawat</h2>' + (EXT ? '<label class="ck"><input type="checkbox" id="alertOne"' + (S.settings.alertOne === false ? '' : ' checked') + '> Screen par notification dikhayein</label>' : '') + '<label class="f" style="max-width:300px">Rang<select id="theme"><option value="">Phone / PC jaisa</option><option value="light"' + (th === 'light' ? ' selected' : '') + '>Halka</option><option value="dark"' + (th === 'dark' ? ' selected' : '') + '>Gehra</option></select></label>' +
        '<h2>Backup</h2><p class="l">PC se phone par data le jane ke liye bhi yahi file hai. Isme patient ka data hota hai, isliye sirf apne paas rakhein. Jode hue document isme nahi jate.</p><div class="bt"><button class="btn" data-a="backup">Backup banayein</button><button class="btn" data-a="restore">Backup kholein</button></div>' +
        '<h2>Tool seekhein</h2><p class="l">Namuna data se bina dar ke chala kar dekhein. Asli data ko kuch nahi hota.</p><button class="btn" data-a="demo-on">Namuna data dekhein</button></div>';
    },
    aur: () => '<div class="pad"><div class="go">' + [['app/index.html', 'Daily sheet', 'Mahine ki Excel'], ['app/payments.html', 'Payment report', 'UTR aur TDS ke saath'], ['#suchna', 'Suchna', 'Nayi query, reject aur date'], ['#guide', 'Portal guide', 'Page, checklist, official order'], ['#settings', 'Settings', 'Hospital, din ki limit, backup']].map((x) => '<a href="' + x[0] + '"><b>' + x[1] + '</b><small>' + x[2] + '</small></a>').join('') + '</div></div>',
    new: () => '<div class="pad"><p class="l">Portal ka extension na ho to yahan khud likhein. Jawab ya letter usi tarah banega.</p><form id="nf"><div class="g2"><label class="f">Kya hua<select name="kind"><option value="query">Query aayi</option><option value="rejected">Claim reject hua</option><option value="less">Paise kam mile</option></select></label><label class="f">TID<input type="text" name="tid" inputmode="numeric" required pattern="\\d{8,20}" title="Sirf number"></label><label class="f">Patient ka naam<input type="text" name="name"></label><label class="f">Department<select name="dept"><option>OPD</option><option>IPD</option><option value="DC">Day Care</option></select></label><label class="f">Claim amount<input type="number" name="amount" step="any" min="0"></label><label class="f">Approve hua (sirf kam paise mein)<input type="number" name="approved" step="any" min="0"></label><label class="f">Date<input type="date" name="date" value="' + S.today + '"></label></div><label class="f" style="margin-top:14px">Query ya reject ka text<textarea name="text"></textarea></label><div class="bt" style="margin-top:14px"><button class="btn p">Jawab taiyar karein</button></div></form></div>'
  };
  const when = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'abhi' : m < 60 ? m + ' min pehle' : m < 1440 ? Math.round(m / 60) + ' ghante pehle' : Math.round(m / 1440) + ' din pehle'; };
  function tidPage(q) {
    q = PJ.clean(decodeURIComponent(q)); const dig = q.replace(/\D/g, '');
    if (!(dig.length >= 8 && (S.records[dig] || S.hospedia[dig] || S.payments[dig] || S.queries[dig]))) {
      const l = q.toLowerCase(), hits = Object.values(S.records).filter((r) => (r.name || '').toLowerCase().includes(l) || String(r.tid).includes(dig || '#') || String(r.card || '') === q).slice(0, 60);
      return '<div class="pad"><h2>' + (hits.length ? hits.length + ' TID mile' : '"' + esc(q) + '" nahi mila') + '</h2>' + (hits.length ? '<div class="go">' + hits.map((r) => '<a href="#tid/' + r.tid + '"><b>' + esc(r.name) + '</b><small>' + esc(r.tid) + ' · ' + esc(r.dept) + ' · ' + rs(r.amount) + '</small></a>').join('') + '</div>' : '<p class="l">Is TID ka data abhi tool mein nahi hai. Portal ka Transaction ID Tracker us mahine ke liye kholein.</p>') + '</div>';
    }
    const r = S.records[dig] || {}, h = S.hospedia[dig], p = S.payments[dig] ? DS.paymentFields(S.payments[dig]) : null, x = S.queries[dig], cs = Object.values(S.cases).filter((k) => k.tid === dig);
    const st = [[r.tid, 'TID bana', AU.dmy(r.created) + (r.dept ? ' · ' + r.dept : '')], [h, 'Hospital bill', h ? rs(h.total) + (h.doctor ? ' · ' + h.doctor : '') : 'Bill nahi mila'], [r.amount > 0, 'Claim', r.amount > 0 ? rs(r.amount) + (h ? (Math.abs(r.amount - h.total) < 0.01 ? ' · bill ke barabar' : ' · bill se ' + rs(Math.abs(r.amount - h.total)) + ' ka farak') : '') : 'Abhi upload nahi hua'],
      ...(x ? [[true, 'Query', AU.dmy(x.qDate) + ' · ' + ((x.texts || []).slice(-1)[0] || { text: '' }).text]] : []), [/submit|paid|payment|reject|approv/i.test(r.status || ''), 'Portal ka status', (r.status || 'Pata nahi') + (r.remark ? ' · ' + r.remark : '')], [p && p.isPaid, 'Payment', p && p.isPaid ? rs(p.paid) + ' · UTR ' + p.utr + ' · ' + p.date : 'Abhi nahi mila']];
    return '<div class="pad"><h2>' + esc(r.name || (h && h.patient) || 'TID') + '</h2><p class="l"><code>' + dig + '</code></p><ol class="steps">' + st.map((s) => '<li class="' + (s[0] ? 'ok' : '') + '"><div><b>' + s[1] + '</b><br>' + esc(s[2]) + '</div></li>').join('') + '</ol><div class="bt" style="margin-top:18px">' + cs.map((k) => '<a class="btn p" href="#case/' + k.id + '">' + AU.KIND_LABEL[k.kind] + ' ka case kholein</a>').join('') + portalBtn(S.uploads[dig] ? 'tmsOPDDetails' : 'transactionidstatusforhopital', S.uploads[dig] ? 'Claim upload karein' : 'Portal par history', 'btn') + '</div></div>';
  }
  function firstRun() {
    return '<div class="pad"><h2>Shuru karein</h2><p class="l">' + (EXT ? 'Teen page ek baar kholein. Uske baad query, reject aur payment ka data apne aap aata rahega.' : 'PC par Chrome extension portal se data padhta hai. Phone par wahi data backup file se aata hai, ya aap case khud likh sakte hain.') + '</p><ol class="steps">' + (EXT ? '<li><div><b>Transaction ID Tracker</b><br>Is mahine ki date chun kar Search karein.<br>' + portalBtn('tmsBisTrack', 'Kholein', 'btn sm') + '</div></li><li><div><b>Claim Query Panel</b><br>"Sab query padhein" dabayein.<br>' + portalBtn('hosQueryPanel', 'Kholein', 'btn sm') + '</div></li><li><div><b>Hospital software</b><br>Settings mein link daal kar jodein, phir report kholein.<br><a class="btn sm" href="#settings">Settings</a></div></li>' : '<li><div><b>Backup file kholein</b><br>PC par: PJ RGHS One, Settings, Backup banayein.<br><button class="btn sm" data-a="restore">Backup kholein</button></div></li><li><div><b>Ya case khud likhein</b><br>TID aur query ka text daalein, jawab ban jayega.<br><button class="btn sm" data-a="new">Naya case</button></div></li>') + '</ol><h2>Pehle dekhna hai?</h2><button class="btn p" data-a="demo-on">Namuna data dekhein</button></div>';
  }

  /* ---------- routing and paint ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return ''; } }
  function chrome_() { // rail, bell, title
    const m = AU.summary(S), n = { kaam: AU.tasks(S).length, query: m.queries, appeal: m.appeals };
    $('nav').innerHTML = NAV.map((x) => { if (!x) return '<hr>'; const on = x[0] === view || (x[0] === 'aur' && /suchna|guide|settings|aur/.test(view)); const c = n[x[0]]; return '<a href="' + (x[0] === 'sheet' ? 'app/index.html' : '#' + x[0]) + '" class="' + (on ? 'on ' : '') + (x[2] === 1 ? 'far' : x[2] === 2 ? 'near' : '') + '"' + (on ? ' aria-current="page"' : '') + '>' + IC[x[0]] + '<span>' + (x[0] === 'kaam' ? '<span class="lg">Aaj ka kaam</span><span class="sm">Aaj</span>' : x[1]) + '</span>' + (c ? '<em class="' + (x[0] === 'kaam' && m.urgent ? 'hot' : '') + '">' + c + '</em>' : '') + '</a>'; }).join('');
    const u = S.inbox.filter((i) => !i.read).length; $('bellN').hidden = !u; $('bellN').textContent = u > 99 ? '99+' : u;
    $('hosName').textContent = S.profile.name || 'Claim desk'; $('demoTag').hidden = !demo;
  }
  const TITLES = { kaam: 'Aaj ka kaam', query: 'Query ka jawab', appeal: 'Appeal', paise: 'Paise', suchna: 'Suchna', guide: 'Portal guide', settings: 'Settings', aur: 'Aur', new: 'Naya case', tid: 'TID ki jaankari' };
  function paintList() { const l = main.querySelector('.list'); if (l) { const y = l.scrollTop; l.innerHTML = listHTML(); l.scrollTop = y; } }
  let tick = 0, shown = '';
  async function route() {
    const my = ++tick, h = decodeURI(location.hash.slice(1)) || 'kaam', id = /^case\/(.+)/.exec(h), tid = /^tid\/(.*)/.exec(h);
    if (h === 'demo') { await demoOn(); return; }
    let page = h;
    if (id && S.cases[id[1]]) { page = /kaam|query|appeal/.test(view) ? view : S.cases[id[1]].kind === 'query' ? 'query' : 'appeal'; const k = S.cases[id[1]], p = await Docs().parts(k.id), o = await Docs().out(k.id); if (my !== tick) return; cur = k; cur.facts = cur.facts || {}; parts = p; out = o || null; busy = ''; }
    else { cur = null; parts = []; out = null; if (id) page = 'kaam'; if (tid) page = 'tid'; }
    if (!TITLES[page]) page = 'kaam';
    const wide = matchMedia('(min-width:901px)').matches; let auto = false;
    if (!cur && wide && /kaam|query|appeal/.test(page)) { // on a PC the most urgent case is open at once
      view = page; const a = /href="#case\/([^"]+)"/.exec(listHTML()), k = a && S.cases[a[1]];
      if (k) { const pp = await Docs().parts(k.id), o = await Docs().out(k.id); if (my !== tick) return; k.facts = k.facts || {}; cur = k; parts = pp; out = o || null; busy = ''; auto = true; }
    }
    const same = shown === page && main.querySelector('.list'); view = shown = page; $('title').textContent = TITLES[page]; document.title = TITLES[page] + ' · PJ RGHS One'; document.body.classList.toggle('open-case', !!cur && !auto);
    if (/kaam|query|appeal/.test(page)) {
      if (empty()) main.innerHTML = firstRun();
      else {
        const side = cur ? '<article class="case">' + caseHTML() + '</article>' : '<div class="empty none"><h3>Koi case chunein</h3><p>List mein TID dabayein. Sawal, zaroori document aur taiyar jawab yahan khulega.</p></div>';
        main.innerHTML = (page === 'kaam' ? moneyLine() : '') + '<div class="work' + (cur && !auto ? ' open' : '') + '"><div class="list">' + listHTML() + '</div>' + side + '</div>';
        if (cur) live();
      }
    } else main.innerHTML = page === 'tid' ? tidPage(tid[1]) : PAGES[page]();
    chrome_();
    if (!same || matchMedia('(max-width:900px)').matches) scrollTo(0, 0); else if (cur) { const c = main.querySelector('.case'); if (c && c.getBoundingClientRect().top < 0) c.scrollIntoView({ block: 'start' }); }
    if (page === 'suchna' && S.inbox.some((i) => !i.read)) act('inbox:read').then(async () => { await load(); chrome_(); });
  }
  async function refresh() { await load(); await route(); }

  /* ---------- documents ---------- */
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  async function toPart(f, path) { return { id: uid(), name: f.name, type: AU.guessDoc(path || f.name), mime: f.type || '', size: f.size, bytes: new Uint8Array(await f.arrayBuffer()) }; }
  async function addFiles(files) {
    const ok = Array.from(files).filter((f) => self.PJDocs.accepts(f)), k = cur; if (!k || !ok.length) return toast('Sirf PDF ya photo jod sakte hain.');
    const d = core.draft(S, k, parts), want = d.need.filter((n) => !n.ok).flatMap((n) => n.docs);
    for (const f of ok) { const p = await toPart(f); if (p.type === 'other' && ok.length === 1 && want.length === 1) p.type = want[0]; if (!parts.some((x) => x.name === p.name && x.size === p.size)) parts.push(p); }
    await saveParts(); toast(ok.length + ' document jud gaye.');
  }
  async function saveParts() { await Docs().setParts(cur.id, parts); IDX = await Docs().index(); const f = main.querySelector('.files'); if (f) f.outerHTML = filesHTML(); live(); }
  async function addFolder(files) {
    const open = Object.values(S.cases).filter((k) => k.state === 'todo'), tids = new Set(open.map((k) => k.tid)), mr = {}, two = new Set();
    for (const t of tids) { const m = S.hospedia[t] && String(S.hospedia[t].mr || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (m) { if (mr[m]) two.add(m); mr[m] = t; } } two.forEach((m) => delete mr[m]);
    let n = 0; const got = new Set(); toast('Folder dekh raha hoon…');
    for (const f of Array.from(files)) {
      if (!self.PJDocs.accepts(f)) continue; const path = f.webkitRelativePath || f.name, t = AU.fileTid(path, tids, mr); if (!t) continue;
      for (const k of open.filter((x) => x.tid === t)) { const l = await Docs().parts(k.id); if (l.some((x) => x.name === f.name && x.size === f.size)) continue; await Docs().setParts(k.id, l.concat(await toPart(f, f.name))); n++; got.add(t); }
    }
    await refresh(); toast(n ? n + ' file ' + got.size + ' TID mein lag gayi.' : 'Kisi file ya folder ke naam mein khula TID ya MR number nahi mila.');
  }

  /* ---------- actions ---------- */
  async function patch(f) { cur.facts = Object.assign({}, cur.facts, f); S.cases[cur.id] = cur; await act('case:patch', { id: cur.id, facts: f }); }
  let pt = 0; const later = {};
  function onField(e) {
    const f = e.target.dataset.f; if (!f || !cur) return; const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value; cur.facts = Object.assign({}, cur.facts, { [f]: v }); S.cases[cur.id] = cur; later[f] = v; const id = cur.id;
    clearTimeout(pt); pt = setTimeout(() => { const o = Object.assign({}, later); for (const k of Object.keys(later)) delete later[k]; act('case:patch', { id, facts: o }); if (cur && cur.id === id) live(); }, e.target.tagName === 'SELECT' || e.target.type === 'checkbox' ? 0 : 450);
  }
  async function demoOn() { demo = self.PJDemo(); await core.run(); await load(); view = ''; location.hash = 'kaam'; await route(); }
  async function backup() {
    const o = { app: 'pj-rghs', version: PJ.VERSION, at: new Date().toISOString(), kv: {} }; for (const k of (await KV.keys()).filter((x) => KV.BACKUP_RX.test(x))) o.kv[k] = await KV.get(k);
    await KV.saveBlob(new Blob([JSON.stringify(o)], { type: 'application/json' }), 'pj-rghs-backup-' + S.today + '.json');
  }
  async function restore(f) {
    let d; try { d = JSON.parse(await f.text()); } catch (e) { /* below */ } if (!d || d.app !== 'pj-rghs') return toast('Ye PJ RGHS ki backup file nahi hai.');
    const isMap = (v) => v && typeof v === 'object' && !Array.isArray(v); let n = 0;
    for (const k of Object.keys(d.kv || {})) { if (!KV.BACKUP_RX.test(k)) continue; const old = await KV.get(k), v = d.kv[k]; await KV.set(k, isMap(v) && isMap(old) ? Object.assign({}, old, v) : v); n++; }
    demo = null; if (!EXT) await core.run(); else await act('auto:run'); await refresh(); toast('Backup khul gaya (' + n + ' hisse).');
  }
  const A = {
    filt: (b) => { filt[view] = b.dataset.v; if (location.hash === '#' + view) route(); else if (matchMedia('(min-width:901px)').matches) go(view); else paintList(); }, back: () => { location.hash = view || 'kaam'; }, new: () => go('new'), folder: () => $('fDir').click(), add: () => $('fDoc').click(),
    copy: async (b) => { await PJ.copy(b.dataset.t); toast('Copy ho gaya.'); },
    copytext: async () => { const d = core.draft(S, cur, parts); await PJ.copy(AU.portalSafe(cur.kind === 'query' ? d.text : d.short)); toast('Text copy ho gaya. Portal ke box mein paste karein.'); },
    share: async () => { const t = AU.shareText(S); await PJ.copy(t); toast('List copy ho gayi. WhatsApp group mein paste karein.'); },
    pdel: async (b) => { parts.splice(+b.dataset.i, 1); await saveParts(); },
    pdf: () => out && KV.saveBlob(new Blob([out.bytes], { type: 'application/pdf' }), out.name),
    portal: (b, e) => { if (demo) { e.preventDefault(); toast('Namuna data mein portal nahi khulta.'); } else if (EXT) { e.preventDefault(); act('open:portal', { url: b.href }); } },
    auto: async () => { await patch(cur.kind === 'query' ? { text: '' } : { letter: '', short: '' }); const a = document.activeElement; if (a) a.blur(); live(); },
    sent: async () => { const t = cur.tid; await act('case:sent', { id: cur.id }); await load(); toast(t + ' bheja hua mark ho gaya.'); const n = AU.tasks(S).filter((x) => S.cases[x.id] && x.kind !== 'follow' && (view === 'kaam' || (view === 'query') === (x.kind === 'query')))[0]; go(n && !matchMedia('(max-width:900px)').matches ? 'case/' + n.id : view); },
    unsent: async () => { await act('case:unsent', { id: cur.id }); await refresh(); }, next: async () => { await act('case:next', { id: cur.id }); await refresh(); toast(S.cases[cur.id].state === 'lost' ? 'Appeal ki limit poori ho gayi.' : 'Round ' + S.cases[cur.id].round + ' ka draft taiyar hai.'); },
    won: async () => { await act('case:patch', { id: cur.id, patch: { state: 'won', closedAt: S.today, got: cur.got || (cur.kind === 'less' ? cur.less : cur.amount) } }); await refresh(); }, reopen: async () => { await act('case:patch', { id: cur.id, patch: { state: 'todo', openedAt: S.today } }); await refresh(); },
    backup, restore: () => $('fBak').click(), 'demo-on': demoOn, 'demo-off': async () => { demo = null; mem.p = {}; mem.o = {}; view = ''; await load(); go('kaam'); },
    hos: async () => {
      let u; try { u = new URL($('hosUrl').value.trim()); } catch (e) { return toast('Link poora likhein, jaise http://192.168.1.10/'); }
      if (!/^https?:$/.test(u.protocol)) return toast('Link http ya https se shuru hona chahiye.');
      const ok = await chrome.permissions.request({ origins: [u.protocol + '//' + u.hostname + '/*'] }).catch(() => false); if (!ok) return toast('Chrome ki permission ke bina nahi judega.');
      const map = {}; main.querySelectorAll('[data-h]').forEach((i) => { if (i.value.trim()) map[i.dataset.h] = i.value.trim(); });
      const r = await act('hospital:connect', { url: u.href, map }); toast(r.ok ? 'Jud gaya. Ab hospital software mein report kholein.' : r.error || 'Nahi juda.'); await load();
    }
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) A[b.dataset.a](b, e); });
  main.addEventListener('input', onField);
  main.addEventListener('change', async (e) => {
    const t = e.target, d = t.dataset;
    if (d.f && (t.tagName === 'SELECT' || t.type === 'checkbox')) onField(e);
    else if (d.a === 'ptype') { parts[+d.i].type = t.value; await Docs().setParts(cur.id, parts); IDX = await Docs().index(); live(); }
    else if (d.p) { S.profile = Object.assign({}, S.profile, { [d.p]: t.value.trim() }); await io.set({ profile: S.profile }); chrome_(); toast('Save ho gaya.'); }
    else if (d.r) { S.rules = Object.assign({}, S.rules, { [d.r]: t.value }); await io.set({ rules: S.rules }); toast('Save ho gaya.'); }
    else if (t.id === 'alertOne') { S.settings = Object.assign({}, S.settings, { alertOne: t.checked }); await io.set({ settings: S.settings }); }
    else if (t.id === 'theme') { try { localStorage.setItem('pjTheme', t.value); } catch (x) { /* ignore */ } theme(); }
  });
  main.addEventListener('submit', async (e) => { if (e.target.id !== 'nf') return; e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); f.amount = +f.amount || 0; f.approved = +f.approved || 0; await act('case:add', f); await load(); view = f.kind === 'query' ? 'query' : 'appeal'; go('case/' + f.kind + ':' + f.tid); });
  $('find').addEventListener('submit', (e) => { e.preventDefault(); const v = $('q').value.trim(); if (v) go('tid/' + encodeURIComponent(v)); $('q').blur(); });
  $('fDoc').addEventListener('change', async (e) => { await addFiles(e.target.files); e.target.value = ''; });
  $('fDir').addEventListener('change', async (e) => { await addFolder(e.target.files); e.target.value = ''; });
  $('fBak').addEventListener('change', async (e) => { if (e.target.files[0]) await restore(e.target.files[0]); e.target.value = ''; });
  main.addEventListener('dragover', (e) => { if (cur) { e.preventDefault(); const d = $('drop'); if (d) d.classList.add('over'); } });
  main.addEventListener('dragleave', () => { const d = $('drop'); if (d) d.classList.remove('over'); });
  main.addEventListener('drop', (e) => { if (cur) { e.preventDefault(); const d = $('drop'); if (d) d.classList.remove('over'); addFiles(e.dataTransfer.files); } });
  function theme() { const t = lsGet('pjTheme'); if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }

  (async () => {
    theme(); $('logo').innerHTML = PJ.logoSVG(40);
    await load(); if (!EXT) { await core.run(); await load(); }
    window.addEventListener('hashchange', route);
    await route();
    if (EXT) { let r = 0; chrome.storage.onChanged.addListener((c) => { if (demo || !Object.keys(c).some((k) => /^(r|h|p):|^(cases|queries|inbox|uploads)$/.test(k))) return; clearTimeout(r); r = setTimeout(async () => { const id = cur && cur.id, old = cur && cur.state; await load(); chrome_(); if (cur) { const k = S.cases[id]; if (k && k.state === old) { k.facts = Object.assign({}, k.facts, later); cur = k; paintList(); live(); } else route(); } else if (/kaam|query|appeal|suchna/.test(view)) route(); }, 500); }); }
    else if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !self.claude) navigator.serviceWorker.register('one-sw.js').catch(() => {});
  })();
})();
