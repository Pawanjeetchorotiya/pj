/* PJ RGHS One - the automatic part (pure: no browser APIs, Node tests run it).
     1. query  -> reply text, documents needed, ready or not
     2. reject / less paid -> appeal case, letter, up to N rounds
     3. deadlines, the "Aaj ka kaam" list and notifications
   Rule of this file: the reply and the letter say only what the saved data or an attached file shows.
   Anything the tool cannot know becomes a [blank], and a text with a blank is never "ready". */
(function (root) {
  'use strict';
  const req = (n, f) => root[n] || (typeof require !== 'undefined' ? require(f) : null);
  const DS = req('DailySheet', './sheet.js');
  const QL = req('PJQuery', './querylogic.js');
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const inr = (n) => (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const pad = (n) => String(n).padStart(2, '0');
  const isoOf = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const dmy = (s) => (/^\d{4}-\d{2}-\d{2}/.test(s || '') ? s.slice(8, 10) + '-' + s.slice(5, 7) + '-' + s.slice(0, 4) : '');
  const DAY = 86400000;
  const dayNo = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY : null; };
  const addDays = (iso, n) => { const d = dayNo(iso); return d == null ? '' : new Date((d + n) * DAY).toISOString().slice(0, 10); };
  const between = (a, b) => { const x = dayNo(a), y = dayNo(b); return x == null || y == null ? null : y - x; };

  /* ---------- deadlines: every number can be changed in Settings ---------- */
  const RULES = {
    queryDays: { v: 15, label: 'Query ka jawab', unit: 'din', src: 'RGHS ka 2023 reopen notice: 15 din. 2026 ki private guides bhi 15 din batati hain. TAT circular 13-04-2026 se mila lein.' },
    queryWarn: { v: 3, label: 'Query ka reminder kitne din pehle', unit: 'din', src: 'Aapki pasand' },
    appealDays: { v: 7, label: 'Reject / less paid ke baad appeal', unit: 'din', src: 'TMS guide mein reconsideration 7 din likha hai. 2026 ki official date nahi mili, isliye jaldi wali rakhi hai.' },
    appealWait: { v: 7, label: 'Appeal ka status dobara dekhna', unit: 'din', src: 'TMS guide: decision 7 din' },
    maxRounds: { v: 3, label: 'Zyada se zyada appeal', unit: 'baar', src: 'Aapki pasand. 2023 notice ke hisab se ek reopen par ek hi jawab milta hai; agla round tabhi jab portal khole.' },
    uploadDays: { v: 3, label: 'Claim upload', unit: 'din', src: 'Hospital Guidelines 28-11-2024: 72 ghante' },
    minLess: { v: 1, label: 'Kitne kam paise par appeal', unit: 'Rs. se upar', src: 'Aapki pasand' },
    maxPdfMB: { v: 10, label: 'Reply PDF ka size', unit: 'MB tak', src: 'Private guide: reply PDF 10 MB tak. Pre-auth guide mein ek PDF 300 KB likhi hai: portal badi file na le to yahan 0.3 likhein, tool PDF chhoti kar dega.' }
  };
  const rulesOf = (saved) => { const o = {}; for (const k of Object.keys(RULES)) { const n = Number(saved && saved[k]); o[k] = saved && saved[k] !== '' && isFinite(n) && n > 0 ? n : RULES[k].v; } return o; };

  /* ---------- documents ---------- */
  const DOCS = {
    bill: 'Final itemized bill', rx: 'OPD parchi / prescription', report: 'Report / film', discharge: 'Discharge summary',
    notes: 'Treatment / OT notes', preauth: 'Pre-auth approval', implant: 'Implant invoice / sticker', id: 'RGHS card / photo',
    doctor: 'Doctor RMC certificate', justify: 'Doctor ka justification', other: 'Other document'
  };
  const DOC_EN = {
    bill: 'final itemized bill', rx: 'OPD prescription', report: 'investigation report', discharge: 'discharge summary', notes: 'treatment / OT notes',
    preauth: 'pre-authorization approval', implant: 'implant invoice and sticker', id: 'RGHS card / photograph', doctor: 'doctor registration certificate',
    justify: 'justification by the treating doctor', other: 'supporting document'
  };
  const DOC_RX = [
    ['implant', /implant|sticker|barcode/i], ['preauth', /pre\s*[-_]?\s*auth|approval/i], ['discharge', /discharge|dis[\s_-]*sum|\bds\b/i],
    ['justify', /justif/i], ['doctor', /\brmc\b|regist|degree|certificate/i], ['bill', /bill|invoice|receipt/i],
    ['rx', /parchi|presc|slip|\brx\b|\bopd\b/i], ['report', /report|\blab\b|x[\s_-]*ray|\busg\b|\bct\b|\bmri\b|\becg\b|film|\bcbc\b|test/i],
    ['notes', /note|\bicp\b|\bot\b|treatment|chart/i], ['id', /photo|card|aadhaar|aadhar|\bid\b/i]
  ];
  function guessDoc(name) {
    const n = String(name || '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_\-.]+/g, ' ');
    for (const [k, re] of DOC_RX) if (re.test(n)) return k;
    return 'other';
  }
  /** the TID (or MR no.) a scan file belongs to: file name first, then its folder */
  function fileTid(path, tids, mrOf) {
    const p = String(path || '');
    const m = p.match(/\d{12,20}/g) || [];
    for (let i = m.length - 1; i >= 0; i--) if (tids.has(m[i])) return m[i];
    if (mrOf) for (const seg of p.split(/[\\/]/).reverse()) for (const w of seg.toUpperCase().split(/[^A-Z0-9]+/)) if (w.length > 3 && mrOf[w]) return mrOf[w];
    return '';
  }

  /** RGHS remark boxes refuse some characters: , / ( ) & */
  const portalSafe = (s) => clean(String(s || '').replace(/(\d),(?=\d)/g, '$1').replace(/&/g, ' and ').replace(/[\/()]/g, ' ').replace(/,/g, ' ').replace(/[–—]/g, '-')).replace(/ +([.:;])/g, '$1');
  const blanksOf = (t) => (String(t || '').match(/\[[^\]]+\]/g) || []);

  /* ================= 1. query reply ================= */
  // key, words in the query, documents that answer it, reply line (c = context)
  const KINDS = [
    { key: 'implant', label: 'Implant invoice', re: /implant|sticker/i, docs: ['implant'], say: () => 'Implant invoice and sticker are attached.' },
    { key: 'discharge', label: 'Discharge summary', re: /discharge/i, docs: ['discharge'], say: () => 'Discharge summary is attached.' },
    { key: 'notes', label: 'Treatment / OT notes', re: /\bicp\b|treatment\s*(note|chart|record)|\bot\s*note|progress\s*note|daily\s*note/i, docs: ['notes'], say: () => 'Treatment notes are attached.' },
    { key: 'preauth', label: 'Pre-auth', re: /pre\s*-?\s*auth/i, docs: ['preauth'], say: () => 'Pre-authorization approval is attached.' },
    { key: 'bill', label: 'Itemized bill', re: /itemi[sz]ed|\bbills?\b|invoice|break\s*-?\s*up|amount\s*claimed|claimed\s*amount/i, docs: ['bill'],
      say: (c) => c.billOk ? 'Final itemized bill of Rs. ' + inr(c.amount) + ' is attached. The bill total is the same as the amount claimed.' : 'Final itemized bill is attached.' },
    { key: 'repeat', label: 'Package do baar', re: /multiple\s*times|repeated|twice|duplicate|more\s*than\s*once|same\s*package/i, docs: ['bill'],
      say: (c) => c.dups.length ? '[Bill mein ' + c.dups.join(' + ') + ' do baar hai. Pehle bill theek karein, phir yahan sahi baat likhein]'
        : c.hasHos ? 'As per the attached itemized bill each package is billed once in this TID.' : '[Hospital software ka bill nahi mila. Bill dekh kar likhein ki package kitni baar laga aur kyon]' },
    { key: 'justify', label: 'Justification', re: /justif|clinical\s*(reason|indication)|medical\s*necess|\breason\b|\bwhy\b|indication/i, docs: ['justify', 'rx', 'notes'], any: true,
      say: (c) => c.reason ? 'Clinical justification by the treating doctor: ' + c.reason : '[Doctor se clinical reason likhwayein]' },
    { key: 'rx', label: 'Parchi / complaints', re: /chief\s*complain|complaint|readable|legible|illegible|prescription|\bslip\b|vitals?|\bbp\b/i, docs: ['rx'],
      say: (c) => 'Clear and readable OPD prescription is attached.' + (/complain|duration/i.test(c.text) ? ' Chief complaints: ' + (c.complaints || '[Complaints aur kitne din se]') + '.' : '') },
    { key: 'report', label: 'Report / film', re: /\breports?\b|\bfilms?\b|investigation|x-?\s*ray|\busg\b|ultra\s*sound|\bct\b|\bmri\b|\blab\b|\bresults?\b/i, docs: ['report'],
      say: () => 'Investigation report is attached.' },
    { key: 'sign', label: 'Sign / stamp', re: /\bsign(ed|ature|atures)?\b|\bstamp(ed)?\b|\bseal(ed)?\b/i, docs: ['rx', 'bill', 'discharge', 'notes', 'report'], any: true,
      say: (c) => c.signChecked ? 'Document with the signature and seal of the treating doctor is attached.' : '[Dekh lein ki file par doctor ke sign aur seal hain, phir "Sign check kiya" dabayein]' },
    { key: 'doctor', label: 'Doctor details', re: /\brmc\b|registration\s*(no|num|cert)|qualification|specialit|specialist|doctor'?s?\s*(detail|name|degree)/i, docs: ['doctor'],
      say: (c) => 'Treating doctor: ' + (c.doctor || '[Doctor ka naam]') + '. Registration certificate is attached.' },
    { key: 'id', label: 'Photo / card', re: /photo|identity|\bid\s*proof|rghs\s*card/i, docs: ['id'], say: () => 'Patient photograph and RGHS card copy are attached.' }
  ];
  const OTHER = { key: 'other', label: 'Khud padhein', docs: Object.keys(DOCS), any: true, say: () => '[Is query ka jawab khud likhein]' };
  function classify(text) { const t = clean(text); const hit = KINDS.filter((k) => k.re.test(t)); return hit.length ? hit : [OTHER]; }

  const typesIn = (parts) => new Set((parts || []).map((p) => p.type));
  const has = (set, k) => (k.any ? k.docs.some((d) => set.has(d)) : k.docs.every((d) => set.has(d)));

  /** q {tid, amount, qDate, texts}, h Hospedia summary | null, parts [{name,type}], facts {reason, complaints, signChecked} , extra {complaints, doctor} */
  function draftReply(q, h, parts, facts, extra) {
    facts = facts || {}; extra = extra || {};
    const last = q.texts && q.texts.length ? q.texts[q.texts.length - 1] : null;
    const text = last ? last.text : '';
    const kinds = classify(text), set = typesIn(parts);
    const check = QL.hospediaCheck(q, h || null);
    const c = {
      text, amount: q.amount, hasHos: !!h, dups: (h && h.dupItems) || [], reason: clean(facts.reason), signChecked: !!facts.signChecked,
      complaints: clean(facts.complaints || extra.complaints), doctor: clean((h && h.doctor) || extra.doctor).replace(/^DR\.?\s*/i, 'Dr. '),
      billOk: !!(h && q.amount && Math.abs(q.amount - h.total) < 0.01)
    };
    const need = [], lines = [];
    kinds.forEach((k) => {
      const okDoc = has(set, k);
      need.push({ key: k.key, label: k.label, docs: k.docs, any: !!k.any, ok: okDoc });
      lines.push(okDoc || k === OTHER || k.key === 'justify' || (k.key === 'repeat' && c.dups.length) ? k.say(c) : '[' + (k.any ? k.docs.slice(0, 2).map((d) => DOCS[d]).join(' ya ') : k.docs.map((d) => DOCS[d]).join(' + ')) + ' attach karein]');
    });
    const auto = !text ? '[Query ka text abhi nahi padha gaya. Portal ke Query Panel mein ye TID kholein]'
      : 'Reply to query' + (q.qDate ? ' dated ' + dmy(q.qDate) : '') + '. ' + lines.map((l, i) => (lines.length > 1 ? (i + 1) + '. ' : '') + l).join(' ') + ' Kindly process the claim.';
    const body = clean(facts.text) || auto;
    const blanks = blanksOf(body);
    const stop = check.level === 'bad';
    return { text: body, auto, edited: !!clean(facts.text), kinds, need, check, blanks, stop, ready: !!text && !blanks.length && !stop && need.every((n) => n.ok) && !!(parts || []).length };
  }

  /* ================= 2. appeals ================= */
  const REASONS = [
    { key: 'timeout', label: 'Query ka jawab time par nahi gaya', re: /auto\s*-?\s*reject|quer.*(not|no)\s*(been\s*)?(repl|respon|answer|submit)|no\s*(repl|respon)|(not|non)\s*-?\s*(repl|respon|complian)/i, docs: ['bill'], ask: 'Jawab time par kyon nahi gaya?',
      say: (c) => 'The query' + (c.qDate ? ' dated ' + dmy(c.qDate) : '') + ' was not answered in time for the following reason: ' + c.R + ' The complete reply with the documents asked for is now enclosed.' },
    { key: 'late', label: 'Claim late submit hua', re: /\blate\b|delay|beyond|belated|time\s*(limit|line)|after\s*(72|three|3)\b|72\s*h/i, docs: ['bill'], ask: 'Claim late kyon hua?',
      say: (c) => 'The claim was submitted after the prescribed time for the following reason: ' + c.R + ' The treatment was given and the complete record is enclosed. We request that the delay be condoned.' },
    { key: 'duplicate', label: 'Duplicate / do baar billing', re: /duplicate|already\s*(claim|paid|submit)|multiple\s*times|repeated|twice/i, docs: ['bill'], ask: '',
      say: (c) => c.dups.length ? '[Bill mein ' + c.dups.join(' + ') + ' do baar hai. Appeal se pehle bill theek karein]' : c.hasHos ? 'As per our records each item is billed once in this TID. The itemized bill is enclosed for verification.' : '[Hospital software ka bill nahi mila. Pehle check karein ki billing do baar to nahi hui]' },
    { key: 'preauth', label: 'Pre-auth ki dikkat', re: /pre\s*-?\s*auth|without\s*approval|approval\s*not/i, docs: ['preauth'], ask: 'Pre-auth kab aur kis number se mila? Emergency thi to likhein.',
      say: (c) => 'Regarding pre-authorization: ' + c.R + ' The approval record is enclosed.' },
    { key: 'clinical', label: 'Ilaj / test ka kaaran nahi mana', re: /justif|necess|not\s*indicated|clinical|irrelevant|not\s*required/i, docs: ['justify'], alt: ['rx', 'notes'], ask: 'Treating doctor ka clinical reason',
      say: (c) => 'Clinical justification by the treating doctor: ' + c.R + ' The supporting medical record is enclosed.' },
    { key: 'photo', label: 'Photo / verification', re: /photo|blink|biometric|identity/i, docs: ['id'], ask: 'Photo ya eye-blink kyon nahi ho paya?',
      say: (c) => 'Regarding patient verification: ' + c.R + ' The identity record is enclosed.' },
    { key: 'rx', label: 'Parchi / sign / stamp', re: /prescription|\bsign|stamp|\bseal\b|\brmc\b|complain|\bslip\b/i, docs: ['rx'], ask: '',
      say: () => 'The prescription of the treating doctor is enclosed again for verification.' },
    { key: 'package', label: 'Package / code', re: /package|\bcode\b|unbundl/i, docs: ['bill', 'rx'], ask: 'Sahi package code kaunsa hai aur kyon?',
      say: (c) => 'Regarding the package: ' + c.R + ' The itemized bill and prescription are enclosed.' },
    { key: 'bill', label: 'Bill / amount', re: /\bbill|amount|itemi|mismatch|tariff|\brate\b/i, docs: ['bill'], ask: '',
      say: (c) => c.billOk ? 'The total of the itemized bill is Rs. ' + inr(c.amount) + ', the same as the amount claimed. Break-up: ' + c.breakup + '.' : c.hasHos ? '[Bill Rs. ' + inr(c.total) + ' hai aur claim Rs. ' + inr(c.amount) + '. Dono match karke likhein]' : 'The itemized bill is enclosed for verification.' },
    { key: 'docs', label: 'Document nahi mila', re: /document|not\s*(attach|upload|found|available|submitted|clear|visible)|missing|incomplete|illegible|blur|unread/i, docs: ['bill'], ask: '',
      say: (c) => 'The documents found missing or unclear are now enclosed: ' + (c.list || '[Documents attach karein]') + '.' }
  ];
  const UNKNOWN = { key: 'unknown', label: 'Kaaran nahi pata', docs: ['bill'], ask: 'Portal par reject ka jo kaaran likha hai, uska jawab', say: (c) => c.R };
  const LESS = { key: 'less', label: 'Paise kam mile', docs: ['bill'], ask: 'Kaunsa item kata aur wo sahi kyon tha?',
    say: (c) => 'Amount claimed is Rs. ' + inr(c.amount) + ' and amount approved is Rs. ' + inr(c.approved) + '. Rs. ' + inr(c.less) + ' is less. ' + (c.remark ? 'Remark on the portal: "' + c.remark + '". ' : '') + c.R };
  const reasonOf = (remark, key) => (key && REASONS.concat(UNKNOWN, LESS).find((r) => r.key === key)) || REASONS.find((r) => r.re.test(remark || '')) || UNKNOWN;

  /** case + data -> {reason, need, letter, short, blanks, stop, ready} */
  function draftAppeal(k, ctx, parts, profile) {
    const f = k.facts || {}, h = ctx.h || null, set = typesIn(parts);
    const reason = k.kind === 'less' ? LESS : reasonOf(f.remark || k.remark, f.reasonKey);
    const cats = h && h.cats ? Object.keys(h.cats).filter((x) => h.cats[x]).map((x) => x + ' Rs. ' + inr(h.cats[x])).join(', ') : '';
    const c = {
      amount: k.amount, approved: k.approved, less: k.less, remark: clean(f.remark || k.remark), qDate: k.qDate, hasHos: !!h, total: h ? h.total : 0, dups: (h && h.dupItems) || [],
      billOk: !!(h && k.amount && Math.abs(k.amount - h.total) < 0.01), breakup: cats,
      list: Array.from(set).map((t) => DOC_EN[t] || t).join(', '), R: clean(f.reason) ? clean(f.reason).replace(/([^.!?])$/, '$1.') : '[' + (reason.ask || 'Kaaran likhein') + ']'
    };
    const okDocs = reason.docs.every((d) => set.has(d)) || (reason.alt || []).some((d) => set.has(d));
    const need = [{ key: reason.key, label: reason.label, docs: reason.docs, alt: reason.alt || [], any: false, ok: okDocs }];
    const p = Object.assign({ name: '', addr: '', id: '', sign: '', phone: '' }, profile || {});
    const ground = reason.say(c);
    const filed = (k.sentAt || []).map((d) => dmy(d)).filter(Boolean);
    const ord = ['', 'first', 'second', 'third', 'fourth', 'fifth'][k.round] || k.round + 'th';
    const who = k.dept === 'IPD' ? 'IPD' : k.dept === 'DC' ? 'Day Care' : 'OPD';
    const encl = (parts || []).map((x, i) => (i + 1) + '. ' + (DOC_EN[x.type] || 'supporting document').replace(/^./, (m) => m.toUpperCase()));
    const letter = clean(f.letter) ? f.letter : [
      'To,', 'The Claim Processing Unit,', 'Rajasthan Government Health Scheme (RGHS), Jaipur', '',
      'Date: ' + dmy(ctx.today), '',
      'Subject: ' + (k.kind === 'less' ? 'Appeal against less paid claim' : 'Appeal against rejected claim') + ' - TID ' + k.tid, '',
      'Sir / Madam,', '',
      (k.round > 1 ? 'This is our ' + ord + ' request' + (filed.length ? '. Earlier appeal' + (filed.length > 1 ? 's' : '') + ' filed on ' + filed.join(', ') : '') + '. ' : '') +
        'We request a review of the ' + who + ' claim of ' + (k.name || '[Patient ka naam]') + ', TID ' + k.tid + (k.created ? ' dated ' + dmy(k.created) : '') + ', claim amount Rs. ' + inr(k.amount) + '.', '',
      ...(k.kind !== 'less' && c.remark ? ['Remark on the portal: "' + c.remark + '"', ''] : []),
      ground, '',
      'Enclosures:', ...(encl.length ? encl : ['[Documents attach karein]']), '',
      'The documents are from the hospital record. We request you to reopen and process the claim.', '',
      'Yours faithfully,', '', p.sign || '[Sign karne wale ka naam aur pad - Settings mein bharein]', p.name || '[Hospital ka naam - Settings mein bharein]', ...(p.id ? ['RGHS Hospital ID: ' + p.id] : []), ...(p.addr ? [p.addr] : []), ...(p.phone ? ['Phone: ' + p.phone] : [])
    ].join('\n');
    const short = clean((k.round > 1 ? ord.replace(/^./, (m) => m.toUpperCase()) + ' appeal. ' : 'Appeal. ') + ground + ' Letter and documents are attached. Kindly reopen and process the claim.');
    const blanks = Array.from(new Set(blanksOf(letter).concat(blanksOf(short))));
    const stop = (reason.key === 'duplicate' && c.dups.length > 0) || (reason.key === 'bill' && !!h && !c.billOk);
    const advice = stop ? (c.dups.length ? 'Bill mein sach mein item do baar hai. Bina bill theek kiye appeal mat bhejein.' : 'Bill aur claim ka amount alag hai. Pehle ise theek karein.') : reason.key === 'unknown' ? 'Portal ka reject remark yahan likhein, letter apne aap badal jayega.' : '';
    return { reason, need, letter, short: clean(f.short) || short, edited: !!clean(f.letter), blanks, stop, advice, ready: !blanks.length && !stop && okDocs };
  }

  /* ================= 3. cases, tasks, notifications ================= */
  const RX_REJ = /reject/i;
  const PAGE = { query: 'hosQueryPanel', rejected: 'tmsRejectedReopenHospital', less: 'tmsShortPayment', upload: 'tmsBisTrack', opd: 'tmsOPDDetails', status: 'transactionidstatusforhopital' };
  const KIND_LABEL = { query: 'Query', rejected: 'Reject', less: 'Kam paise' };

  /**
   * s: {records, payments, queries, hospedia, cases, uploads, rules, today:'YYYY-MM-DD'}
   * -> {cases (new object), events:[{id, type, tid, title, body}]}. Never deletes a case.
   */
  function sync(s) {
    const R = rulesOf(s.rules), today = s.today || isoOf(new Date());
    const cases = {}; for (const id of Object.keys(s.cases || {})) cases[id] = Object.assign({}, s.cases[id]);
    const events = [], recs = s.records || {}, pays = s.payments || {};
    const ev = (type, k, title, body, tag) => events.push({ id: type + ':' + k.id + ':' + (tag || k.round), type, tid: k.tid, caseId: k.id, title, body });
    const base = (kind, tid, extra) => { const r = recs[tid] || {}; return Object.assign({ id: kind + ':' + tid, kind, tid, name: r.name || '', dept: r.dept || '', amount: r.amount || 0, created: r.created || DS.tidDate(tid) || '', round: 1, state: 'todo', openedAt: today, sentAt: [], facts: {} }, extra); };
    const paidOf = (tid) => { const f = pays[tid] ? DS.paymentFields(pays[tid]) : null; return f && f.isPaid ? f : null; };
    const again = (k, why) => { // the same claim came back
      if (k.round >= R.maxRounds) { k.state = 'lost'; k.closedAt = today; ev('lost', k, 'Appeal khatam: ' + k.tid, R.maxRounds + ' baar appeal ho chuki. Ab RGHS office se seedha baat karein.', 'lost'); return; }
      k.round++; k.state = 'todo'; k.openedAt = today; k.facts = Object.assign({}, k.facts, { letter: '', short: '', text: '' });
      ev('again', k, why + ': ' + k.tid, 'Round ' + k.round + ' ka draft taiyar hai.');
    };

    // --- queries ---
    for (const tid of Object.keys(s.queries || {})) {
      const q = s.queries[tid], id = 'query:' + tid;
      const lastT = q.texts && q.texts.length ? q.texts[q.texts.length - 1] : null;
      const qDate = (lastT && lastT.date) || q.qDate || '';
      let k = cases[id];
      if (!k) {
        k = cases[id] = base('query', tid, { qDate, name: q.name || (recs[tid] || {}).name || '', dept: q.dept || (recs[tid] || {}).dept || '', amount: q.amount || (recs[tid] || {}).amount || 0 });
        ev('query', k, 'Nayi query: ' + tid, clean(lastT ? lastT.text : 'Query Panel mein text dekhein').slice(0, 140));
      } else if ((k.state === 'sent' || k.state === 'won') && qDate && k.qDate && qDate > k.qDate) {
        k.qDate = qDate; k.round++; k.state = 'todo'; k.facts = {}; k.openedAt = today;
        ev('query', k, 'Dobara query: ' + tid, clean(lastT ? lastT.text : '').slice(0, 140));
      } else if (!k.qDate && qDate) k.qDate = qDate;
      if (q.name && !k.name) k.name = q.name;
    }
    for (const id of Object.keys(cases)) {
      const k = cases[id];
      if (k.kind === 'query' && k.state === 'todo' && s.queriesRead && !(s.queries || {})[k.tid]) { k.state = 'sent'; k.gone = true; if (!k.sentAt.length) k.sentAt = [today]; }
    }

    // --- rejected ---
    for (const tid of Object.keys(recs)) {
      const r = recs[tid], id = 'rejected:' + tid, rej = RX_REJ.test(r.status || '');
      let k = cases[id];
      if (rej && !k) {
        const qk = cases['query:' + tid];
        k = cases[id] = base('rejected', tid, { remark: r.remark || '', qDate: qk ? qk.qDate : '' });
        if (qk && qk.state === 'todo') qk.state = 'lost';
        ev('rejected', k, 'Claim reject: ' + tid, 'Rs. ' + inr(k.amount) + '. Appeal ka draft taiyar hai.');
      } else if (k) {
        const paid = paidOf(tid);
        if (paid && !rej && k.state !== 'won') { k.state = 'won'; k.closedAt = today; k.got = paid.paid; ev('won', k, 'Appeal safal: ' + tid, 'Rs. ' + inr(paid.paid) + ' mile.', 'won'); }
        else if (!rej && k.state === 'sent') k.state = 'review';
        else if (rej && k.state === 'review') again(k, 'Phir reject');
        else if (!rej && k.state === 'todo') k.state = 'review';
        if (r.amount && !k.amount) k.amount = r.amount;
        if (rej && r.remark) k.remark = r.remark; // the newest reject remark
        if (r.name && !k.name) k.name = r.name;
      }
    }

    // --- less paid (the portal has this appeal for IPD / Day Care only) ---
    for (const tid of Object.keys(pays)) {
      const f = DS.paymentFields(pays[tid]), r = recs[tid] || {}, id = 'less:' + tid;
      const claim = f.claim || r.amount || 0;
      const less = claim && f.approved && claim - f.approved > 0.009 ? r2(claim - f.approved) : 0;
      let k = cases[id];
      const dept = r.dept || (/opd/i.test(f.type) ? 'OPD' : /day/i.test(f.type) ? 'DC' : /ipd/i.test(f.type) ? 'IPD' : '');
      if (less >= R.minLess && less > 0 && f.isPaid && !k) {
        k = cases[id] = base('less', tid, { name: r.name || f.name || '', dept, amount: claim, approved: f.approved, less, remark: f.tpaRemark || f.remark || '', state: dept === 'OPD' ? 'info' : 'todo' });
        if (k.state === 'todo') ev('less', k, 'Paise kam mile: ' + tid, 'Rs. ' + inr(less) + ' kam. Appeal ka draft taiyar hai.');
      } else if (k && k.state !== 'won') {
        if (less < k.less - 0.009) { k.got = r2(k.less - less); k.less = less; k.approved = f.approved; if (less < R.minLess) { k.state = 'won'; k.closedAt = today; } ev('won', k, 'Appeal safal: ' + tid, 'Rs. ' + inr(k.got) + ' aur mile.', 'won' + less); }
      }
    }
    return { cases, events };
  }

  /** case after the person pressed Submit on the portal */
  function markSent(k, today) { return Object.assign({}, k, { state: 'sent', sentAt: (k.sentAt || []).concat(today) }); }
  /** the person saw on the portal that the appeal was refused again */
  function nextRound(k, today, rules) {
    const R = rulesOf(rules);
    if (k.round >= R.maxRounds) return Object.assign({}, k, { state: 'lost', closedAt: today });
    return Object.assign({}, k, { round: k.round + 1, state: 'todo', openedAt: today, facts: Object.assign({}, k.facts, { letter: '', short: '', text: '' }) });
  }

  function dueOf(k, rules) {
    const R = rulesOf(rules);
    if (k.state === 'sent' && k.kind !== 'query') return addDays((k.sentAt || []).slice(-1)[0], R.appealWait);
    if (k.state !== 'todo') return '';
    return k.kind === 'query' ? addDays(k.qDate || k.openedAt, R.queryDays) : addDays(k.openedAt, R.appealDays);
  }

  /** everything that needs a person, most urgent first */
  function tasks(s) {
    const R = rulesOf(s.rules), today = s.today || isoOf(new Date()), out = [];
    for (const k of Object.values(s.cases || {})) {
      const due = dueOf(k, s.rules);
      if (k.state === 'todo') out.push({ id: k.id, kind: k.kind, tid: k.tid, name: k.name, amount: k.kind === 'less' ? k.less : k.amount, round: k.round, due, left: between(today, due), total: k.kind === 'query' ? R.queryDays : R.appealDays });
      else if (k.state === 'sent' && k.kind !== 'query' && due && due <= today) out.push({ id: k.id, kind: 'follow', tid: k.tid, name: k.name, amount: k.amount, round: k.round, due, left: between(today, due), total: R.appealWait });
    }
    for (const u of Object.values(s.uploads || {})) {
      if (!u || !u.tid) continue;
      const due = addDays(u.date || DS.tidDate(u.tid), R.uploadDays);
      out.push({ id: 'upload:' + u.tid, kind: 'upload', tid: u.tid, name: u.name || '', amount: Number(u.amount) || 0, round: 1, due, left: between(today, due), total: R.uploadDays });
    }
    const L = (x) => (x.left == null ? 999 : x.left);
    return out.sort((a, b) => L(a) - L(b) || (b.amount || 0) - (a.amount || 0) || String(a.tid).localeCompare(String(b.tid)));
  }

  /** once a day: queries that are about to lapse, appeals to look at again */
  function reminders(s) {
    const R = rulesOf(s.rules), today = s.today || isoOf(new Date());
    return tasks(s).filter((t) => t.left != null && ((t.kind === 'query' && t.left <= R.queryWarn) || (t.kind === 'follow') || ((t.kind === 'rejected' || t.kind === 'less') && t.left <= 2)))
      .filter((t) => t.left >= -30)
      .map((t) => ({ id: 'due:' + t.id + ':' + today, type: t.kind === 'follow' ? 'follow' : 'due', tid: t.tid, caseId: t.id.indexOf('upload') === 0 ? '' : t.id,
        title: t.kind === 'follow' ? 'Appeal ka status dekhein: ' + t.tid : (t.left < 0 ? 'Date nikal gayi: ' : t.left === 0 ? 'Aaj aakhri din: ' : t.left + ' din baaki: ') + t.tid,
        body: (KIND_LABEL[t.kind] || 'Appeal') + ' · Rs. ' + inr(t.amount) }));
  }

  /** events -> inbox (newest first, no repeats, 300 kept) and the few pop-ups to show */
  function notify(inbox, events, at) {
    const had = new Set((inbox || []).map((n) => n.id));
    const fresh = events.filter((e) => !had.has(e.id)).map((e) => Object.assign({ at, read: false }, e));
    const pop = [];
    const by = {}; fresh.forEach((e) => { (by[e.type] = by[e.type] || []).push(e); });
    const many = { query: 'nayi query', rejected: 'claim reject', less: 'claim mein paise kam', due: 'ki date paas hai', follow: 'appeal ka status dekhna hai', again: 'claim phir reject', won: 'appeal safal', lost: 'appeal khatam' };
    for (const t of Object.keys(by)) pop.push(by[t].length === 1 ? { type: t, title: by[t][0].title, body: by[t][0].body, caseId: by[t][0].caseId } : { type: t, title: by[t].length + ' ' + (many[t] || t), body: by[t].slice(0, 3).map((e) => e.tid).join(', ') + (by[t].length > 3 ? ' aur ' + (by[t].length - 3) : ''), caseId: '' });
    return { inbox: fresh.concat(inbox || []).slice(0, 300), pop, fresh: fresh.length };
  }

  function summary(s) {
    const R = rulesOf(s.rules), today = s.today || isoOf(new Date()), c = Object.values(s.cases || {});
    const T = tasks(s), sum = (l, f) => r2(l.reduce((a, x) => a + (Number(f(x)) || 0), 0));
    const q = T.filter((t) => t.kind === 'query'), a = T.filter((t) => t.kind === 'rejected' || t.kind === 'less');
    const wait = c.filter((k) => k.kind !== 'query' && (k.state === 'sent' || k.state === 'review')), won = c.filter((k) => k.kind !== 'query' && k.state === 'won');
    return {
      today, queries: q.length, queryAmt: sum(q, (t) => t.amount), urgent: T.filter((t) => t.left != null && t.left <= R.queryWarn && t.kind !== 'upload').length,
      late: T.filter((t) => t.left != null && t.left < 0 && t.kind !== 'upload').length,
      appeals: a.length, appealAmt: sum(a, (t) => t.amount), waiting: wait.length, waitingAmt: sum(wait, (k) => (k.kind === 'less' ? k.less : k.amount)),
      won: won.length, wonAmt: sum(won, (k) => k.got), uploads: T.filter((t) => t.kind === 'upload').length
    };
  }

  /** text for a staff WhatsApp group: TIDs and dates, no patient names */
  function shareText(s) {
    const T = tasks(s).slice(0, 30), nm = { query: 'Query', rejected: 'Reject appeal', less: 'Kam paise appeal', follow: 'Appeal status', upload: 'Upload' };
    return ['RGHS aaj ka kaam (' + dmy(s.today) + ')'].concat(T.map((t, i) => (i + 1) + '. ' + (nm[t.kind] || t.kind) + ' - ' + t.tid + ' - Rs. ' + inr(t.amount) + (t.left == null ? '' : t.left < 0 ? ' - ' + -t.left + ' din late' : t.left === 0 ? ' - aaj aakhri din' : ' - ' + t.left + ' din baaki'))).join('\n');
  }

  const api = { RULES, rulesOf, DOCS, DOC_EN, guessDoc, fileTid, portalSafe, blanksOf, KINDS, classify, draftReply, REASONS: REASONS.concat(UNKNOWN), reasonOf, draftAppeal, PAGE, KIND_LABEL,
    sync, markSent, nextRound, dueOf, tasks, reminders, notify, summary, shareText, isoOf, dmy, addDays, between, inr };
  root.PJAuto = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
