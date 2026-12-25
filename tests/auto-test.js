// Automatic replies, appeals, deadlines and notifications (autologic.js). Synthetic data only.
const A = require('../autologic.js');
let n = 0, good = 0;
const ok = (t, p, info) => { n++; if (p) good++; console.log((p ? 'PASS  ' : 'FAIL  ') + t + (p ? '' : '  ' + JSON.stringify(info))); };
const today = '2026-12-24';
const T1 = '2026120110101010', T2 = '2026120210101011', T3 = '2026120310101012', T4 = '2026120410101013';
const hos = (total, x) => Object.assign({ total, consults: 1, dupItems: [], doctor: 'DR.TEST ONE', cats: { CONSULT: 350, LAB: total - 350 } }, x);
const Q = (text, x) => Object.assign({ tid: T1, name: 'Test A', amount: 850, qDate: '2026-12-14', dept: 'OPD', texts: [{ date: '2026-12-14', text }] }, x);

// ---- reply ----
let d = A.draftReply(Q('Please attach final itemized bill'), hos(850), []);
ok('A1 no document -> not ready, asks for the bill', !d.ready && /attach karein/.test(d.text) && d.need[0].key === 'bill', d);
d = A.draftReply(Q('Please attach final itemized bill'), hos(850), [{ name: 'b.pdf', type: 'bill' }]);
ok('A2 bill attached and equal -> ready, says the total', d.ready && /Rs\. 850/.test(d.text) && /same as the amount claimed/.test(d.text), d);
d = A.draftReply(Q('Please attach final itemized bill'), hos(900), [{ name: 'b.pdf', type: 'bill' }]);
ok('A3 bill and claim differ -> stopped, no false "same amount"', d.stop && !d.ready && !/same as/.test(d.text), d);
d = A.draftReply(Q('Please attach final itemized bill'), null, [{ name: 'b.pdf', type: 'bill' }]);
ok('A4 no Hospedia bill -> does not claim the totals match', !/same as/.test(d.text) && d.ready, d);
d = A.draftReply(Q('Same package billed multiple times'), hos(850, { dupItems: ['CBC'] }), [{ name: 'b.pdf', type: 'bill' }]);
ok('A5 really billed twice -> stopped', d.stop && !d.ready && /CBC/.test(d.text), d);
d = A.draftReply(Q('Chief complaints and duration not mentioned on prescription'), hos(850), [{ type: 'rx' }]);
ok('A6 complaints unknown -> blank', !d.ready && d.blanks.length === 1, d);
d = A.draftReply(Q('Chief complaints and duration not mentioned on prescription'), hos(850), [{ type: 'rx' }], { complaints: 'Knee pain since 10 days' });
ok('A7 complaints typed -> ready', d.ready && /Knee pain since 10 days/.test(d.text), d);
ok('A8 "prescription not available" is not a lab query', A.classify('Prescription is not available').map((k) => k.key).join() === 'rx', A.classify('Prescription is not available').map((k) => k.key));
d = A.draftReply(Q('Doctor signature and stamp missing'), hos(850), [{ type: 'rx' }]);
ok('A9 signature is never claimed unless a person checked it', !d.ready && !/signature and seal of/.test(d.text), d);
d = A.draftReply(Q('kindly explain'), hos(850), [{ type: 'bill' }]);
ok('A10 unknown query -> person writes', !d.ready && d.kinds[0].key === 'other', d);
d = A.draftReply(Q('', { texts: [] }), hos(850), [{ type: 'bill' }]);
ok('A11 text not read yet -> not ready', !d.ready, d);
ok('A12 portal-safe text', A.portalSafe('Rs. 1,250 (X-ray/USG) & bill, ok') === 'Rs. 1250 X-ray USG and bill ok', A.portalSafe('Rs. 1,250 (X-ray/USG) & bill, ok'));
ok('A13 document type from file name', ['x_bill.pdf', 'OPD-slip.jpg', 'USG report.pdf', 'discharge summary.pdf', 'preauth.pdf', 'abc.pdf'].map(A.guessDoc).join() === 'bill,rx,report,discharge,preauth,other', ['x_bill.pdf', 'OPD-slip.jpg', 'USG report.pdf', 'discharge summary.pdf', 'preauth.pdf', 'abc.pdf'].map(A.guessDoc));
ok('A14 scan file -> TID by name, folder, MR no.', A.fileTid('scan/' + T1 + '_bill.pdf', new Set([T1])) === T1 && A.fileTid(T2 + '/bill.pdf', new Set([T2])) === T2 && A.fileTid('MR501 bill.pdf', new Set([T1]), { MR501: T1 }) === T1 && A.fileTid('other.pdf', new Set([T1])) === '');

