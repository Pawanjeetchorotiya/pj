/* PJ RGHS One - background part: runs the automatic work, shows notifications, talks to the portal helper (assist.js).
   Loaded by background.js. One writer: every change goes through queue() of background.js. */
(function () {
  'use strict';
  const S = (o) => chrome.storage.local.set(o);
  const core = self.PJCore.makeCore({ get: (k) => chrome.storage.local.get(k), set: S });

  async function show(r) {
    for (const p of (r && r.pop) || []) {
      try { await chrome.notifications.create('pj-one:' + (p.caseId || p.type) + ':' + Date.now(), { type: 'basic', iconUrl: 'icons/icon128.png', title: p.title, message: p.body || ' ', priority: p.type === 'due' || p.type === 'rejected' ? 2 : 1 }); } catch (e) { /* notifications are off */ }
    }
    try { await updateBadge(); } catch (e) { /* ignore */ }
    return r;
  }
  const run = async () => show(await core.run());
  let t = 0; const soon = () => { clearTimeout(t); t = setTimeout(() => queue(run), 1200); };

  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && Object.keys(ch).some((k) => /^(r|p):|^uploads$|^rules$/.test(k))) soon(); });
  chrome.alarms.get('pj-one', (a) => { if (!a) chrome.alarms.create('pj-one', { periodInMinutes: 30, delayInMinutes: 1 }); });
  chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'pj-one') queue(run); });

  async function focusOrOpen(url, match) {
    const x = (await chrome.tabs.query({})).find((y) => y.url && y.url.indexOf(match || url) === 0);
    if (!x) { await chrome.tabs.create({ url }); return; }
    await chrome.tabs.update(x.id, x.url === url ? { active: true } : { active: true, url });
    try { await chrome.windows.update(x.windowId, { focused: true }); } catch (e) { /* ignore */ }
  }
  const ONE = chrome.runtime.getURL('one.html');
  const openOne = (hash) => focusOrOpen(ONE + (hash ? '#' + hash : ''), ONE);

  const own = {
    async 'open:one'(m) { await openOne(m.hash || ''); return { ok: true }; },
    async 'open:portal'(m) {
      if (!/^https:\/\/rghs\.rajasthan\.gov\.in\//.test(m.url || '')) return { ok: false };
      const base = m.url.split(/[#?]/)[0], id = (/#pjcase=(.+)/.exec(m.url) || [])[1], x = id && (await chrome.tabs.query({})).find((y) => y.url && y.url.split(/[#?]/)[0] === base);
      if (x) try { // the page is already open: its panel fills the case, no reload needed
        const r = await chrome.tabs.sendMessage(x.id, { type: 'PJ_ASSIST_CASE', id });
        if (r && r.ok) { await chrome.tabs.update(x.id, { active: true }); try { await chrome.windows.update(x.windowId, { focused: true }); } catch (e) { /* ignore */ } return { ok: true }; }
      } catch (e) { /* no panel in that tab (opened before the update): use a new tab */ }
      if (id) await chrome.tabs.create({ url: m.url }); else await focusOrOpen(m.url, base);
      return { ok: true };
    },
    async 'open:payments'() { await focusOrOpen(chrome.runtime.getURL('app/payments.html')); return { ok: true }; },
    /** read the hospital software at a new address (the person has just allowed it in one.html) */
    async 'hospital:connect'(m) {
      const u = new URL(m.url), pat = u.protocol + '//' + u.hostname + '/*';
      if (!/^https?:$/.test(u.protocol)) return { ok: false, error: 'Link http ya https se shuru hona chahiye' };
      if (!(await chrome.permissions.contains({ origins: [pat] }))) return { ok: false, error: 'Permission nahi mili' };
      try { await chrome.scripting.unregisterContentScripts({ ids: ['pj-hospital'] }); } catch (e) { /* first time */ }
      if (u.hostname !== '117.211.8.251') await chrome.scripting.registerContentScripts([{ id: 'pj-hospital', matches: [pat], js: ['hospedia.js'], runAt: 'document_idle', persistAcrossSessions: true }]);
      await S({ hospital: { url: m.url, map: m.map || {}, at: Date.now() } });
      return { ok: true };
    }
  };
  chrome.runtime.onMessage.addListener((m, from, reply) => {
    const has = (o) => m && Object.prototype.hasOwnProperty.call(o, m.type);
    if (has(own)) own[m.type](m).catch((e) => ({ error: String(e && e.message || e) })).then(reply);
    else if (has(core.act)) queue(async () => show(await core.act[m.type](m))).then(reply);
    else return;
    return true;
  });
  chrome.notifications.onClicked.addListener((id) => {
    if (id.indexOf('pj-one:') !== 0) return;
    const c = /^pj-one:((?:query|rejected|less):\d+)/.exec(id);
    openOne(c ? 'case/' + c[1] : 'kaam'); chrome.notifications.clear(id);
  });
  self.PJOneCounts = async () => Object.values((await chrome.storage.local.get('cases')).cases || {}).filter((k) => k.state === 'todo').length;
})();
