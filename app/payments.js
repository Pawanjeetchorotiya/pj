/* PJ RGHS One - payment report page (extension page app/payments.html) */
(function () {
  'use strict';
  const PJ = self.PJ, DS = self.DailySheet, PP = self.PJPay, X = self.XLSX;
  const $ = (id) => document.getElementById(id);
  const esc = PJ.esc, fmt = PJ.fmt;
  const amt = (n) => '₹' + PJ.fmtAmt(n);
  const IS_EXT = !!self.PJKV.IS_EXT;
  const LSTORE = DS.makeStore(self.PJKV); // phone / web app: saves straight into this device
  const st = { month: 'ALL', dept: 'ALL', tab: 'summary', q: '', all: { records: {}, payments: {} }, b: null, theme: '' };
  try { const p = JSON.parse(localStorage.getItem('pjPayPrefs') || '{}'); st.dept = p.dept || 'ALL'; st.theme = p.theme || ''; } catch (e) { /* ignore */ }
  const savePrefs = () => { try { localStorage.setItem('pjPayPrefs', JSON.stringify({ dept: st.dept, theme: st.theme })); } catch (e) { /* ignore */ } };

  function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }

  async function loadAll() {
    const all = await self.PJKV.getAll();
    const records = {}, payments = {};
    for (const k of Object.keys(all)) {
      if (/^r:/.test(k)) Object.assign(records, all[k]);
      else if (/^p:/.test(k)) Object.assign(payments, all[k]);
    }
    st.all = { records, payments };
    st.headers = all.payHeaders || [];
    const months = PP.paymentMonths(payments);
    $('month').innerHTML = '<option value="ALL">All months</option>' + months.map((m) => '<option value="' + m + '">' + esc(PJ.ymLabel(m)) + '</option>').join('');
    if (st.month !== 'ALL' && months.indexOf(st.month) < 0) st.month = 'ALL';
    $('month').value = st.month;
    rebuild();
  }

  function rebuild() {
    st.b = PP.build({ records: st.all.records, payments: st.all.payments, month: st.month, dept: st.dept, includeWaiting: true });
    render();
  }

  const TABS = [
    ['summary', 'Summary', () => ''],
    ['paid', 'Paid', (b) => b.totals.paidCount],
    ['batches', 'UTR batches', (b) => b.batches.length],
    ['less', 'Less approved', (b) => b.totals.lessCount],
    ['approvedOnly', 'In process (not paid)', (b) => b.totals.approvedOnlyCount],
    ['waiting', 'Not paid yet', (b) => b.totals.waitingCount],
    ['queried', 'Query', (b) => b.totals.queriedCount],
    ['rejected', 'Rejected', (b) => b.totals.rejectedCount]
  ];
  function kpi(label, val, sub, cls) { return '<div class="kpi ' + (cls || '') + '"><span>' + esc(label) + '</span><b>' + esc(val) + '</b><small>' + esc(sub || '') + '</small></div>'; }

  function render() {
    const b = st.b, t = b.totals;
    document.querySelectorAll('#dept button').forEach((x) => x.classList.toggle('on', x.dataset.v === st.dept));
    const nP = Object.keys(st.all.payments).length, nR = Object.keys(st.all.records).length;
    $('sub').textContent = fmt(nP) + ' payment rows · ' + fmt(nR) + ' tracker TIDs saved in this Chrome';
    const noName = b.paid.concat(b.approvedOnly).filter((r) => !r.name);
    const months = Array.from(new Set(noName.map((r) => DS.bucketOf(r.tid)))).sort();
    $('nameNote').hidden = !noName.length;
    $('nameNote').innerHTML = noName.length ? '<b>' + fmt(noName.length) + ' payment rows have no patient name</b> - the Payment Tracker of RGHS does not have names. Names come from the Transaction ID Tracker of ' +
      esc(months.map((m) => PJ.ymLabel(m)).join(', ')) + '. <button class="btn" id="fetchNames">Open Transaction ID Tracker (search these months: names are saved)</button>' : '';
    const ip = b.approvedOnly.reduce((s, r) => s + (r.paid || 0), 0);
    const ta = b.summary && b.summary.turnaround;
    $('kpis').innerHTML =
      kpi('Paid (SUCCESS)', amt(t.paid), fmt(t.paidCount) + ' TIDs · CU ' + amt(t.approved), 'ok') +
      kpi('In process', amt(ip), fmt(t.approvedOnlyCount) + ' TIDs · UTR NA', t.approvedOnlyCount ? 'wn' : '') +
      kpi('TDS deducted', amt(t.tds + b.approvedOnly.reduce((s, r) => s + (r.tds || 0), 0)), 'paid + in process') +
      kpi('Less approved', amt(t.less), fmt(t.lessCount) + ' TIDs · claim − CU', t.lessCount ? 'wn' : 'ok') +
      kpi('Days to credit', ta ? ta.avg + ' days' : '–', ta ? 'claim submitted → money credited' : '') +
      kpi('Claimed, not in tracker', amt(t.waiting), fmt(t.waitingCount) + ' TIDs · ' + fmt(t.rejectedCount) + ' rejected', t.waitingCount ? 'wn' : '');
    $('tabs').innerHTML = TABS.map((x) => '<button data-t="' + x[0] + '" class="' + (st.tab === x[0] ? 'on' : '') + '">' + x[1] + (x[0] === 'summary' ? '' : '<b>' + fmt(x[2](b)) + '</b>') + '</button>').join('');
    renderTab();
  }

  function filt(list) {
    const q = st.q.toLowerCase();
    return q ? list.filter((r) => [r.tid, r.name, r.utr, r.status].join(' ').toLowerCase().indexOf(q) !== -1) : list;
  }
  const dmy = (r) => r.date ? PJ.isoToDmy(r.date) : esc(r.dateRaw || '');
  function table(head, rows) {
    return '<div class="tbl"><table class="pt"><thead><tr>' + head.map((h) => '<th class="' + (h[1] ? 'l' : '') + '">' + esc(h[0]) + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  function renderTab() {
    const b = st.b;
    let html = '', note = '';
    const MAX = 600;
    const cut = (list) => { if (list.length > MAX) note = 'Showing the first ' + MAX + ' of ' + fmt(list.length) + '. The Excel has all rows.'; return list.slice(0, MAX); };
    const statusLink = (tid, dept) => '<button class="act" data-open="status" data-tid="' + esc(tid) + '" data-dept="' + esc(dept || '') + '">Status</button>';
    if (st.tab === 'summary') {
      const S = b.summary;
      const blk = (title, list, note) => !list || !list.length ? '' : '<h3 style="margin:14px 0 6px;font-size:13px">' + esc(title) + '</h3>' + (note ? '<p class="note" style="margin:-2px 0 6px">' + esc(note) + '</p>' : '') +
        table([['', 1], ['TIDs'], ['Hospital claim'], ['CU approved'], ['Less approved'], ['TDS'], ['Paid amount']],
          list.map((a) => '<tr><td class="l"><b>' + esc(a.key) + '</b></td><td>' + fmt(a.count) + '</td><td>' + PJ.fmtAmt(a.claim) + '</td><td>' + PJ.fmtAmt(a.approved) + '</td><td>' + (a.less ? '<span class="pill wn">' + PJ.fmtAmt(a.less) + '</span>' : '0') + '</td><td>' + PJ.fmtAmt(a.tds) + '</td><td><b>' + PJ.fmtAmt(a.paid) + '</b></td></tr>').concat(list.length > 1 ? ['<tr><td class="l"><b>Total</b></td><td><b>' + fmt(list.reduce((s, a) => s + a.count, 0)) + '</b></td><td><b>' + PJ.fmtAmt(list.reduce((s, a) => s + a.claim, 0)) + '</b></td><td><b>' + PJ.fmtAmt(list.reduce((s, a) => s + a.approved, 0)) + '</b></td><td><b>' + PJ.fmtAmt(list.reduce((s, a) => s + a.less, 0)) + '</b></td><td><b>' + PJ.fmtAmt(list.reduce((s, a) => s + a.tds, 0)) + '</b></td><td><b>' + PJ.fmtAmt(list.reduce((s, a) => s + a.paid, 0)) + '</b></td></tr>'] : []));
      html = !S || !(b.paid.length + b.approvedOnly.length) ? '' :
        blk('By status', S.byStatus, 'SUCCESS = money credited (UTR given). In process = payment made on the portal, UTR "NA", not credited yet.') +
        blk('By department', S.byDept) + blk('Department · status', S.byDeptStatus) +
        blk('By payment creation month (the portal searches on this date)', S.byCreated) +
        blk('Money credited, by month', S.byCredit) +
        blk('TDS rate', S.byTds, 'TDS = TDS Deducted ÷ CU amount. 1% means the lower TDS certificate is applied; 10% means it was not.') +
        blk('In process - waiting since payment creation', S.byAge) +
        blk('Paid into bank', S.byBank) +
        blk('Less approved (claim more than CU amount) - by TPA remark', S.byTpaRemark) +
        '<p class="note" style="margin-top:10px">' + fmt(S.batches) + ' UTR batches · ' + fmt(S.vouchers) + ' treasury vouchers' + (S.turnaround ? ' · claim submitted → credited: average ' + S.turnaround.avg + ' days (fastest ' + S.turnaround.min + ', slowest ' + S.turnaround.max + ')' : '') + '</p>';
    } else if (st.tab === 'paid') {
      const L = cut(filt(b.paid));
      html = L.length ? table([['Transaction Id', 1], ['Patient', 1], ['Dept', 1], ['Claim'], ['CU approved'], ['Less paid'], ['TDS/GST'], ['Final paid'], ['Payment date'], ['UTR', 1]],
        L.map((r) => '<tr><td class="l mono">' + esc(r.tid) + '</td><td class="l">' + esc(r.name) + '</td><td class="l">' + esc(r.dept) + '</td><td>' + PJ.fmtAmt(r.claim) + '</td><td>' + PJ.fmtAmt(r.approved) + '</td><td>' +
          (r.less ? '<span class="pill wn">' + PJ.fmtAmt(r.less) + '</span>' : '') + '</td><td>' + PJ.fmtAmt(r.tds) + '</td><td><b>' + PJ.fmtAmt(r.paid) + '</b></td><td>' + dmy(r) + '</td><td class="l mono">' + esc(r.utr) + '</td></tr>')) : '';
    } else if (st.tab === 'batches') {
      const L = filt(b.batches);
      html = L.length ? table([['UTR', 1], ['Payment date'], ['TIDs'], ['CU approved'], ['TDS/GST'], ['Final paid']],
        L.map((x) => '<tr><td class="l mono">' + esc(x.utr) + '</td><td>' + dmy(x) + '</td><td>' + fmt(x.count) + '</td><td>' + PJ.fmtAmt(x.approved) + '</td><td>' + PJ.fmtAmt(x.tds) + '</td><td><b>' + PJ.fmtAmt(x.paid) + '</b></td></tr>')) : '';
      note = 'One UTR = one bank credit. Match these with your bank statement.';
    } else if (st.tab === 'less') {
      const L = cut(filt(b.less));
      html = L.length ? table([['Transaction Id', 1], ['Patient', 1], ['Dept', 1], ['Claim'], ['CU approved'], ['Less paid'], ['Payment date'], ['', 1]],
        L.map((r) => '<tr><td class="l mono">' + esc(r.tid) + '</td><td class="l">' + esc(r.name) + '</td><td class="l">' + esc(r.dept) + '</td><td>' + PJ.fmtAmt(r.claim) + '</td><td>' + PJ.fmtAmt(r.approved) + '</td><td><span class="pill wn">' + PJ.fmtAmt(r.less) + '</span></td><td>' + dmy(r) + '</td><td class="l">' +
          (r.dept === 'OPD' ? statusLink(r.tid, r.dept) : '<button class="act" data-open="appeal" data-tid="' + esc(r.tid) + '">Appeal</button> ' + statusLink(r.tid, r.dept)) + '</td></tr>')) : '';
      note = 'The portal "Appeal Against less paid TIDs" page takes IPD / Day Care TIDs. The TID is filled for you - you check and submit.';
    } else {
      const list = b[st.tab] || [];
      const L = cut(filt(list));
      const isRej = st.tab === 'rejected';
      html = L.length ? table([['Transaction Id', 1], ['Patient', 1], ['Dept', 1], [st.tab === 'approvedOnly' ? 'CU approved' : 'TID date'], ['Claim'], ['Status', 1], [st.tab === 'approvedOnly' ? '' : 'Days'], ['', 1]],
        L.map((r) => '<tr><td class="l mono">' + esc(r.tid) + '</td><td class="l">' + esc(r.name) + '</td><td class="l">' + esc(r.dept) + '</td><td>' + (st.tab === 'approvedOnly' ? PJ.fmtAmt(r.approved) : PJ.isoToDmy(r.created)) + '</td><td>' + PJ.fmtAmt(r.claim) + '</td><td class="l">' + esc(r.status) + '</td><td>' +
          (r.days !== undefined && r.days !== '' ? '<span class="pill ' + (r.days > 30 ? 'bad' : r.days > 15 ? 'wn' : 'ok') + '">' + r.days + '</span>' : '') + '</td><td class="l">' +
          (isRej ? '<button class="act" data-open="reject" data-tid="' + esc(r.tid) + '" data-dept="' + esc(r.dept) + '">Appeal</button> ' : '') + statusLink(r.tid, r.dept) + '</td></tr>')) : '';
      if (st.tab === 'waiting') note = 'Claimed on the portal (amount more than 0) but not found in the Payment Tracker data. Fetch payments again if this looks wrong.';
      if (st.tab === 'queried') note = 'Reply to these on the Claim Query Panel - the PJ query helper there lists them with the reply to write.';
    }
    $('box').innerHTML = html || '<div class="empty">' + (Object.keys(st.all.payments).length ? 'Nothing here.' : 'No payments saved yet. Open the RGHS Payment Tracker and search the dates once.') + '</div>';
    $('note').textContent = note;
  }

  const PORTAL = 'https://rghs.rajasthan.gov.in/RGHS/';
  function openPortal(page, tid, dept) {
    const url = PORTAL + page;
    if (IS_EXT) chrome.runtime.sendMessage({ type: 'open:portal', url }, () => void chrome.runtime.lastError);
    else window.open(url, '_blank', 'noopener');
  }

  function download() {
    if (!X) { toast('Excel library missing'); return; }
    const title = 'PJ RGHS payment report - ' + (st.month === 'ALL' ? 'all months' : PJ.ymLabel(st.month)) + ' - ' + (st.dept === 'ALL' ? 'all departments' : st.dept);
    const wb = PP.workbook(X, st.b, title, st.headers);
    self.PJKV.saveWorkbook(X, wb, 'RGHS_PAYMENTS_' + (st.month === 'ALL' ? 'ALL' : st.month) + '_' + st.dept + '.xlsx');
  }

  function applyTheme() { if (st.theme) document.documentElement.setAttribute('data-theme', st.theme); else document.documentElement.removeAttribute('data-theme'); }

  $('logo').innerHTML = PJ.logoSVG(38);
  applyTheme();
  $('month').addEventListener('change', (e) => { st.month = e.target.value; rebuild(); });
  $('dept').addEventListener('click', (e) => { const x = e.target.closest('button'); if (!x) return; st.dept = x.dataset.v; savePrefs(); rebuild(); });
  $('tabs').addEventListener('click', (e) => { const x = e.target.closest('button'); if (!x) return; st.tab = x.dataset.t; render(); });
  $('q').addEventListener('input', (e) => { st.q = e.target.value.trim(); renderTab(); });
  $('box').addEventListener('click', (e) => {
    const x = e.target.closest('[data-open]');
    if (!x) return;
    const kind = x.dataset.open;
    // the appeal draft is in One: open the case there, or all details of the TID when there is no case
    if (kind === 'appeal' || kind === 'reject') self.PJKV.get('cases').then((c) => { const id = (kind === 'appeal' ? 'less:' : 'rejected:') + x.dataset.tid; location.href = '../one.html#' + (c && c[id] ? 'case/' + id : 'tid/' + x.dataset.tid); });
    else openPortal('transactionidstatusforhopital', x.dataset.tid, x.dataset.dept);
  });
  $('dl').addEventListener('click', download);
  $('nameNote').addEventListener('click', (e) => {
    if (e.target.id !== 'fetchNames') return;
    const ms = Array.from(new Set(st.b.paid.concat(st.b.approvedOnly).filter((r) => !r.name).map((r) => DS.bucketOf(r.tid)))).sort();
    if (!ms.length) return;
    const url = PORTAL + 'tmsBisTrack';
    if (IS_EXT) chrome.runtime.sendMessage({ type: 'open:portal', url }, () => void chrome.runtime.lastError);
  });
  $('imp').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []); e.target.value = '';
    let n = 0, r = 0;
    for (const f of files) {
      try {
        const wb = X.read(await f.arrayBuffer(), { type: 'array', cellDates: true });
        for (const name of wb.SheetNames) {
          const rows = X.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: false });
          const c = DS.classifySheet(rows);
          if (c.kind === 'payment') {
            const p = DS.paymentsFromTable(c.headers, c.rows); n += Object.keys(p).length;
            if (IS_EXT) await new Promise((res) => chrome.runtime.sendMessage({ type: 'payments:put', payments: p, headers: c.headers }, res));
            else { await LSTORE.savePayments(p); await self.PJKV.set('payHeaders', c.headers); }
          } else if (c.kind === 'tracker') {
            const recs = DS.recordsFromTracker(c.headers, c.rows); r += recs.length;
            if (IS_EXT) await new Promise((res) => chrome.runtime.sendMessage({ type: 'records:put', records: recs }, res));
            else await LSTORE.saveRecords(recs);
          }
        }
      } catch (err) { toast('Could not read ' + f.name); }
    }
    toast('Imported ' + fmt(n) + ' payment rows, ' + fmt(r) + ' tracker rows');
    setTimeout(loadAll, 600);
  });
  $('fetch').addEventListener('click', () => { if (IS_EXT) chrome.runtime.sendMessage({ type: 'open:portal', url: PORTAL + 'tmsPaymentTrack' }, () => void chrome.runtime.lastError); });
  $('themeBtn').addEventListener('click', () => {
    const dark = st.theme ? st.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    st.theme = dark ? 'light' : 'dark'; savePrefs(); applyTheme();
  });
  if (IS_EXT) chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && Object.keys(ch).some((k) => /^[rp]:/.test(k))) { clearTimeout(loadAll.t); loadAll.t = setTimeout(loadAll, 800); } });
  loadAll();
})();