// ---- cases ----
const rec = (tid, status, x) => Object.assign({ tid, name: 'Test ' + tid.slice(-2), dept: 'OPD', status, amount: 850, created: '2026-12-01' }, x);
let s = { today, records: { [T1]: rec(T1, 'Claim under process'), [T2]: rec(T2, 'Claim Rejected by CU', { remark: 'Documents not attached' }) }, queries: { [T1]: Q('Attach bill') }, payments: {}, cases: {} };
let r = A.sync(s);
ok('B1 query + reject make two cases and two events', Object.keys(r.cases).sort().join() === 'query:' + T1 + ',rejected:' + T2 && r.events.length === 2, r);
s.cases = r.cases;
ok('B2 same data again -> nothing new', A.sync(s).events.length === 0);
ok('B3 query due 15 days after the query', A.dueOf(r.cases['query:' + T1]) === '2026-12-29', A.dueOf(r.cases['query:' + T1]));
const prof = { name: 'Test Hospital', sign: 'Test Person, Manager' };
let k = r.cases['rejected:' + T2];
let a = A.draftAppeal(k, { today, h: hos(850) }, [], prof);
ok('B4 appeal without documents is not ready', !a.ready && a.reason.key === 'docs', a);
a = A.draftAppeal(k, { today, h: hos(850) }, [{ type: 'bill' }, { type: 'rx' }], prof);
ok('B5 appeal with documents is ready and lists them', a.ready && /final itemized bill, OPD prescription/.test(a.letter) && /1\. Final itemized bill/.test(a.letter), a);
a = A.draftAppeal(k, { today, h: hos(850) }, [{ type: 'bill' }], {});
ok('B6 hospital name not set -> not ready', !a.ready && a.blanks.length === 2, a.blanks);
a = A.draftAppeal(Object.assign({}, k, { remark: 'Claim submitted late beyond 72 hours' }), { today, h: hos(850) }, [{ type: 'bill' }], prof);
ok('B7 late claim: tool never makes up the reason', a.reason.key === 'late' && !a.ready && /\[Claim late kyon hua\?\]/.test(a.letter), a);
a = A.draftAppeal(Object.assign({}, k, { remark: 'Duplicate claim' }), { today, h: hos(850, { dupItems: ['CBC'] }) }, [{ type: 'bill' }], prof);
ok('B8 real duplicate -> advised not to appeal', a.stop && !a.ready && /mat bhejein/.test(a.advice), a);

