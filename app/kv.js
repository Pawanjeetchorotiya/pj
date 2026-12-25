/* PJ RGHS - one storage for every page: chrome.storage in the Chrome extension, IndexedDB in the phone / web app.
   Same keys in both (r:YYYY-MM, h:, p:, hl:, ed:, c:, queries, appeals ...), so a backup moves between them. */
(function (root) {
  'use strict';
  const IS_EXT = !!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id && chrome.storage && chrome.storage.local);
  let dbp = null;
  const db = () => (dbp = dbp || new Promise((res, rej) => {
    const r = indexedDB.open('pj-rghs-app', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('kv', mode); const req = fn(t.objectStore('kv')); t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error); }); };
  const idb = {
    get: (k) => tx('readonly', (o) => o.get(k)),
    set: (k, v) => tx('readwrite', (o) => o.put(v, k)),
    keys: () => tx('readonly', (o) => o.getAllKeys()),
    async getAll() { const ks = await idb.keys(); const out = {}; for (const k of ks) out[k] = await idb.get(k); return out; }
  };
  const ext = {
    get: (k) => new Promise((res) => chrome.storage.local.get(k, (r) => res(r && r[k]))),
    set: (k, v) => new Promise((res) => chrome.storage.local.set({ [k]: v }, () => res())),
    keys: () => new Promise((res) => chrome.storage.local.get(null, (r) => res(Object.keys(r || {})))),
    getAll: () => new Promise((res) => chrome.storage.local.get(null, (r) => res(r || {})))
  };
  root.PJKV = Object.assign({ IS_EXT }, IS_EXT ? ext : idb);
  // keys that a backup carries
  root.PJKV.BACKUP_RX = /^(r|h|p|hl|hx|ed|c):|^(dataIndex|payHeaders|queries|queriesAt|appeals|dischargeTpl|pjDoctors|cases|inbox|rules|profile|uploads)$/;
})(typeof self !== 'undefined' ? self : this);
/* Saving a file: normal browser download in Chrome / the phone app; inside the claude.ai web app the page asks
   the viewer through the "downloads" capability (a plain download is blocked there). */
(function (root) {
  'use strict';
  async function viaClaude(name, data) {
    try {
      if (!root.claude || typeof root.claude.use !== 'function') return false;
      const d = await root.claude.use('downloads');
      if (!d) return false;
      await d.save({ filename: name, data });
      return true;
    } catch (e) { return e && e.code === 'declined' ? true : false; }
  }
  root.PJKV.saveWorkbook = async function (X, wb, name) {
    const buf = X.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
    if (await viaClaude(name, new Uint8Array(buf))) return;
    X.writeFile(wb, name, { compression: true });
  };
  root.PJKV.saveBlob = async function (blob, name) {
    if (await viaClaude(name, blob)) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
})(typeof self !== 'undefined' ? self : this);
