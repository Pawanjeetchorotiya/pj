/* PJ RGHS Daily Sheet - the page behind the "Daily sheet" button of the extension, and the mobile app.
   Extension: the data comes from chrome.storage (saved while you use the RGHS portal and Hospedia).
   Mobile / browser: the data comes from files you import (RGHS tracker Excel, Hospedia report Excel,
   an older daily sheet, or a backup from the extension). Everything stays on this device. */
(function () {
  'use strict';
  const PJ = self.PJ, DS = self.DailySheet, X = self.XLSX;
  const $ = (id) => document.getElementById(id);
  const esc = PJ.esc, fmt = PJ.fmt, amt = (n) => '₹' + PJ.fmtAmt(n);
  const IS_EXT = !!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id && chrome.storage && chrome.storage.local);

  /* ---------- storage ---------- */
  function idbKV() {
    let dbp = null;
    const db = () => (dbp = dbp || new Promise((res, rej) => {
      const r = indexedDB.open('pj-rghs-app', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('kv', mode); const req = fn(t.objectStore('kv')); t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error); }); };
    return {
      get: (k) => tx('readonly', (o) => o.get(k)),
      set: (k, v) => tx('readwrite', (o) => o.put(v, k)),
      keys: () => tx('readonly', (o) => o.getAllKeys())
    };
  }
  const chromeKV = {
    get: (k) => new Promise((res) => chrome.storage.local.get(k, (r) => res(r && r[k]))),
    set: (k, v) => new Promise((res) => chrome.storage.local.set({ [k]: v }, () => res())),
    keys: () => new Promise((res) => chrome.storage.local.get(null, (r) => res(Object.keys(r || {}))))
  };
  const kv = IS_EXT ? chromeKV : idbKV();
  const store = DS.makeStore(kv);
  // In the extension, writes go through the background queue so a portal tab saving at the same time cannot be lost.
  const send = (msg) => new Promise((res) => { try { chrome.runtime.sendMessage(msg, (r) => { void chrome.runtime.lastError; res(r); }); } catch (e) { res(null); } });
  const save = {
    records: (list) => IS_EXT ? send({ type: 'records:put', records: list }) : store.saveRecords(list),
    hospedia: (map) => IS_EXT ? send({ type: 'hospedia:putSum', hospedia: map, noTid: (map && map.__noTid) || [] }) : store.saveHospedia(map),
    payments: (map) => IS_EXT ? send({ type: 'payments:put', payments: map }) : store.savePayments(map),
    clear: (ym) => IS_EXT ? send({ type: 'month:clear', month: ym }) : store.clearMonth(ym)
  };

  /* ---------- state ---------- */
  const st = { month: PJ.monthKey(), dept: 'OPD', pending: false, day: null, built: null, q: '', chk: 'All', chkAll: false, theme: '' };
  try { const p = JSON.parse(localStorage.getItem('pjSheetPrefs') || '{}'); Object.assign(st, { dept: p.dept || 'OPD', pending: !!p.pending, theme: p.theme || '' }); } catch (e) { /* ignore */ }
  const savePrefs = () => { try { localStorage.setItem('pjSheetPrefs', JSON.stringify({ dept: st.dept, pending: st.pending, theme: st.theme })); } catch (e) { /* ignore */ } };

  function toast(msg, ms) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), ms || 2600);
  }

  /* ---------- doctor list (PG / UG decides the consultation rate) ---------- */
  let DOCS = null;
  async function loadDoctors() {
    if (DOCS) return DOCS;
    try { if (IS_EXT) { const r = await chrome.storage.local.get('pjDoctors'); if (r.pjDoctors && r.pjDoctors.length) return (DOCS = r.pjDoctors); } } catch (e) { /* ignore */ }
    try { DOCS = await (await fetch('../data/doctors.json')).json(); } catch (e) { DOCS = []; }
    return DOCS;
  }

  const HP = self.HosPdf;
  /* ---------- your corrections in the day table (saved per month as ed:YYYY-MM = {tid: {field: value}}) ---------- */
  const EDIT_REC = ['name', 'gender', 'age', 'card', 'doctor', 'amount'];
  function applyEdits(records, hospedia, edits) {
    const R = Object.assign({}, records), H = Object.assign({}, hospedia);
    for (const tid of Object.keys(edits || {})) {
      const e = edits[tid];
      if (R[tid]) { const r = Object.assign({}, R[tid]); EDIT_REC.forEach((k) => { if (e[k] !== undefined) r[k] = k === 'amount' || k === 'age' ? (e[k] === '' ? '' : Number(e[k]) || 0) : e[k]; }); R[tid] = r; }
      const catKeys = Object.keys(e).filter((k) => DS.CATS.indexOf(k) !== -1);
      if (catKeys.length || e.panel !== undefined) {
        const h = Object.assign({ tid, total: 0, cats: {}, lines: [] }, H[tid] || {});
        h.cats = Object.assign({}, h.cats);
        DS.ALL_CATS.forEach((k) => { if (h.cats[k] == null) h.cats[k] = 0; });
        catKeys.forEach((k) => { h.cats[k] = Number(e[k]) || 0; });
        if (e.panel !== undefined) h.total = Number(e.panel) || 0;
        else if (!H[tid]) h.total = DS.CATS.reduce((s, k) => s + (h.cats[k] || 0), 0);
        h.edited = true;
        H[tid] = h;
      }
    }
    return { records: R, hospedia: H };
  }
  async function saveEdit(tid, field, value) {
    const e = (await kv.get('ed:' + st.month)) || {};
    const cur = e[tid] || {};
    if (value === null) delete cur[field]; else cur[field] = value;
    if (Object.keys(cur).length) e[tid] = cur; else delete e[tid];
    await kv.set('ed:' + st.month, e);
  }
  function addPdfChecks(b, pdf, hos) {
    const ym = b.month;
    for (const r of b.rows) {
      const h = hos[r.tid];
      if (!h || h.src !== 'pdf') continue;
      if (h.score != null && h.score < 0.9) b.checks.push({ tid: r.tid, day: +r.created.slice(8, 10), name: r.name, kind: 'Check name match', detail: 'Hospedia name "' + h.patient + '" matched to RGHS "' + r.name + '" (' + Math.round(h.score * 100) + '% same). Fix in the table if wrong.' });
      if (h.mrs > 1) b.checks.push({ tid: r.tid, day: +r.created.slice(8, 10), name: r.name, kind: 'Check name match', detail: 'Bills of ' + h.mrs + ' different MR numbers went to this TID (same name, same day).' });
    }
    for (const v of pdf.unmatched) {
      if ((v.date || '').slice(0, 7) !== ym) continue;
      b.checks.push({ tid: '', day: +v.date.slice(8, 10), name: v.name, kind: 'Hospedia bill not matched', detail: v.mr + ' · ₹' + v.total + ' · ' + v.items + ' - no RGHS OPD TID of this name on this day (or 3 days before).' });
    }
    b.checks.sort((a, c) => (a.day || 0) - (c.day || 0) || a.kind.localeCompare(c.kind));
  }

  /* ---------- build + render ---------- */
  async function rebuild(keepDay) {
    const m = await store.loadMonth(st.month);
    const doctors = await loadDoctors();
    const lines = (await kv.get('hl:' + st.month)) || [];
    st.edits = (await kv.get('ed:' + st.month)) || {};
    st.pdf = null;
    let hospedia = m.hospedia;
    if (lines.length && HP) {
      // Hospedia PDF (Patient Invoice Detail Report) has no TID: matched by patient name + date. Bills read from the
      // Hospedia screen report (they have the TID) win over the PDF match of the same TID.
      st.pdf = HP.matchOpd(lines, m.records);
      hospedia = Object.assign({}, st.pdf.byTid, m.hospedia);
    }
    const recs = applyEdits(m.records, hospedia, st.edits);
    st.built = DS.buildMonth({ month: st.month, records: recs.records, hospedia: recs.hospedia, payments: m.payments, noTid: m.noTid, doctors, dept: st.dept === 'DC' ? 'OPD' : st.dept, includePending: st.pending });
    if (st.pdf) addPdfChecks(st.built, st.pdf, recs.hospedia);
    st.dc = st.dept === 'DC' && HP ? HP.buildDaycare({ month: st.month, lines, records: m.records }) : null;
    st.hasLines = lines.length;
    st.raw = { r: Object.keys(m.records).length, h: Object.keys(m.hospedia).length, p: Object.keys(m.payments).length };
    if (!keepDay || !st.day) {
      // open on today (this month) or the last day that has rows
      const today = PJ.todayISO();
      const days = Object.keys(st.built.days).map(Number).filter((d) => st.built.days[d].length);
      st.day = today.slice(0, 7) === st.month && st.built.days[+today.slice(8, 10)].length ? +today.slice(8, 10) : (days.length ? days[days.length - 1] : 1);
    }
    render();
  }

  function render() {
    const b = st.built, t = b.totals;
    $('month').value = st.month;
    document.querySelectorAll('#dept button').forEach((x) => x.classList.toggle('on', x.dataset.v === st.dept));
    $('pendingTg').classList.toggle('on', st.pending);
    const matchPct = t.count ? Math.round(t.withHospedia / t.count * 100) : 0;
    $('kpis').innerHTML =
      kpi('TIDs · ' + PJ.ymLabel(st.month), fmt(t.count), (st.dept === 'ALL' ? 'All departments' : PJ.DEPT_LABEL[st.dept]) + (st.pending ? ' · with pending' : ' · claimed')) +
      kpi('Hospital claim amount', amt(t.amount), 'PANEL ' + amt(t.panel), 'ok') +
      kpi('Hospedia matched', matchPct + '%', fmt(t.withHospedia) + ' of ' + fmt(t.count), matchPct === 100 ? 'ok' : 'wn') +
      kpi('DIFF rows', fmt(t.diffCount), 'net ' + amt(t.diffAmt), t.diffCount ? 'wn' : 'ok') +
      kpi('Consultations', fmt(t.consults), fmt(t.special) + ' special (₹' + DS.CONSULT_SPECIAL + ')' + (t.twice ? ' · ' + fmt(t.twice) + ' twice!' : ''), t.twice ? 'wn' : '') +
      kpi('Paid', t.paidCount ? amt(t.paid) : '–', t.paidCount ? fmt(t.paidCount) + ' TIDs (Payment Tracker)' : 'open the Payment Tracker', 'ok');
    $('dlMonthSub').textContent = DS.daysIn(st.month) + ' day sheets + Summary + Check · ' + DS.fileName(b);
    $('dlDaySub').textContent = 'Day ' + st.day + ' · ' + fmt((b.days[st.day] || []).length) + ' rows';
    $('dlMonth').disabled = !t.count; $('dlDay').disabled = !(b.days[st.day] || []).length;
    const isDc = st.dept === 'DC';
    document.querySelectorAll('.opdOnly').forEach((el) => { el.hidden = isDc; });
    $('dcCard').hidden = !isDc;
    const ne = Object.keys(st.edits || {}).length;
    $('resetEdits').hidden = !ne; $('resetEdits').textContent = '↺ Undo my corrections (' + ne + ')';
    $('pdfNote').innerHTML = st.hasLines ? '✓ Hospedia PDF of this month: ' + fmt(st.hasLines) + ' bill lines' + (st.pdf ? ' · ' + fmt(Object.keys(st.pdf.byTid).length) + ' TIDs matched by name + date · ' + fmt(st.pdf.unmatched.filter((v) => v.date.slice(0, 7) === st.month).length) + ' bills not matched' : '') : '';
    if (isDc) { renderDaycare(); renderData(); return; }
    renderCal(); renderDay(); renderCats(); renderDocs(); renderChecks(); renderData();
  }
  function kpi(label, val, sub, cls) { return '<div class="kpi ' + (cls || '') + '"><span>' + esc(label) + '</span><b>' + esc(val) + '</b><small>' + esc(sub || '') + '</small></div>'; }

  function renderCal() {
    const b = st.built;
    const first = new Date(+st.month.slice(0, 4), +st.month.slice(5, 7) - 1, 1).getDay(); // 0 = Sunday
    let h = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => '<div class="wd">' + d + '</div>').join('');
    for (let i = 0; i < first; i++) h += '<div></div>';
    const chkDays = {};
    b.checks.forEach((c) => { chkDays[c.day] = chkDays[c.day] || { no: 0, other: 0 }; if (c.kind === 'No Hospedia bill') chkDays[c.day].no++; else chkDays[c.day].other++; });
    for (let d = 1; d <= DS.daysIn(st.month); d++) {
      const rows = b.days[d] || [];
      const bd = b.totals.byDay[d];
      const c = chkDays[d];
      const dot = !rows.length ? '' : c && c.no ? 'no' : c && c.other ? 'wn' : 'ok';
      h += '<button class="day' + (d === st.day ? ' on' : '') + (rows.length ? '' : ' empty') + '" data-day="' + d + '" title="' + (rows.length ? fmt(rows.length) + ' TIDs · ' + amt(bd.amount) : 'No TIDs') + '">' +
        '<span class="n">' + d + '</span><b>' + (rows.length ? fmt(rows.length) : '–') + '</b><small>' + (rows.length ? amt(bd.amount) : '') + '</small>' + (dot ? '<i class="d ' + dot + '"></i>' : '') + '</button>';
    }
    $('cal').innerHTML = h;
  }

  function rowState(r) {
    if (r.panel == null) return 'bad';
    if (Math.abs(r.diff) > 0.009 || r.lab < -0.009 || !r.claimed) return 'wn';
    return 'ok';
  }
  function catChips(r) {
    if (!r.cats) return '<span class="pill bad">No Hospedia bill</span>';
    return DS.CATS.filter((k) => r.cats[k]).map((k) => '<span class="chip">' + esc(k) + ' ' + PJ.fmtAmt(r.cats[k]) + '</span>').join('') +
      (r.lab ? '<span class="chip">LAB ' + PJ.fmtAmt(r.lab) + '</span>' : '');
  }
  function renderDay() {
    const all = st.built.days[st.day] || [];
    const q = st.q.toLowerCase();
    const rows = q ? all.filter((r) => (r.name + ' ' + r.tid + ' ' + r.doctor + ' ' + r.card).toLowerCase().indexOf(q) !== -1) : all;
    $('dayTitle').textContent = 'Day ' + st.day + ' · ' + PJ.isoToDmy(st.month + '-' + String(st.day).padStart(2, '0')) + ' · ' + fmt(all.length) + ' TIDs';
    if (!all.length) {
      $('dayBox').innerHTML = '<div class="empty">No TIDs on this day.' + (st.raw.r ? '' : '<br>' + esc(howTo())) + '</div>';
      return;
    }
    if (!rows.length) { $('dayBox').innerHTML = '<div class="empty">Nothing matches "' + esc(st.q) + '".</div>'; return; }
    // every white cell can be corrected: click, type, Enter. Your value is kept for this month and goes into the Excel.
    const ed = st.edits || {};
    const cell = (r, f, val, cls, extra) => {
      const mine = ed[r.tid] && ed[r.tid][f] !== undefined;
      return '<td class="' + (cls || '') + ' ce' + (mine ? ' ed' : '') + '" contenteditable="plaintext-only" spellcheck="false" data-tid="' + esc(r.tid) + '" data-f="' + f + '"' + (mine ? ' title="Changed by you - right-click to undo"' : ' title="Click to correct"') + (extra || '') + '>' + val + '</td>';
    };
    const cols = ['Patient Name', 'Gender', 'Age', 'RGHS Card No.', 'Transaction Id', 'Claim', 'Doctor', 'PANEL', 'DIFF'].concat(DS.CATS).concat(['LAB']);
    let t = '<div class="tbl"><table class="edt"><thead><tr>' + cols.map((c, i) => '<th class="' + ([0, 1, 3, 4, 6].indexOf(i) !== -1 ? 'l' : '') + '">' + esc(c) + '</th>').join('') + '</tr></thead><tbody>';
    t += rows.map((r) => {
      const s = rowState(r);
      return '<tr class="' + (s === 'ok' ? '' : s) + '">' + cell(r, 'name', esc(r.name), 'l') + cell(r, 'gender', esc(r.gender), 'l') + cell(r, 'age', esc(r.age)) + cell(r, 'card', esc(r.card), 'l mono') +
        '<td class="l mono">' + esc(r.tid) + '</td>' + cell(r, 'amount', PJ.fmtAmt(r.amount)) + cell(r, 'doctor', esc(r.doctor), 'l') +
        cell(r, 'panel', r.panel == null ? '' : PJ.fmtAmt(r.panel)) +
        '<td>' + (r.diff == null ? '–' : r.diff ? '<span class="pill wn">' + PJ.fmtAmt(r.diff) + '</span>' : '0') + '</td>' +
        DS.CATS.map((k) => cell(r, k, r.cats && r.cats[k] ? PJ.fmtAmt(r.cats[k]) : '', k === 'CONSULT' && r.consults > 1 ? 'cx' : '',
          k === 'CONSULT' && r.consults > 1 ? ' data-note="Consultation billed ' + r.consults + ' times"' : k === 'CONSULT' && r.special ? ' data-note="Special consultation ₹350 (code 1A)"' : '')).join('') +
        '<td>' + PJ.fmtAmt(r.lab) + '</td></tr>';
    }).join('');
    t += '</tbody></table></div>';
    const cards = '<div class="cards">' + rows.map((r) => {
      const s = rowState(r);
      return '<div class="rc ' + s + '"><div class="a"><b>' + esc(r.name || '-') + '</b><span>' + amt(r.amount) + '</span></div>' +
        '<div class="m"><code>' + esc(r.tid) + '</code> · ' + esc(r.gender || '-') + ' · ' + esc(r.age === '' ? '-' : r.age) + ' yrs</div>' +
        '<div class="m">' + esc(r.doctor || 'no doctor') + (r.panel != null ? ' · PANEL ' + amt(r.panel) + (r.diff ? ' · <b class="wn">DIFF ' + PJ.fmtAmt(r.diff) + '</b>' : '') : '') + '</div>' +
        '<div class="chips">' + catChips(r) + '</div></div>';
    }).join('') + '</div>';
    $('dayBox').innerHTML = t + cards;
  }

  /* ---------- Day Care (patient-wise: Hospedia sessions vs RGHS Day Care TIDs) ---------- */
  function renderDaycare() {
    const d = st.dc;
    if (!d || !d.rows.length) {
      $('dcBox').innerHTML = '<div class="empty">' + (st.hasLines ? 'No Day Care bills (physiotherapy, dialysis, phaco) in the Hospedia PDF of ' + esc(PJ.ymLabel(st.month)) + '.' : 'Import the Hospedia PDF "Patient Invoice Detail Report" (RGHS NEW) of ' + esc(PJ.ymLabel(st.month)) + ' with <b>Import files</b>.') + '</div>';
      $('dcKpis').innerHTML = ''; return;
    }
    const t = d.totals;
    const k = (l, v, sub, c) => '<div class="kpi ' + (c || '') + '"><span>' + esc(l) + '</span><b>' + esc(v) + '</b><small>' + esc(sub || '') + '</small></div>';
    $('dcKpis').innerHTML = k('Patients', fmt(t.patients), fmt(t.sessions) + ' sessions') + k('Hospedia billed', amt(t.billed), 'Day Care items') +
      k('RGHS claimed', amt(t.claimed), fmt(t.claimedTids) + ' TIDs', 'ok') + k('TIDs not claimed', fmt(t.pendingTids + t.orphanPending), 'Pre-auth approved, claim not done', t.pendingTids ? 'wn' : 'ok') +
      k('Difference', amt(t.diff), 'billed − claimed', Math.abs(t.diff) > 0.5 ? 'wn' : 'ok');
    const f = st.dcf || 'All';
    const kinds = ['All', 'Claim pending', 'Amount differs', 'No RGHS TID', 'OK'];
    const list = d.rows.filter((r) => f === 'All' || r.status === f);
    let h = '<div class="seg sm" style="margin-bottom:8px">' + kinds.map((x) => '<button data-dcf="' + x + '" class="' + (x === f ? 'on' : '') + '">' + x + ' ' + (x === 'All' ? d.rows.length : d.rows.filter((r) => r.status === x).length) + '</button>').join('') + '</div>';
    h += '<div class="tbl"><table><thead><tr><th class="l">Patient</th><th class="l">MR No.</th><th>Sessions</th><th class="l">Hospedia items</th><th>Billed</th><th>Claimed TIDs</th><th>Claimed</th><th>Not claimed</th><th>DIFF</th><th class="l">Status</th></tr></thead><tbody>' +
      list.map((r) => '<tr class="' + (r.status === 'OK' ? '' : r.status === 'No RGHS TID' ? 'bad' : 'wn') + '"><td class="l">' + esc(r.name) + '</td><td class="l mono">' + esc(r.mr) + '</td><td>' + r.sessions + '</td><td class="l" style="white-space:normal;min-width:260px;font-size:12px">' + esc(r.items) + '</td><td>' + PJ.fmtAmt(r.billed) + '</td><td>' + r.claimedTids + '</td><td>' + PJ.fmtAmt(r.claimed) + '</td><td title="' + esc(r.pendingList.map((p) => p.tid + ' ' + p.status).join('\n')) + '">' + (r.pendingTids ? '<span class="pill wn">' + r.pendingTids + '</span>' : '0') + '</td><td>' + (r.diff ? '<span class="pill wn">' + PJ.fmtAmt(r.diff) + '</span>' : '0') + '</td><td class="l">' + esc(r.status) + '</td></tr>').join('') + '</tbody></table></div>';
    if (d.orphan.length) h += '<p class="note" style="margin-top:8px"><b>' + d.orphan.length + ' RGHS Day Care TID(s)</b> have no Hospedia bill of the same name: ' + esc(d.orphan.slice(0, 12).map((r) => r.tid + ' ' + r.name).join(', ')) + (d.orphan.length > 12 ? ' …' : '') + '</p>';
    $('dcBox').innerHTML = h;
  }

  function renderCats() {
    const c = st.built.totals.cats;
    const max = Math.max(1, ...DS.ALL_CATS.map((k) => Math.abs(c[k])));
    $('catSub').textContent = PJ.ymLabel(st.month);
    $('cats').innerHTML = '<div class="bars">' + DS.ALL_CATS.map((k) => '<div class="br"><b>' + esc(k) + '</b><div class="track"><i style="width:' + Math.max(c[k] ? 2 : 0, Math.abs(c[k]) / max * 100) + '%"></i></div><span>' + amt(c[k]) + '</span></div>').join('') + '</div>';
  }
  function renderDocs() {
    const d = st.built.totals.byDoctor;
    const keys = Object.keys(d).sort((a, b) => d[b].count - d[a].count);
    if (!keys.length) { $('docs').innerHTML = '<div class="empty">No data yet.</div>'; return; }
    const max = d[keys[0]].count;
    $('docs').innerHTML = '<div class="bars">' + keys.slice(0, 14).map((k) => '<div class="br" style="grid-template-columns:150px 1fr auto"><b title="' + esc(k) + '" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(k) + '</b><div class="track"><i style="width:' + (d[k].count / max * 100) + '%"></i></div><span>' + fmt(d[k].count) + '</span></div>').join('') + '</div>';
  }
  function renderChecks() {
    const all = st.built.checks;
    const kinds = ['All'].concat(Array.from(new Set(all.map((c) => c.kind))));
    if (kinds.indexOf(st.chk) < 0) st.chk = 'All';
    $('chkCount').textContent = all.length;
    $('chkKind').innerHTML = kinds.map((k) => '<button data-v="' + esc(k) + '" class="' + (k === st.chk ? 'on' : '') + '">' + esc(k) + ' ' + (k === 'All' ? all.length : all.filter((c) => c.kind === k).length) + '</button>').join('');
    const list = all.filter((c) => st.chk === 'All' || c.kind === st.chk);
    if (!list.length) { $('checks').innerHTML = '<div class="empty">' + (st.built.rows.length ? '✓ Everything matches.' : 'No data yet.') + '</div>'; return; }
    const shown = st.chkAll ? list : list.slice(0, 40);
    const cls = (k) => /No Hospedia bill|Not in RGHS|Consultation twice|Two TIDs|Same item|Bill without TID/.test(k) ? 'bad' : /Hidden/.test(k) ? 'info' : 'wn';
    $('checks').innerHTML = shown.map((c) => '<div class="ck"><span class="k pill ' + cls(c.kind) + '">' + esc(c.kind) + '</span><span class="t">' + (c.day ? 'Day ' + esc(c.day) : 'This month') + (c.tid ? ' · <code>' + esc(c.tid) + '</code>' : '') + (c.name ? ' · ' + esc(c.name) : '') + '</span><span class="s">' + esc(c.detail) + '</span></div>').join('') +
      (list.length > shown.length ? '<button class="more" id="moreChk">Show all ' + fmt(list.length) + '</button>' : '');
  }
  function howTo() {
    return IS_EXT
      ? 'Open the RGHS Transaction ID Tracker (also tmsBisTrack1) and search the month, open the Payment Tracker, and open the Hospedia report (Panel Wise Invoice Summary, RGHS NEW). The data is saved here by itself.'
      : 'Import files: the Transaction ID Tracker Excel from RGHS, the Hospedia report Excel (Panel Wise Invoice Summary), an older daily sheet, or a backup made in the Chrome extension.';
  }
  async function renderData() {
    const idx = await store.index();
    const months = Object.keys(idx).filter((k) => k !== 'misc').sort().reverse();
    $('dataInfo').innerHTML = months.length ? '<div class="di">' + months.map((m) => '<div><b>' + esc(PJ.ymLabel(m)) + '</b>RGHS ' + fmt(idx[m].r) + ' · Hospedia ' + fmt(idx[m].h) + ' · Paid ' + fmt(idx[m].p) + '</div>').join('') + '</div>' : '<div class="empty">Nothing saved yet.</div>';
    $('howto').textContent = howTo();
  }

  /* ---------- Excel ---------- */
  function download(wb, name) {
    self.PJKV.saveWorkbook(X, wb, name);
  }
  function dlMonth() {
    if (!st.built.rows.length) return;
    download(DS.monthWorkbook(X, st.built), DS.fileName(st.built));
    toast('Excel ready: ' + DS.fileName(st.built));
  }
  function dlDay() {
    if (!(st.built.days[st.day] || []).length) return;
    download(DS.monthWorkbook(X, st.built, { day: st.day }), DS.fileName(st.built, st.day));
    toast('Excel ready: day ' + st.day);
  }

  /* ---------- import ---------- */
  /** Hospedia "PATIENT INVOICE DETAIL REPORT" PDF -> hl:YYYY-MM (bill lines of each month in the PDF) */
  async function importPdf(file) {
    const lib = self.pdfjsLib;
    if (!lib || !HP) throw new Error('PDF reader missing');
    lib.GlobalWorkerOptions.workerSrc = '../lib/pdf.worker.min.js';
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    let text = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i);
      text = text.concat(HP.linesFromItems((await pg.getTextContent()).items));
      if (i % 25 === 0) toast('Reading PDF… page ' + i + ' of ' + doc.numPages);
    }
    const p = HP.parseText(text);
    if (!p.lines.length) throw new Error('not a Hospedia Patient Invoice Detail Report');
    const by = {};
    p.lines.forEach((l) => { const m = (l.date || '').slice(0, 7); if (m) (by[m] = by[m] || []).push(l); });
    for (const m of Object.keys(by)) await kv.set('hl:' + m, by[m]);
    const months = Object.keys(by).sort();
    return { lines: p.lines.length, month: months[months.length - 1] };
  }

  async function importFiles(files) {
    const done = { tracker: 0, hospedia: 0, payment: 0, daily: 0, backup: 0, unknown: [] };
    let lastMonth = '';
    for (const f of files) {
      try {
        if (/\.json$/i.test(f.name)) {
          const data = JSON.parse(await f.text());
          if (!data || data.app !== 'pj-rghs') throw new Error('not a PJ backup');
          for (const k of Object.keys(data.kv || {})) {
            const v = data.kv[k];
            if (/^r:/.test(k)) await save.records(Object.values(v));
            else if (/^h:/.test(k)) await save.hospedia(v);
            else if (/^p:/.test(k)) await save.payments(v);
            else if (self.PJKV.BACKUP_RX.test(k)) await kv.set(k, v);
          }
          done.backup++;
          continue;
        }
        if (/\.pdf$/i.test(f.name)) {
          const r = await importPdf(f);
          done.pdf = (done.pdf || 0) + r.lines; if (r.month) lastMonth = r.month;
          continue;
        }
        const wb = X.read(await f.arrayBuffer(), { type: 'array', cellDates: true });
        let used = false;
        for (const name of wb.SheetNames) {
          const rows = X.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true });
          const c = DS.classifySheet(rows);
          if (c.kind === 'daily') {
            await save.records(c.daily.records); await save.hospedia(c.daily.hospedia);
            if (c.daily.records[0]) lastMonth = c.daily.records[0].created.slice(0, 7);
            done.daily++; used = true;
          } else if (c.kind === 'hospedia') {
            const text = c.rows.map((r) => r.map((v) => v instanceof Date ? PJ.isoOf(v) : v));
            const sum = DS.hospediaSummary(ClaimEngine.parseRows(text));
            await save.hospedia(sum); done.hospedia += Object.keys(sum).length; used = true;
            const any = Object.values(sum)[0]; if (any) lastMonth = DS.bucketOf(any.tid, any.date);
          } else if (c.kind === 'tracker') {
            const recs = DS.recordsFromTracker(c.headers, c.rows);
            await save.records(recs); done.tracker += recs.length; used = true;
            if (recs[0]) lastMonth = recs[0].created.slice(0, 7);
          } else if (c.kind === 'payment') {
            const pays = DS.paymentsFromTable(c.headers, c.rows.map((r) => r.map((v) => v instanceof Date ? PJ.isoOf(v) : v)));
            await save.payments(pays); done.payment += Object.keys(pays).length; used = true;
          }
        }
        if (!used) done.unknown.push(f.name);
      } catch (e) { done.unknown.push(f.name + ' (' + e.message + ')'); }
    }
    const parts = [];
    if (done.daily) parts.push(done.daily + ' daily sheet(s)');
    if (done.tracker) parts.push(fmt(done.tracker) + ' RGHS TIDs');
    if (done.hospedia) parts.push(fmt(done.hospedia) + ' Hospedia TIDs');
    if (done.payment) parts.push(fmt(done.payment) + ' payments');
    if (done.backup) parts.push('backup');
    if (done.pdf) parts.push(fmt(done.pdf) + ' Hospedia PDF bill lines');
    toast((parts.length ? '✓ Imported ' + parts.join(', ') : 'Nothing imported') + (done.unknown.length ? ' · not read: ' + done.unknown.join(', ') : ''), 6000);
    if (lastMonth && /^\d{4}-\d{2}$/.test(lastMonth) && lastMonth !== st.month && parts.length) st.month = lastMonth;
    // the background saves asynchronously in the extension; give it a moment
    setTimeout(() => rebuild(false), IS_EXT ? 400 : 0);
  }

  async function backup() {
    const keys = (await kv.keys()).filter((k) => self.PJKV.BACKUP_RX.test(k));
    const out = { app: 'pj-rghs', version: PJ.VERSION, at: new Date().toISOString(), kv: {} };
    for (const k of keys) out.kv[k] = await kv.get(k);
    const blob = new Blob([JSON.stringify(out)], { type: 'application/json' });
    await self.PJKV.saveBlob(blob, 'pj-rghs-backup-' + PJ.todayISO() + '.json');
    toast('Backup saved. Open it in the mobile app with "Import files".');
  }

  /* two clicks instead of confirm() (confirm boxes do not show in the web app) */
  function sure(btn, msg) {
    if (btn.dataset.armed && Date.now() - +btn.dataset.armed < 5000) { delete btn.dataset.armed; btn.textContent = btn.dataset.label || btn.textContent; return true; }
    btn.dataset.label = btn.dataset.label || btn.textContent; btn.dataset.armed = Date.now(); btn.textContent = '⚠ ' + msg;
    setTimeout(() => { if (btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = btn.dataset.label; } }, 5000);
    return false;
  }

  /* ---------- theme ---------- */
  function applyTheme() {
    if (st.theme) document.documentElement.setAttribute('data-theme', st.theme); else document.documentElement.removeAttribute('data-theme');
  }

  /* ---------- events ---------- */
  $('logo').innerHTML = PJ.logoSVG(38);
  $('mode').textContent = IS_EXT ? 'Chrome extension · data saved while you use RGHS and Hospedia' : 'Mobile app · import RGHS / Hospedia Excel · works offline';
  $('foot').textContent = 'PJ RGHS One v' + PJ.VERSION + ' · all data stays on this device';
  $('month').addEventListener('change', (e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { st.month = e.target.value; rebuild(false); } });
  $('dept').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st.dept = b.dataset.v; savePrefs(); rebuild(true); });
  $('pendingTg').addEventListener('click', () => { st.pending = !st.pending; savePrefs(); rebuild(true); });
  $('cal').addEventListener('click', (e) => { const b = e.target.closest('[data-day]'); if (!b) return; st.day = +b.dataset.day; render(); });
  $('q').addEventListener('input', (e) => { st.q = e.target.value.trim(); renderDay(); });
  /* ---------- editing the day table ---------- */
  const NUMF = ['age', 'amount', 'panel'].concat(DS.CATS);
  $('dayBox').addEventListener('focusin', (e) => { const td = e.target.closest('td.ce'); if (td) { td.dataset.old = td.textContent; td.textContent = td.textContent.replace(/,/g, ''); } });
  $('dayBox').addEventListener('keydown', (e) => {
    const td = e.target.closest('td.ce'); if (!td) return;
    if (e.key === 'Enter') { e.preventDefault(); td.blur(); }
    else if (e.key === 'Escape') { td.textContent = td.dataset.old || ''; td.dataset.cancel = '1'; td.blur(); }
  });
  $('dayBox').addEventListener('focusout', async (e) => {
    const td = e.target.closest('td.ce'); if (!td) return;
    if (td.dataset.cancel) { delete td.dataset.cancel; return; }
    const f = td.dataset.f, tid = td.dataset.tid;
    let v = td.textContent.trim();
    if ((td.dataset.old || '').replace(/,/g, '').trim() === v) { td.textContent = td.dataset.old || ''; return; }
    if (NUMF.indexOf(f) !== -1) { v = v.replace(/[^0-9.\-]/g, ''); if (v !== '' && isNaN(Number(v))) { toast('Numbers only'); td.textContent = td.dataset.old; return; } if (f !== 'age') v = v === '' ? 0 : Number(v); }
    await saveEdit(tid, f, v);
    toast('Saved · ' + f + ' of ' + tid);
    rebuild(true);
  });
  $('dayBox').addEventListener('contextmenu', async (e) => {
    const td = e.target.closest('td.ce.ed'); if (!td) return;
    e.preventDefault();
    await saveEdit(td.dataset.tid, td.dataset.f, null);
    toast('Your change removed'); rebuild(true);
  });
  $('resetEdits').addEventListener('click', async () => {
    const n = Object.keys(st.edits || {}).length;
    if (!n || !sure($('resetEdits'), 'Click again to remove ' + n + ' correction(s)')) return;
    await kv.set('ed:' + st.month, {}); rebuild(true); toast('Corrections removed');
  });
  $('dcBox').addEventListener('click', (e) => { const b = e.target.closest('[data-dcf]'); if (b) { st.dcf = b.dataset.dcf; renderDaycare(); } });
  $('dlDc').addEventListener('click', () => { if (!st.dc || !st.dc.rows.length) return; download(HP.daycareWorkbook(X, st.dc), 'RGHS_' + DS.monthName(st.month).slice(0, 3).toUpperCase() + '_' + st.month.slice(2, 4) + '_DAYCARE.xlsx'); toast('Daycare Excel ready'); });
  $('chkKind').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st.chk = b.dataset.v; st.chkAll = false; renderChecks(); });
  $('checks').addEventListener('click', (e) => { if (e.target.id === 'moreChk') { st.chkAll = true; renderChecks(); } });
  $('dlMonth').addEventListener('click', dlMonth);
  $('dlDay').addEventListener('click', dlDay);
  $('file').addEventListener('change', (e) => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) { toast('Reading ' + f.length + ' file(s)…'); importFiles(f); } });
  $('backup').addEventListener('click', backup);
  $('clearMonth').addEventListener('click', async () => {
    if (!sure($('clearMonth'), 'Click again to delete ' + PJ.ymLabel(st.month))) return;
    await save.clear(st.month); setTimeout(() => rebuild(false), 200); toast('Cleared ' + PJ.ymLabel(st.month));
  });
  $('themeBtn').addEventListener('click', () => {
    const dark = st.theme ? st.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    st.theme = dark ? 'light' : 'dark'; savePrefs(); applyTheme();
  });
  if (IS_EXT) {
    try {
      let t = null;
      chrome.storage.onChanged.addListener((ch, area) => {
        if (area !== 'local') return;
        if (Object.keys(ch).some((k) => k === 'r:' + st.month || k === 'h:' + st.month || k === 'p:' + st.month || k === 'hl:' + st.month)) { clearTimeout(t); t = setTimeout(() => rebuild(true), 500); }
      });
    } catch (e) { /* ignore */ }
  } else if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  applyTheme();
  rebuild(false);
})();
