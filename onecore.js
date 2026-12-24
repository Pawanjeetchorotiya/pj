/* PJ RGHS One - the actions behind every button (one copy for the Chrome background worker and for the phone / web page).
   makeCore({get(keys), set(obj), now()}) : get(null) returns everything. */
(function (root) {
  'use strict';
  const AU = root.PJAuto, DOCS = root.PJDocs;
  function makeCore(io) {
    const G = io.get, S = io.set, today = () => AU.isoOf(new Date());
    async function state() {
      const all = await G(null), s = { records: {}, payments: {}, hospedia: {} };
      for (const k of Object.keys(all)) { const to = /^r:/.test(k) ? s.records : /^p:/.test(k) ? s.payments : /^h:/.test(k) ? s.hospedia : null; if (to) Object.assign(to, all[k]); }
      return Object.assign(s, { queries: all.queries || {}, cases: all.cases || {}, uploads: all.uploads || {}, rules: all.rules || {}, inbox: all.inbox || [], settings: all.settings || {},
        profile: all.profile || {}, hospital: all.hospital || null, pjRows: all.pjRows || [], queriesAt: all.queriesAt || 0, today: today() });
    }
    /** find new queries / rejections, move old cases, add notifications. Returns {fresh, pop} */
    async function run(opt) {
      const s = await state(); s.queriesRead = !!(opt && opt.queriesRead);
      const before = JSON.stringify(s.cases), r = AU.sync(s); s.cases = r.cases;
      const n = AU.notify(s.inbox, r.events.concat(AU.reminders(s)), Date.now());
      const put = {}; if (JSON.stringify(r.cases) !== before) put.cases = r.cases;
      if (n.fresh) put.inbox = n.inbox;
      if (Object.keys(put).length) await S(put);
      return { ok: true, fresh: n.fresh, pop: s.settings.alertOne === false ? [] : n.pop };
    }
    const cases = async () => (await G('cases')).cases || {};
    const draft = (s, k, parts) => {
      const h = s.hospedia[k.tid] || null, row = s.pjRows.find((r) => r.tid === k.tid) || {};
      return k.kind === 'query' ? AU.draftReply(s.queries[k.tid] || { tid: k.tid, amount: k.amount, qDate: k.qDate, texts: [] }, h, parts, k.facts, row) : AU.draftAppeal(k, { today: s.today, h }, parts, s.profile);
    };
    const act = {
      async 'queries:put'(m) {
        const old = (await G('queries')).queries || {}, next = m.complete ? {} : Object.assign({}, old);
        for (const q of m.list || []) { const o = old[q.tid] || {}; next[q.tid] = Object.assign({}, o, q, { texts: (o.qDate && q.qDate && q.qDate > o.qDate ? [] : o.texts) || [] }); }
        for (const x of m.texts || []) {
          const q = next[x.tid] || (next[x.tid] = Object.assign({ tid: x.tid, texts: [] }, old[x.tid]));
          const have = new Set((q.texts || []).map((y) => y.date + y.text));
          q.texts = (q.texts || []).concat(x.texts.filter((y) => !have.has(y.date + y.text))).sort((a, b) => String(a.date).localeCompare(String(b.date)));
        }
        await S({ queries: next, queriesAt: Date.now() });
        return Object.assign(await run({ queriesRead: !!m.complete }), { count: Object.keys(next).length });
      },
      async 'case:add'(m) { // typed by the person (phone without the extension)
        const c = await cases(), id = m.kind + ':' + m.tid;
        if (m.kind === 'query') return act['queries:put']({ list: [{ tid: m.tid, name: m.name || '', amount: m.amount || 0, qDate: m.date || today(), dept: m.dept || '' }], texts: m.text ? [{ tid: m.tid, texts: [{ date: m.date || today(), text: m.text, by: '' }] }] : [] });
        if (!c[id]) c[id] = { id, kind: m.kind, tid: m.tid, name: m.name || '', dept: m.dept || '', amount: m.amount || 0, approved: m.approved || 0, less: m.kind === 'less' ? Math.max(0, (m.amount || 0) - (m.approved || 0)) : 0, created: '', remark: m.text || '', round: 1, state: 'todo', openedAt: m.date || today(), sentAt: [], facts: {} };
        await S({ cases: c }); return { ok: true, id };
      },
      async 'case:patch'(m) { const c = await cases(); if (!c[m.id]) return { ok: false }; c[m.id] = Object.assign({}, c[m.id], m.patch, m.facts ? { facts: Object.assign({}, c[m.id].facts, m.facts) } : {}); await S({ cases: c }); return { ok: true }; },
      /** remarks read on the appeal pages: fills only what is still empty */
      async 'case:remark'(m) { const c = await cases(); let n = 0; for (const x of m.list || []) { const k = c[m.kind + ':' + x.tid]; if (k && !k.remark && x.remark) { c[k.id] = Object.assign({}, k, { remark: String(x.remark).slice(0, 400) }); n++; } } if (n) await S({ cases: c }); return { ok: true, n }; },
      async 'case:sent'(m) { const c = await cases(); if (!c[m.id]) return { ok: false }; c[m.id] = AU.markSent(c[m.id], today()); await S({ cases: c }); return { ok: true }; },
      async 'case:unsent'(m) { const c = await cases(), k = c[m.id]; if (!k) return { ok: false }; c[m.id] = Object.assign({}, k, { state: 'todo', sentAt: (k.sentAt || []).slice(0, -1) }); await S({ cases: c }); return { ok: true }; },
      async 'case:next'(m) { const c = await cases(); if (!c[m.id]) return { ok: false }; c[m.id] = AU.nextRound(c[m.id], today(), (await G('rules')).rules); await S({ cases: c }); return { ok: true }; },
      async 'inbox:read'() { const i = (await G('inbox')).inbox || []; await S({ inbox: i.map((n) => Object.assign({}, n, { read: true })) }); return { ok: true }; },
      'auto:run': () => run(),
      /** the cases a portal page can work on */
      async 'assist:list'(m) {
        const s = await state(), idx = await DOCS.index(), out = [];
        for (const x of AU.tasks(s).filter((y) => y.kind === m.kind)) {
          const k = s.cases[x.id], parts = idx[k.id] || [], d = draft(s, k, parts), o = await DOCS.out(k.id);
          out.push({ id: k.id, tid: k.tid, name: k.name, amount: x.amount, round: k.round, left: x.left, total: x.total, dept: k.dept, status: (s.queries[k.tid] || {}).status || '', text: AU.portalSafe(k.kind === 'query' ? d.text : d.short), ready: d.ready && !!o, stop: d.stop,
            why: d.stop ? 'Bill aur claim match nahi' : !d.need.every((n) => n.ok) || !parts.length ? 'Document jodna baaki' : d.blanks[0] || (o ? '' : 'PDF banana baaki'), pdf: o ? { name: o.name, size: o.size } : null });
        }
        return { list: out, queriesAt: s.queriesAt };
      },
      /** queries whose text is saved already: "tid|date" */
      async 'assist:known'() { const q = (await G('queries')).queries || {}; return { tids: Object.values(q).filter((x) => x.texts && x.texts.length).map((x) => x.tid + '|' + x.qDate) }; },
      async 'assist:pdf'(m) { const o = await DOCS.out(m.id); return o ? { name: o.name, size: o.size, b64: DOCS.b64(o.bytes) } : null; }
    };
    return { state, run, act, draft };
  }
  root.PJCore = { makeCore };
})(typeof self !== 'undefined' ? self : globalThis);
