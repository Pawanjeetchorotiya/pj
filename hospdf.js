/* PJ RGHS One - Hospedia "PATIENT INVOICE DETAIL REPORT" (PDF, panel RGHS NEW) -> bill lines -> OPD sheet and Daycare sheet.
   The PDF has no TID column. It is grouped:  (MR-26-066377) Mr. NAME [TID sometimes]  ->  OPD-APPOINTMENT / OPD-LAB / OPD-OTHERS /
   OPD-PROCEDURE / CR / DR  ->  Date | Bill No. | Item Name | Quantity | Rate | Gross | Discount | Amount | User Name
   Pure logic (no browser APIs): Node tests feed it text lines; the extension page feeds it lines made by pdf.js. */
(function (root) {
  'use strict';
  const clean = (s) => String(s == null ? '' : s).replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();
  const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const pad = (n) => String(n).padStart(2, '0');
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function dmyIso(s) { const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(s || ''); return m && MON[m[2].toLowerCase()] ? m[3] + '-' + pad(MON[m[2].toLowerCase()]) + '-' + pad(m[1]) : ''; }

  const RX_LINE = /^(\d{1,2}-[A-Za-z]{3}-\d{4})\s+([A-Z]{2,4}\/[\w\/\-]+)\s+(.+?)\s+(-?\d+(?:\.\d+)?)\s+(-?[\d,]+\.\d{2})\s+(-?[\d,]+\.\d{2})\s+(-?[\d,]+\.\d{2})\s+(-?[\d,]+\.\d{2})(?:\s+(.*))?$/;
  const RX_PATIENT = /^\((MR[\-\/][\w\-\/]+)\)\s*(.*?)\s*(?:\b(20\d{11,15})\b)?\s*$/;
  const RX_CAT = /^(OPD-[A-Z ]+|IPD-[A-Z ]+|CR|DR|[A-Z][A-Z]+-[A-Z ]+)$/;
  const RX_RANGE = /From\s*:\s*(\d{1,2}-[A-Za-z]{3}-\d{4})\s*To\s*:\s*(\d{1,2}-[A-Za-z]{3}-\d{4})/i;

  /** text lines (one string per printed line) -> {from, to, panel, lines:[...], patients, skipped} */
  function parseText(textLines) {
    const out = { from: '', to: '', panel: '', lines: [], patients: 0, skipped: [] };
    let pat = null, cat = '';
    for (const raw of textLines || []) {
      const s = clean(raw);
      if (!s) continue;
      let m;
      if (!out.from && (m = RX_RANGE.exec(s))) { out.from = dmyIso(m[1]); out.to = dmyIso(m[2]); continue; }
      if (/Total\s*:/i.test(s) || /^Date\s+Bill No/i.test(s) || /^(Printed Date|Page \d+|PATIENT INVOICE DETAIL REPORT|Role Name)/i.test(s)) continue;
      if ((m = RX_PATIENT.exec(s))) { pat = { mr: m[1], name: clean(m[2]), tid: m[3] || '' }; cat = ''; out.patients++; continue; }
      if ((m = RX_LINE.exec(s))) {
        if (!pat) { out.skipped.push(s); continue; }
        out.lines.push({
          mr: pat.mr, name: pat.name, tidHint: pat.tid, cat: cat || '', date: dmyIso(m[1]), bill: m[2], item: clean(m[3]),
          qty: num(m[4]), rate: num(m[5]), gross: num(m[6]), disc: num(m[7]), amount: num(m[8]), user: clean(m[9] || '')
        });
        continue;
      }
      if (RX_CAT.test(s) && s.length < 40) { cat = s; continue; }
      if (/^[A-Z][A-Z ]{2,30}$/.test(s)) { out.panel = out.panel || s; continue; } // "RGHS NEW"
      // a long item name wraps to the next printed line
      const last = out.lines[out.lines.length - 1];
      if (last && pat && last.mr === pat.mr && !/\d+\.\d{2}/.test(s) && s.length < 80) { last.item = clean(last.item + ' ' + s); continue; }
      out.skipped.push(s);
    }
    return out;
  }

  /** pdf.js text items of one page -> printed lines (items on the same y joined left to right) */
  function linesFromItems(items) {
    const rows = [];
    for (const it of items || []) {
      const str = it.str;
      if (str == null || str === '' || !String(str).trim()) continue;
      const x = it.transform ? it.transform[4] : it.x, y = it.transform ? it.transform[5] : it.y;
      let row = rows.find((r) => Math.abs(r.y - y) < 2.5);
      if (!row) { row = { y, parts: [] }; rows.push(row); }
      row.parts.push({ x, s: str });
    }
    rows.sort((a, b) => b.y - a.y);
    return rows.map((r) => r.parts.sort((a, b) => a.x - b.x).map((p) => p.s).join('  '));
  }

  /* ---------- OPD or Daycare ---------- */
  // RGHS books these as Day Care TIDs (pre-auth, one TID per session / day): physiotherapy 1240-1252, dialysis, phaco, chemo
  const RX_DAYCARE = /dialysis|haemodialysis|hemodialysis|phaco|daycare|day care|chemo|ultrasonic therapy|shortwave diathermy|\bswd\b|electrical stimulation|infrared|hot pack|wax bath|\btraction\b|\bift\b|\btens\b|interferential|-12(4\d|5[0-2])\s*$/i;
  function deptOf(line) {
    if (RX_DAYCARE.test(line.item)) return 'DC';
    if (/^IPB\//.test(line.bill)) return 'IPD';
    return 'OPD';
  }

  /* ---------- names ---------- */
  const TITLES = /\b(mr|mrs|ms|miss|master|baby|bby|smt|shri|sh|kumari|km|dr|late)\b\.?/gi;
  function nameKey(n) { return clean(n).toLowerCase().replace(/\b20\d{11,15}\b/g, ' ').replace(TITLES, ' ').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function nameScore(a, b) {
    const A = nameKey(a), B = nameKey(b);
    if (!A || !B) return 0;
    if (A === B) return 1;
    const ta = A.split(' '), tb = B.split(' ');
    const sb = new Set(tb);
    let hit = 0;
    for (const t of ta) if (sb.has(t) || tb.some((u) => u.length > 3 && t.length > 3 && (u.indexOf(t) === 0 || t.indexOf(u) === 0))) hit++;
    const s1 = hit / Math.max(ta.length, tb.length);
    const ca = A.replace(/ /g, ''), cb = B.replace(/ /g, '');
    const s2 = 1 - lev(ca, cb) / Math.max(ca.length, cb.length);
    return Math.max(s1, s2);
  }
  function lev(a, b) {
    const m = a.length, n = b.length;
    if (!m || !n) return Math.max(m, n);
    let p = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const c = [i];
      for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      p = c;
    }
    return p[n];
  }
  const isoMinus = (iso, d) => new Date(Date.parse(iso + 'T00:00:00Z') - d * 86400000).toISOString().slice(0, 10);
  const isoToMdy = (iso) => iso ? +iso.slice(5, 7) + '/' + +iso.slice(8, 10) + '/' + iso.slice(0, 4) : '';

  /**
   * OPD: bill lines -> {byTid: {tid: summary like DailySheet.hospediaSummary}, unmatched:[visit]}.
   * A visit = same MR no. + same bill date. It goes to the RGHS OPD TID of the same patient made that day
   * (or up to 3 days before - lab done after the consultation). A TID written after the name in Hospedia wins.
   */
  function matchOpd(lines, records, opt) {
    opt = opt || {};
    const DS = root.DailySheet;
    const recs = (Array.isArray(records) ? records : Object.values(records || {})).filter((r) => r && r.tid && (!r.dept || r.dept === 'OPD'));
    const byDate = {};
    recs.forEach((r) => { const d = r.created || DS.tidDate(r.tid); (byDate[d] = byDate[d] || []).push(r); });
    const tidSet = new Set(recs.map((r) => r.tid));
    const visits = {};
    for (const l of lines || []) {
      if (deptOf(l) !== 'OPD') continue;
      if (!l.amount && !l.gross) continue;
      const k = l.mr + '|' + l.date;
      const v = visits[k] || (visits[k] = { mr: l.mr, name: l.name, tidHint: l.tidHint, date: l.date, lines: [] });
      v.lines.push(l);
    }
    const byTid = {}, unmatched = [];
    const owner = {}; // tid -> MR no. that took it (two patients with the same name on one day must not share a TID)
    const vlist = Object.values(visits).sort((a, b) => a.date.localeCompare(b.date) || (b.lines.some((l) => /APPOINT/.test(l.cat)) ? 1 : 0) - (a.lines.some((l) => /APPOINT/.test(l.cat)) ? 1 : 0));
    for (const v of vlist) {
      let tid = '', score = null;
      const total = r2(v.lines.reduce((s, l) => s + l.amount, 0));
      if (v.tidHint && tidSet.has(v.tidHint)) { tid = v.tidHint; score = 1; }
      if (!tid) {
        const hasConsult = v.lines.some((l) => /APPOINT/.test(l.cat));
        for (let back = 0; back <= (hasConsult ? 0 : 3) && !tid; back++) {
          const cands = [];
          for (const r of byDate[isoMinus(v.date, back)] || []) {
            const sc = nameScore(v.name, r.name);
            if (sc >= (opt.minScore || 0.72)) cands.push({ r, sc });
          }
          if (!cands.length) continue;
          const top = Math.max(...cands.map((c) => c.sc));
          const near = cands.filter((c) => c.sc >= top - 0.05);
          // prefer: a TID this patient already has > a TID nobody has > same amount > best name
          near.sort((x, y) => (owner[y.r.tid] === v.mr) - (owner[x.r.tid] === v.mr) || (!owner[y.r.tid]) - (!owner[x.r.tid]) ||
            (Math.abs(y.r.amount - total) < 1) - (Math.abs(x.r.amount - total) < 1) || y.sc - x.sc);
          const pick = near[0];
          if (owner[pick.r.tid] && owner[pick.r.tid] !== v.mr && near.length === 1 && Math.abs(pick.r.amount - total) >= 1) continue;
          tid = pick.r.tid; score = r2(pick.sc);
        }
      }
      if (!tid) { if (total) unmatched.push({ mr: v.mr, name: v.name, date: v.date, total, items: v.lines.map((l) => l.item + ' ₹' + l.amount).join(', ') }); continue; }
      owner[tid] = owner[tid] || v.mr;
      const b = byTid[tid] || (byTid[tid] = { tid, mr: v.mr, name: v.name, date: v.date, lines: [], score: 1, days: new Set(), mrs: new Set() });
      b.lines = b.lines.concat(v.lines);
      b.score = Math.min(b.score, score == null ? 1 : score);
      b.days.add(v.date); b.mrs.add(v.mr);
    }
    const out = {};
    for (const tid of Object.keys(byTid)) {
      const b = byTid[tid];
      const items = b.lines.map((l) => ({ mr: l.mr, patient: l.name, date: isoToMdy(l.date), type: /APPOINT/.test(l.cat) ? 'APPOINTMENT' : /LAB/.test(l.cat) ? 'LAB' : l.cat, tid, item: l.item, amount: l.amount }));
      const s = DS.hospediaSummary(items)[tid] || { tid, total: 0, cats: {}, lines: [] };
      Object.assign(s, { src: 'pdf', score: b.score, days: b.days.size, mrs: b.mrs.size, date: b.date, mr: b.mr, patient: b.name });
      out[tid] = s;
    }
    return { byTid: out, unmatched };
  }

  /**
   * Daycare sheet (patient-wise): Hospedia daycare bills (sessions = quantity) against RGHS Day Care TIDs of the same patient.
   */
  function buildDaycare(opt) {
    const ym = opt.month;
    const DS = root.DailySheet;
    const lines = (opt.lines || []).filter((l) => deptOf(l) === 'DC' && (l.date || '').slice(0, 7) === ym);
    const recs = (Array.isArray(opt.records) ? opt.records : Object.values(opt.records || {}))
      .filter((r) => r && r.tid && r.dept === 'DC' && DS.monthOf(r.created || DS.tidDate(r.tid)) === ym);
    const pats = {};
    for (const l of lines) {
      const p = pats[l.mr] || (pats[l.mr] = { mr: l.mr, name: l.name, billed: 0, items: {}, dates: new Set(), tids: [] });
      p.billed = r2(p.billed + l.amount);
      const key = l.item;
      const it = p.items[key] || (p.items[key] = { qty: 0, amount: 0 });
      it.qty += l.qty; it.amount = r2(it.amount + l.amount);
      p.dates.add(l.date);
    }
    const used = new Set();
    for (const r of recs) {
      let best = null, bs = 0;
      for (const p of Object.values(pats)) { const sc = nameScore(p.name, r.name); if (sc > bs) { bs = sc; best = p; } }
      if (best && bs >= 0.72) { best.tids.push(r); used.add(r.tid); }
    }
    const rows = Object.values(pats).map((p) => {
      const claimedT = p.tids.filter((r) => r.amount > 0), pendT = p.tids.filter((r) => !(r.amount > 0));
      const claimed = r2(claimedT.reduce((s, r) => s + r.amount, 0));
      const sessions = Math.max(0, ...Object.values(p.items).map((x) => x.qty));
      return {
        mr: p.mr, name: p.name, sessions, billed: p.billed, dates: Array.from(p.dates).sort(),
        items: Object.keys(p.items).map((k) => k + ' ×' + p.items[k].qty + ' = ₹' + p.items[k].amount).join('; '),
        tids: p.tids.map((r) => r.tid), claimedTids: claimedT.length, claimed, pendingTids: pendT.length,
        pendingList: pendT.map((r) => ({ tid: r.tid, status: r.status, created: r.created })),
        diff: r2(p.billed - claimed),
        status: !p.tids.length ? 'No RGHS TID' : pendT.length ? 'Claim pending' : Math.abs(p.billed - claimed) > 0.009 ? 'Amount differs' : 'OK'
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
    const orphan = recs.filter((r) => !used.has(r.tid)).map((r) => ({ tid: r.tid, name: r.name, created: r.created, amount: r.amount, status: r.status }));
    const sum = (k) => r2(rows.reduce((s, x) => s + (x[k] || 0), 0));
    return { month: ym, rows, orphan, totals: { patients: rows.length, sessions: sum('sessions'), billed: sum('billed'), claimed: sum('claimed'), claimedTids: sum('claimedTids'),
      pendingTids: sum('pendingTids'), orphanPending: orphan.filter((r) => !(r.amount > 0)).length, diff: sum('diff') } };
  }

  function daycareWorkbook(X, d) {
    const wb = X.utils.book_new();
    const head = ['Patient Name', 'MR No.', 'Bill dates', 'Sessions', 'Hospedia items', 'Hospedia billed', 'RGHS Day Care TIDs', 'Claimed TIDs', 'Claimed amount', 'Pending TIDs (not claimed)', 'DIFF', 'Status'];
    const dmy = (x) => x.split('-').reverse().join('-');
    const aoa = [head].concat(d.rows.map((r) => [r.name, r.mr, r.dates.map(dmy).join(', '), r.sessions, r.items, r.billed, r.tids.join(', '), r.claimedTids, r.claimed,
      r.pendingList.map((p) => p.tid).join(', '), r.diff, r.status]));
    aoa.push([], ['Total', '', '', d.totals.sessions, '', d.totals.billed, '', d.totals.claimedTids, d.totals.claimed, d.totals.pendingTids, d.totals.diff]);
    const ws = X.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 24 }, { wch: 15 }, { wch: 26 }, { wch: 9 }, { wch: 60 }, { wch: 13 }, { wch: 40 }, { wch: 11 }, { wch: 13 }, { wch: 40 }, { wch: 10 }, { wch: 16 }];
    X.utils.book_append_sheet(wb, ws, 'Daycare');
    if (d.orphan.length) {
      const o = X.utils.aoa_to_sheet([['Transaction Id', 'Patient Name', 'TID date', 'Claim amount', 'Status']].concat(d.orphan.map((r) => [String(r.tid), r.name, r.created ? dmy(r.created) : '', r.amount, r.status])));
      o['!cols'] = [{ wch: 19 }, { wch: 24 }, { wch: 12 }, { wch: 12 }, { wch: 30 }];
      X.utils.book_append_sheet(wb, o, 'RGHS DC no Hospedia bill');
    }
    return wb;
  }

  const api = { parseText, linesFromItems, deptOf, nameKey, nameScore, matchOpd, buildDaycare, daycareWorkbook, dmyIso, RX_DAYCARE };
  root.HosPdf = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
