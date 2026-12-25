/* PJ RGHS One - claim query logic (pure: no browser APIs, so Node tests can run it).
   Turns the rows of the RGHS "Claim Query Panel" into a work list:
     - what kind of query it is (itemized bill, chief complaints, package repeated, report, ...)
     - what to attach and a reply you can edit
     - a check against the Hospedia bill of the same TID (amount, consultations, items billed twice) */
(function (root) {
  'use strict';
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const hk = (h) => clean(h).toLowerCase().replace(/[^a-z0-9]/g, '');
  const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const pad = (n) => String(n).padStart(2, '0');

  /** "07-11-2026 09:40:12 PM" | "07-11-2026" -> "2026-11-07" */
  function dmyToIso(s) {
    const m = /(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/.exec(String(s || ''));
    return m ? m[3] + '-' + pad(m[2]) + '-' + pad(m[1]) : '';
  }

  // RGHS query panel status codes (select #qpStatus) - the ones that need the hospital
  const STATUS = {
    1: 'Pending with TPA', 2: 'Pending with Hospital From TPA', 8: 'Pending with CU', 7: 'Pending with Hospital From CU',
    20: 'Audit Claim Query Pending with TPA', 21: 'Audit Claim Query Pending with Hospital'
  };
  const HOSPITAL_STATUSES = [2, 7, 21];
  const DEPTS = { 2: 'OPD', 1: 'IPD/DC' };

  /** list table (S. No. | Transaction Id | Patient Name | RGHS Card Number | Mobile No. | Status | Query Date | Hospital Claim Amount) */
  function rowsFromList(headers, rows, extra) {
    const H = (headers || []).map(hk);
    const at = (re) => H.findIndex((h) => re.test(h));
    const c = { tid: at(/^transactionid$|^tid/), name: at(/patientname|beneficiaryname/), card: at(/cardn/), status: at(/status/), date: at(/querydate|date/), amount: at(/amount/) };
    if (c.tid < 0) return [];
    const out = [];
    for (const r of rows || []) {
      const tid = clean(r[c.tid]).replace(/\.0+$/, '');
      if (!/\d{8,}/.test(tid)) continue;
      out.push(Object.assign({
        tid,
        name: c.name >= 0 ? clean(r[c.name]) : '',
        card: c.card >= 0 ? clean(r[c.card]) : '',
        status: c.status >= 0 ? clean(r[c.status]) : '',
        qDateRaw: c.date >= 0 ? clean(r[c.date]) : '',
        qDate: c.date >= 0 ? dmyToIso(r[c.date]) : '',
        amount: c.amount >= 0 ? num(r[c.amount]) : 0
      }, extra || {}));
    }
    return out;
  }

  /** detail table (Transaction Id | Query Date | Query | Created By | View Document) -> [{date, text, by}] for one TID */
  function textsFromDetail(headers, rows, tid) {
    const H = (headers || []).map(hk);
    const ci = (re) => H.findIndex((h) => re.test(h));
    const c = { tid: ci(/transactionid|^tid/), date: ci(/date/), q: ci(/^query$|querytext|remark|querydetail/), by: ci(/createdby|by$/) };
    if (c.q < 0) c.q = H.findIndex((h, i) => /query/.test(h) && i !== c.date);
    if (c.q < 0) return [];
    const out = [];
    for (const r of rows || []) {
      if (tid && c.tid >= 0 && clean(r[c.tid]) && clean(r[c.tid]) !== tid) continue;
      const text = clean(r[c.q]);
      if (!text) continue;
      out.push({ date: c.date >= 0 ? dmyToIso(r[c.date]) : '', text, by: c.by >= 0 ? clean(r[c.by]) : '' });
    }
    return out;
  }

  /* ---------- what kind of query ---------- */
  const KINDS = [
    { key: 'bill', label: 'Itemized bill', re: /itemi[sz]ed|final\s*(invoice|bill)|bill\s*(matching|as per|amount)|invoice|break\s*-?\s*up|total amount claimed|amount claimed/i,
      attach: 'Final itemized bill (Hospedia) - total must be exactly the amount claimed on the portal',
      reply: (q) => 'Final itemized bill is attached. The bill total is Rs. ' + q.amountText + ', the same as the amount claimed on the portal.' },
    { key: 'complaint', label: 'Chief complaints', re: /chief\s*complain|complaint|duration|readable|legible|illegible|clear\s*prescription|prescription/i,
      attach: 'Clear OPD prescription (slip) with chief complaints and their duration written by the doctor',
      reply: () => 'Clear and readable OPD prescription is attached. Chief complaints: ____ since ____ days.' },
    { key: 'repeat', label: 'Package repeated', re: /multiple\s*times|repeated|twice|duplicate|more than once|same package/i,
      attach: 'Prescription showing why the test / consultation was done again, or a corrected bill',
      reply: (q) => q.dups && q.dups.length
        ? 'The item "' + q.dups[0] + '" was billed twice by mistake. Corrected bill is attached and only one is claimed.'
        : 'Each package is for a separate service advised by the doctor (see prescription attached): ____.' },
    { key: 'report', label: 'Report / film', re: /report|film|investigation|\bx-?ray\b|\busg\b|ultra\s*sound|\bct\b|\bmri\b|lab|result/i,
      attach: 'Investigation report(s) and film / image with patient name and date',
      reply: () => 'Investigation report(s) with patient name and date are attached.' },
    { key: 'sign', label: 'Sign / stamp', re: /sign|stamp|seal|signature/i,
      attach: 'Document with doctor sign and hospital stamp',
      reply: () => 'Document with the doctor\'s signature and hospital stamp is attached.' },
    { key: 'doctor', label: 'Doctor details', re: /doctor|rmc|registration|speciality|specialist/i,
      attach: 'Doctor registration (RMC) and speciality proof',
      reply: () => 'Treating doctor details: ____ (RMC No. ____), speciality ____. Proof attached.' },
    { key: 'photo', label: 'Photo / ID', re: /photo|live|identity|id proof|card/i,
      attach: 'Patient photo / RGHS card / ID proof',
      reply: () => 'Patient photo and RGHS card copy are attached.' }
  ];
  function classify(text) {
    const t = clean(text);
    const hits = KINDS.filter((k) => k.re.test(t));
    return hits.length ? hits : [{ key: 'other', label: 'Other', attach: 'Read the query and attach what is asked', reply: () => 'Required document is attached. ____' }];
  }

  /** compare with the Hospedia bill saved for the daily sheet. h = {total, consults, special, dupItems, lines:[{i,a,c}]} */
  function hospediaCheck(q, h) {
    if (!h) return { level: 'none', notes: ['No Hospedia bill saved for this TID. Open the Hospedia report (Panel Wise Invoice Summary) for ' + (q.tidDate || 'that day') + '.'] };
    const notes = [];
    let level = 'ok';
    const diff = r2((q.amount || 0) - (h.total || 0));
    if (q.amount && Math.abs(diff) > 0.009) { level = 'bad'; notes.push('Claimed Rs. ' + q.amount + ' but Hospedia bill is Rs. ' + h.total + ' (difference ' + diff + '). Make the bill and the claim the same before you reply.'); }
    else if (q.amount) notes.push('Hospedia bill Rs. ' + h.total + ' = claimed amount ✓');
    if ((h.consults || 0) > 1) { level = 'bad'; notes.push(h.consults + ' consultations in this TID - only one is allowed.'); }
    if (h.dupItems && h.dupItems.length) { level = 'bad'; notes.push('Billed twice: ' + h.dupItems.join(', ')); }
    if (h.special) notes.push('Special consultation Rs. 350 (code 1A) in this bill.');
    return { level, notes };
  }

  /** one work item for the panel. q = saved query {tid, amount, texts:[...]}, h = Hospedia summary or null */
  function workItem(q, h) {
    const texts = q.texts || [];
    const last = texts.length ? texts[texts.length - 1].text : '';
    const kinds = classify(texts.map((t) => t.text).join(' ') || last);
    const ctx = { amountText: (q.amount || 0).toLocaleString('en-IN'), dups: (h && h.dupItems) || [] };
    return {
      tid: q.tid, name: q.name, amount: q.amount, qDate: q.qDate, dept: q.dept, status: q.status,
      days: q.qDate ? Math.max(0, Math.round((Date.now() - new Date(q.qDate + 'T00:00:00').getTime()) / 86400000)) : '',
      text: last, all: texts,
      kinds: kinds.map((k) => k.label), attach: kinds.map((k) => k.attach),
      reply: kinds.map((k) => k.reply(ctx)).join(' '),
      check: hospediaCheck(q, h),
      lines: h && h.lines ? h.lines : []
    };
  }

  /** WhatsApp / copy text */
  function listText(items, title) {
    const L = [(title || 'RGHS queries waiting for reply') + ' (' + items.length + ')'];
    items.forEach((w, i) => L.push((i + 1) + '. ' + w.tid + ' · ' + (w.name || '') + ' · Rs. ' + (w.amount || 0) + ' · ' + w.kinds.join(', ') + (w.days !== '' ? ' · ' + w.days + ' day(s)' : '')));
    return L.join('\n');
  }

  const api = { STATUS, HOSPITAL_STATUSES, DEPTS, KINDS, rowsFromList, textsFromDetail, classify, hospediaCheck, workItem, listText, dmyToIso };
  root.PJQuery = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
