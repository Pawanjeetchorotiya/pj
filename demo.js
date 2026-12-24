/* PJ RGHS One - sample data for trying the tool. All names, TIDs and amounts are made up. Kept in memory only, never saved with real data. */
(function (root) {
  'use strict';
  const AU = root.PJAuto;
  root.PJDemo = function () {
    const today = AU.isoOf(new Date()), back = (n) => AU.addDays(today, -n);
    let n = 0; const tidOf = (days) => back(days).replace(/-/g, '') + ('10' + String(11 + n * 3).slice(-2) + '4' + (n % 10) + '0' + (++n % 10)).padEnd(8, '7').slice(0, 8);
    const s = { settings: {}, profile: { name: 'Namuna Hospital', id: 'DEMO-001', addr: 'Jaipur, Rajasthan', phone: '', sign: 'Claim Incharge' }, queries: {}, uploads: {}, cases: {}, inbox: [], pjRows: [] };
    const put = (pre, tid, v) => { const k = pre + ':' + tid.slice(0, 4) + '-' + tid.slice(4, 6); (s[k] = s[k] || {})[tid] = v; };
    const rec = (days, name, dept, amount, status, x) => { const tid = tidOf(days); put('r', tid, Object.assign({ tid, name, dept, amount, status, created: tid.slice(0, 4) + '-' + tid.slice(4, 6) + '-' + tid.slice(6, 8), gender: '', age: '', card: '', remark: '' }, x)); return tid; };
    const bill = (tid, total, lines, x) => put('h', tid, Object.assign({ tid, total, date: '', mr: 'MR' + tid.slice(-5), doctor: 'DR NAMUNA VERMA', consults: 1, special: 0, dupItems: [], cats: lines.reduce((o, l) => { o[l[2]] = (o[l[2]] || 0) + l[1]; return o; }, {}), lines: lines.map((l) => ({ i: l[0], a: l[1], c: l[2] })) }, x));
    const query = (tid, days, text, x) => { const r = s['r:' + tid.slice(0, 4) + '-' + tid.slice(4, 6)][tid]; s.queries[tid] = Object.assign({ tid, name: r.name, amount: r.amount, dept: r.dept, qDate: back(days), status: 'Pending with Hospital From TPA', texts: [{ date: back(days), text, by: 'TPA' }] }, x); };
    let t;
    t = rec(24, 'Kamla Devi', 'OPD', 1036, 'Query raised by TPA'); bill(t, 1036, [['CONSULTATION', 350, 'CONSULT'], ['USG WHOLE ABDOMEN', 560, 'USG'], ['CBC', 126, 'LAB']]); query(t, 13, 'Kindly attach final itemized bill and USG report with film.');
    t = rec(20, 'Ramesh Kumar', 'OPD', 769, 'Query raised by TPA'); bill(t, 769, [['CONSULTATION', 350, 'CONSULT'], ['X-RAY KNEE AP/LAT', 293, 'X RAY'], ['CBC', 126, 'LAB']]); query(t, 9, 'Prescription not readable. Mention chief complaints with duration.');
    t = rec(18, 'Shanti Bai', 'IPD', 24500, 'Query raised by CU'); bill(t, 24500, [['PACKAGE', 24500, 'OTHERS']]); query(t, 5, 'Discharge summary and treatment notes required.', { status: 'Pending with Hospital From CU' });
    t = rec(12, 'Mohan Lal', 'OPD', 476, 'Query raised by TPA'); bill(t, 350, [['CONSULTATION', 350, 'CONSULT']]); query(t, 3, 'Claimed amount does not match with bill.');
    t = rec(33, 'Geeta Sharma', 'IPD', 38200, 'Claim rejected by TPA', { remark: 'Documents not attached' }); bill(t, 38200, [['PACKAGE', 38200, 'OTHERS']]);
    t = rec(30, 'Suresh Meena', 'OPD', 1466, 'Claim rejected by CU', { remark: 'Clinical justification for CT not given' }); bill(t, 1466, [['CT SCAN', 1466, 'CT SCAN']]);
    t = rec(41, 'Parvati Devi', 'DC', 13400, 'Payment done'); bill(t, 13400, [['DAY CARE PACKAGE', 13400, 'OTHERS']]);
    put('p', t, { tid: t, cols: { 'Hospital Claim Amount': '13400', 'CU Approved Amount': '10900', 'TDS': '218', 'Final Amount': '10682', 'UTR No': 'DEMO0004411', 'Payment Date': AU.dmy(back(6)), 'Payment Status': 'Paid', 'TPA Remark': 'Implant cost restricted' } });
    [['Om Prakash', 1210, 52], ['Lalita Jain', 640, 50], ['Bhanwar Singh', 21800, 58], ['Sunita Yadav', 893, 47], ['Harish Soni', 560, 45]].forEach((x, i) => { const d = rec(x[2], x[0], i === 2 ? 'IPD' : 'OPD', x[1], 'Payment done'); bill(d, x[1], [['BILL', x[1], 'OTHERS']]); put('p', d, { tid: d, cols: { 'Hospital Claim Amount': String(x[1]), 'CU Approved Amount': String(x[1]), 'TDS': String(Math.round(x[1] * 0.02)), 'Final Amount': String(x[1] - Math.round(x[1] * 0.02)), 'UTR No': 'DEMO000' + (4400 + i), 'Payment Date': AU.dmy(back(6 + i)), 'Payment Status': 'Paid' } }); });
    [['Radha Gupta', 350, 2], ['Vijay Saini', 910, 1]].forEach((x) => { const d = rec(x[2], x[0], 'OPD', x[1], 'Claim to be submitted by hospital'); s.uploads[d] = { tid: d, name: x[0], amount: x[1], date: back(x[2]) }; });
    // an appeal that was filed, and one that was won
    const a1 = rec(48, 'Kishan Lal', 'IPD', 18750, 'Claim rejected by TPA', { remark: 'Late submission' }), a2 = rec(60, 'Manju Rathore', 'IPD', 27600, 'Payment done');
    s.cases['rejected:' + a1] = { id: 'rejected:' + a1, kind: 'rejected', tid: a1, name: 'Kishan Lal', dept: 'IPD', amount: 18750, created: back(48), remark: 'Late submission', round: 2, state: 'sent', openedAt: back(6), sentAt: [back(19), back(3)], facts: {} };
    s.cases['rejected:' + a2] = { id: 'rejected:' + a2, kind: 'rejected', tid: a2, name: 'Manju Rathore', dept: 'IPD', amount: 27600, got: 27048, created: back(60), remark: 'Discharge summary not clear', round: 1, state: 'won', closedAt: back(4), openedAt: back(30), sentAt: [back(28)], facts: {} };
    s.queriesAt = Date.now() - 1500000;
    return s;
  };
})(typeof self !== 'undefined' ? self : globalThis);
