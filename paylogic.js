/* PJ RGHS One - payment report logic (pure: no browser APIs, Node tests run it).
   Joins the Payment Tracker rows (p:YYYY-MM) with the Transaction ID Tracker rows (r:YYYY-MM) and gives:
     totals, payments grouped by UTR, less-paid TIDs (appeal), claimed but not paid yet, rejected TIDs. */
(function (root) {
  'use strict';
  const DS = root.DailySheet || (typeof require !== 'undefined' ? require('./sheet.js') : null);
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const RX_REJECT = /reject/i;
  const RX_QUERY = /quer/i;
  const RX_UPLOAD = /claim\s*to\s*be\s*submitted\s*by\s*hospital/i;

  function daysBetween(iso, now) {
    if (!iso) return '';
    const d = new Date(iso + 'T00:00:00');
    return isNaN(d) ? '' : Math.max(0, Math.floor(((now || Date.now()) - d.getTime()) / 86400000));
  }

  /**
   * opt: {records:{tid:rec}, payments:{tid:{tid, cols, more}}, month:'YYYY-MM'|'ALL' (payment month), dept:'ALL'|'OPD'|'IPD'|'DC', now}
   * rec: {tid, name, amount, status, dept, created}
   */
  function build(opt) {
    const recs = opt.records || {}, pays = opt.payments || {};
    const dept = opt.dept || 'ALL', month = opt.month || 'ALL';
    const now = opt.now || Date.now();
    const deptOf = (tid, f) => (f && /opd/i.test(f.type) ? 'OPD' : f && /day/i.test(f.type) ? 'DC' : f && /ipd/i.test(f.type) ? 'IPD' : '') || (recs[tid] && recs[tid].dept) || '';
    const okDept = (d) => dept === 'ALL' || !d || d === dept;

    const paid = [], approvedOnly = [];
    for (const tid of Object.keys(pays)) {
      const f = DS.paymentFields(pays[tid]);
      const rec = recs[tid] || {};
      const d = deptOf(tid, f);
      if (!okDept(d)) continue;
      const pIso = DS.toISO(f.date, true);
      const cIso = DS.toISO(f.created, true); // the portal's From / To dates are on "Payment Creation Date"
      if (month !== 'ALL' && ((cIso || pIso) ? (cIso || pIso).slice(0, 7) : DS.bucketOf(tid)) !== month) continue;
      const claim = f.claim || rec.amount || 0;
      const row = {
        tid, name: rec.name || f.name || '', dept: d, created: rec.created || DS.toISO(f.tidCreated, true) || DS.tidDate(tid), claim,
        pCreated: cIso, submitted: DS.toISO(f.submitted, true), tpa: f.tpa, voucher: f.voucher, tpaRemark: f.tpaRemark, remark: f.remark, bank: f.bank,
        approved: f.approved, tds: f.tds, paid: f.paid, date: pIso, dateRaw: f.date, utr: f.utr, status: f.status, invoice: f.invoice, cols: pays[tid].cols || {},
        less: claim && f.approved && claim - f.approved > 0.009 ? r2(claim - f.approved) : 0
      };
      if (f.isPaid) paid.push(row); else approvedOnly.push(row);
    }
    // UTR batches
    const byUtr = {};
    for (const r of paid) {
      const k = r.utr || '(no UTR)';
      const b = byUtr[k] || (byUtr[k] = { utr: k, date: r.date, voucher: r.voucher, count: 0, paid: 0, approved: 0, tds: 0 });
      b.count++; b.paid = r2(b.paid + r.paid); b.approved = r2(b.approved + r.approved); b.tds = r2(b.tds + r.tds);
      if (r.date && (!b.date || r.date > b.date)) b.date = r.date;
    }
    // claimed (tracker) but not in the Payment Tracker
    const waiting = [], rejected = [], queried = [];
    if (month === 'ALL' || opt.includeWaiting) {
      for (const tid of Object.keys(recs)) {
        const r = recs[tid];
        if (!okDept(r.dept) || pays[tid]) continue;
        if (!(r.amount > 0) || RX_UPLOAD.test(r.status || '')) continue;
        const row = { tid, name: r.name || '', dept: r.dept || '', created: r.created || DS.tidDate(tid), claim: r.amount, status: r.status || '', days: daysBetween(r.created || DS.tidDate(tid), now) };
        if (RX_REJECT.test(row.status)) rejected.push(row);
        else if (RX_QUERY.test(row.status)) queried.push(row);
        else waiting.push(row);
      }
    }
    const sum = (list, k) => r2(list.reduce((s, x) => s + (Number(x[k]) || 0), 0));
    const sortDate = (a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(a.tid).localeCompare(String(b.tid));
    paid.sort(sortDate);
    waiting.sort((a, b) => (b.days || 0) - (a.days || 0));
    rejected.sort((a, b) => (b.days || 0) - (a.days || 0));
    queried.sort((a, b) => (b.days || 0) - (a.days || 0));
    const less = paid.concat(approvedOnly).filter((r) => r.less > 0).sort((a, b) => b.less - a.less);
    return {
      summary: summarise(paid, approvedOnly, now),
      paid, approvedOnly, waiting, rejected, queried, less,
      batches: Object.values(byUtr).sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))),
      totals: {
        paidCount: paid.length, paid: sum(paid, 'paid'), approved: sum(paid, 'approved'), tds: sum(paid, 'tds'), claim: sum(paid, 'claim'),
        lessCount: less.length, less: sum(less, 'less'),
        approvedOnlyCount: approvedOnly.length, approvedOnly: sum(approvedOnly, 'approved'),
        waitingCount: waiting.length, waiting: sum(waiting, 'claim'),
        rejectedCount: rejected.length, rejected: sum(rejected, 'claim'),
        queriedCount: queried.length, queried: sum(queried, 'claim')
      }
    };
  }

  /* ---------- detailed summary of the Payment Tracker data ---------- */
  function summarise(paid, inProc, now) {
    const all = paid.concat(inProc);
    const grp = (list, keyFn) => {
      const o = {};
      for (const r of list) {
        const k = keyFn(r);
        if (k == null) continue;
        const a = o[k] || (o[k] = { key: k, count: 0, claim: 0, approved: 0, tds: 0, paid: 0, less: 0 });
        a.count++; a.claim = r2(a.claim + r.claim); a.approved = r2(a.approved + r.approved); a.tds = r2(a.tds + r.tds); a.paid = r2(a.paid + r.paid); a.less = r2(a.less + (r.less || 0));
      }
      return Object.values(o);
    };
    const DEPT = { OPD: 'OPD', IPD: 'IPD', DC: 'Day Care' };
    const st = (r) => (paid.indexOf(r) !== -1 ? 'Paid (SUCCESS)' : 'In process');
    const pct = (r) => (r.approved ? Math.round(r.tds / r.approved * 100) : 0);
    const days = (a, b) => (a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 86400000) : null);
    const turn = paid.map((r) => days(r.submitted, r.date)).filter((x) => x != null && x >= 0);
    const age = (r) => { const d = days(r.pCreated, new Date(now).toISOString().slice(0, 10)); return d == null ? 'Unknown' : d <= 30 ? '0-30 days' : d <= 60 ? '31-60 days' : d <= 90 ? '61-90 days' : 'Over 90 days'; };
    return {
      byStatus: grp(all, st),
      byDept: grp(all, (r) => DEPT[r.dept] || r.dept || 'Unknown'),
      byDeptStatus: grp(all, (r) => (DEPT[r.dept] || r.dept || 'Unknown') + ' · ' + st(r)),
      byCreated: grp(all, (r) => (r.pCreated ? r.pCreated.slice(0, 7) : 'Unknown') + ' · ' + st(r)).sort((a, b) => a.key.localeCompare(b.key)),
      byCredit: grp(paid, (r) => (r.date ? r.date.slice(0, 7) : 'Unknown')).sort((a, b) => a.key.localeCompare(b.key)),
      byTds: grp(all, (r) => pct(r) + '% TDS').sort((a, b) => b.count - a.count),
      byAge: grp(inProc, age),
      byTpaRemark: grp(all.filter((r) => r.less > 0), (r) => (r.tpaRemark || '(no remark)').toUpperCase().replace(/\s+/g, ' ').slice(0, 60)).sort((a, b) => b.less - a.less).slice(0, 30),
      byBank: grp(paid, (r) => r.bank || 'Unknown'),
      turnaround: turn.length ? { avg: Math.round(turn.reduce((s, x) => s + x, 0) / turn.length), min: Math.min.apply(null, turn), max: Math.max.apply(null, turn), n: turn.length } : null,
      batches: new Set(paid.map((r) => r.utr)).size,
      vouchers: new Set(all.map((r) => r.voucher).filter(Boolean)).size
    };
  }

  /** months (YYYY-MM) that have payments, newest first */
  function paymentMonths(payments) {
    const s = new Set();
    for (const tid of Object.keys(payments || {})) {
      const f = DS.paymentFields(payments[tid]);
      const iso = DS.toISO(f.created, true) || DS.toISO(f.date, true);
      if (iso) s.add(iso.slice(0, 7));
    }
    return Array.from(s).sort().reverse();
  }

  /** Excel workbook. headers = the Payment Tracker columns in the portal's order (so "Payment Tracker" sheet = the portal download + Patient Name) */
  function workbook(X, b, title, headers) {
    const wb = X.utils.book_new();
    const t = b.totals;
    const sum = [[title || 'PJ RGHS payment report'], [],
      ['Paid TIDs', t.paidCount], ['Hospital claim amount (paid TIDs)', t.claim], ['CU approved', t.approved], ['TDS / GST', t.tds], ['Final amount paid', t.paid], [],
      ['Less paid TIDs', t.lessCount], ['Less paid amount', t.less], [],
      ['Approved, payment not yet done', t.approvedOnlyCount, t.approvedOnly],
      ['Claimed, not in Payment Tracker', t.waitingCount, t.waiting],
      ['Query', t.queriedCount, t.queried], ['Rejected', t.rejectedCount, t.rejected]];
    const S = b.summary;
    if (S) {
      const block = (title, list) => { sum.push([], [title, 'TIDs', 'Hospital claim', 'CU approved', 'Less approved', 'TDS', 'Paid amount']); list.forEach((a) => sum.push([a.key, a.count, a.claim, a.approved, a.less, a.tds, a.paid])); };
      block('Status', S.byStatus); block('Department', S.byDept); block('Department · status', S.byDeptStatus);
      block('Payment creation month · status', S.byCreated); block('Credit month (paid)', S.byCredit); block('TDS rate', S.byTds);
      block('In process - age from payment creation', S.byAge); block('Bank (paid)', S.byBank); block('Less approved - TPA remark', S.byTpaRemark);
      if (S.turnaround) sum.push([], ['Claim submission → money credited (days)', 'average ' + S.turnaround.avg, 'fastest ' + S.turnaround.min, 'slowest ' + S.turnaround.max, S.turnaround.n + ' TIDs']);
      sum.push(['UTR batches', S.batches], ['Treasury vouchers', S.vouchers]);
    }
    const ws = X.utils.aoa_to_sheet(sum); ws['!cols'] = [{ wch: 44 }, { wch: 10 }, { wch: 15 }, { wch: 15 }, { wch: 14 }, { wch: 12 }, { wch: 15 }];
    X.utils.book_append_sheet(wb, ws, 'Summary');
    const add = (name, head, rows) => { const s = X.utils.aoa_to_sheet([head].concat(rows)); s['!cols'] = head.map((h) => ({ wch: /Name/.test(h) ? 24 : /UTR|Transaction|Status/.test(h) ? 22 : 13 })); X.utils.book_append_sheet(wb, s, name); };
    const d = (r) => r.date ? DS.isoToDmy(r.date) : (r.dateRaw || '');
    const all = b.paid.concat(b.approvedOnly).sort((x, y) => String(x.tid).localeCompare(String(y.tid)));
    const hs = (headers && headers.length ? headers : []).filter((h) => h && !/^(s\.?\s*no\.?|sr\.?\s*no\.?|action|view|#)$/i.test(h.trim()) && !/^transaction\s*id$/i.test(h.trim()));
    const extra = []; all.forEach((r) => Object.keys(r.cols || {}).forEach((k) => { if (hs.indexOf(k) < 0 && extra.indexOf(k) < 0) extra.push(k); }));
    const pcols = hs.concat(extra);
    const numeric = (k, v) => /amount|tds|gst/i.test(k) && /^-?[\d,]+(\.\d+)?$/.test(String(v).trim()) ? Number(String(v).replace(/,/g, '')) : v;
    add('Payment Tracker', ['S.No', 'Transaction Id', 'Patient Name'].concat(pcols), all.map((r, i) => [i + 1, String(r.tid), r.name].concat(pcols.map((k) => numeric(k, (r.cols || {})[k] == null ? '' : r.cols[k])))));
    add('Paid', ['Transaction Id', 'Patient Name', 'Dept', 'Claim', 'CU Approved', 'Less approved', 'TDS', 'Paid amount', 'Credit date', 'UTR', 'Voucher', 'Status'],
      b.paid.map((r) => [String(r.tid), r.name, r.dept, r.claim, r.approved, r.less || '', r.tds, r.paid, d(r), r.utr, r.voucher || '', r.status]));
    add('UTR batches', ['UTR', 'Credit date', 'Voucher', 'TIDs', 'CU Approved', 'TDS', 'Paid amount'], b.batches.map((x) => [x.utr, d(x), x.voucher || '', x.count, x.approved, x.tds, x.paid]));
    add('Less approved', ['Transaction Id', 'Patient Name', 'Dept', 'Claim', 'TPA approved', 'CU approved', 'Less approved', 'TPA remark', 'Status', 'Credit date', 'UTR'], b.less.map((r) => [String(r.tid), r.name, r.dept, r.claim, r.tpa || '', r.approved, r.less, r.tpaRemark || '', r.status, d(r), r.utr]));
    const st = (r) => [String(r.tid), r.name, r.dept, DS.isoToDmy(r.created), r.claim, r.status, r.days];
    add('Not paid yet', ['Transaction Id', 'Patient Name', 'Dept', 'TID date', 'Claim', 'Status', 'Days'], b.waiting.map(st));
    add('In process (not paid)', ['Transaction Id', 'Patient Name', 'Dept', 'Claim', 'CU Approved', 'TDS/GST', 'Final amount', 'UTR', 'Status'], b.approvedOnly.map((r) => [String(r.tid), r.name, r.dept, r.claim, r.approved, r.tds, r.paid, r.utr, r.status]));
    add('Query', ['Transaction Id', 'Patient Name', 'Dept', 'TID date', 'Claim', 'Status', 'Days'], b.queried.map(st));
    add('Rejected', ['Transaction Id', 'Patient Name', 'Dept', 'TID date', 'Claim', 'Status', 'Days'], b.rejected.map(st));
    return wb;
  }

  const api = { build, paymentMonths, workbook, daysBetween };
  root.PJPay = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