// ---- three rounds ----
const id = 'rejected:' + T2;
const step = (status) => { s.records[T2] = rec(T2, status); const x = A.sync(s); s.cases = x.cases; return x; };
s.cases[id] = A.markSent(s.cases[id], today);
ok('C1 sent, still "rejected" on the portal -> stays sent', (step('Claim Rejected by CU'), s.cases[id].state === 'sent' && s.cases[id].round === 1));
ok('C2 portal takes it up -> review', (step('Claim under process'), s.cases[id].state === 'review'));
r = step('Claim Rejected by CU');
ok('C3 rejected again -> round 2 draft', s.cases[id].round === 2 && s.cases[id].state === 'todo' && r.events[0].type === 'again', s.cases[id]);
a = A.draftAppeal(s.cases[id], { today, h: hos(850) }, [{ type: 'bill' }], prof);
ok('C4 round 2 letter names the earlier appeal', /second request\. Earlier appeal filed on 24-12-2026/.test(a.letter), a.letter);
for (let i = 0; i < 2; i++) { s.cases[id] = A.markSent(s.cases[id], today); step('under process'); step('Rejected'); }
ok('C5 after round 3 it stops', s.cases[id].state === 'lost' && s.cases[id].round === 3, s.cases[id]);
s.cases[id] = Object.assign({}, s.cases[id], { state: 'sent', round: 1 });
s.payments[T2] = { tid: T2, cols: { 'Claim Amount': '850', 'Approved Amount': '850', 'Paid Amount': '765', 'UTR No': 'UTR12345678', 'Payment Status': 'Paid' } };
r = step('Claim paid');
ok('C6 paid -> won with the amount', s.cases[id].state === 'won' && s.cases[id].got === 765, s.cases[id]);

// ---- less paid ----
const P = (tid, claim, app) => ({ tid, cols: { 'Claim Amount': String(claim), 'Approved Amount': String(app), 'Paid Amount': String(app * 0.9), 'TDS': String(app * 0.1), 'UTR No': 'UTR99999999', 'Payment Status': 'Paid' } });
r = A.sync({ today, records: { [T3]: rec(T3, 'Paid', { dept: 'IPD', amount: 10000 }), [T4]: rec(T4, 'Paid', { amount: 500 }) }, payments: { [T3]: P(T3, 10000, 8000), [T4]: P(T4, 500, 400) }, cases: {} });
ok('D1 IPD less paid -> appeal; TDS is not counted as less', r.cases['less:' + T3].less === 2000 && r.cases['less:' + T3].state === 'todo', r.cases);
ok('D2 OPD less paid -> only information (portal has no such appeal)', r.cases['less:' + T4].state === 'info' && r.events.length === 1, r.events);

// ---- list + notifications ----
s = { today, cases: { a: { id: 'query:' + T1, kind: 'query', tid: T1, state: 'todo', round: 1, qDate: '2026-12-10', amount: 500 }, b: { id: 'rejected:' + T2, kind: 'rejected', tid: T2, state: 'todo', round: 1, openedAt: today, amount: 9000 } }, uploads: {} };
ok('E1 most urgent first, days left right', A.tasks(s)[0].tid === T1 && A.tasks(s)[0].left === 1, A.tasks(s));
let m = A.notify([], A.reminders(s), 1);
ok('E2 reminder only for the query that is near', m.pop.length === 1 && /1 din baaki/.test(m.pop[0].title), m.pop);
ok('E3 same reminder not repeated on the same day', A.notify(m.inbox, A.reminders(s), 2).fresh === 0);
m = A.notify([], Array.from({ length: 40 }, (_, i) => ({ id: 'x' + i, type: 'rejected', tid: 'T' + i, title: 't', body: 'b' })), 1);
ok('E4 40 rejects -> one pop-up, not 40', m.pop.length === 1 && /^40 /.test(m.pop[0].title) && m.inbox.length === 40, m.pop);
ok('E5 WhatsApp text has no patient name', !/Test/.test(A.shareText(Object.assign({}, s, { cases: { a: Object.assign({}, s.cases.a, { name: 'Test A' }) } }))));
ok('E6 settings: empty / wrong values fall back', A.rulesOf({ queryDays: '', maxRounds: 'x', appealDays: 5 }).queryDays === 15 && A.rulesOf({ maxRounds: 'x' }).maxRounds === 3 && A.rulesOf({ appealDays: 5 }).appealDays === 5);
console.log('\n' + good + '/' + n + ' passed'); process.exit(good === n ? 0 : 1);
