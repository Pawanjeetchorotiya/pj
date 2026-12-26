// Small helpers, settings, saved files, icons and the calculator's maths.
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(Math.max(v, a), b), calm = matchMedia('(prefers-reduced-motion:reduce)');
const HOSTED = !!window.claude || /claude/.test(location.hostname);      // a preview inside Claude: no downloads, no calls to other servers

// h('button.big#ok', {onclick, title}, 'Text', child): builds an element. Text always stays text, never markup.
function h(sel, props, ...kids) {
  if (props instanceof Node || Array.isArray(props) || typeof props !== 'object' || props === null) { kids.unshift(props); props = {}; }
  const [, tag, rest] = sel.match(/^([\w-]*)(.*)$/), e = document.createElement(tag || 'div');
  for (const m of rest.matchAll(/([.#])([\w-]+)/g)) m[1] === '.' ? e.classList.add(m[2]) : e.id = m[2];
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'svg') e.innerHTML = v; else if (k === 'style') e.style.cssText = v; else if (k in e && !/^(list|form|type|role)$/.test(k) && !k.startsWith('aria')) e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat(9).filter(k => k != null && k !== false)); return e;
}

// swaps what is inside an element; leaves out everything that is null or false
const put = (e, ...kids) => e.replaceChildren(...kids.flat(9).filter(k => k != null && k !== false));

// ---------- saved values ----------
const Disk = {
  get(k, or) { try { const v = localStorage.getItem('pjos.' + k); return v == null ? or : JSON.parse(v); } catch { return or; } },
  set(k, v) { try { localStorage.setItem('pjos.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem('pjos.' + k); } catch { } }
};

// ---------- settings ----------
const Cfg = (() => {
  const base = window.PJ_DEFAULTS, copy = v => JSON.parse(JSON.stringify(v));
  // takes over every value that this system knows and that has the right type; reports how many were used
  function merge(into, from) { let used = 0, left = 0; for (const s in from) { if (s === 'app' || s === 'version') continue; if (!into[s] || typeof from[s] !== 'object' || !from[s]) { left++; continue; } for (const k in from[s]) { const a = into[s][k], b = from[s][k]; if (a !== undefined && typeof a === typeof b && (typeof b !== 'number' || Number.isFinite(b)) && (typeof b !== 'string' || b.length < 400)) { into[s][k] = b; used++; } else left++; } } return { used, left }; }
  const data = copy(base); merge(data, Disk.get('settings', {}));
  let timer; const watchers = [];
  const save = () => { clearTimeout(timer); timer = setTimeout(() => Disk.set('settings', data), 250); };
  const tell = path => { save(); for (const f of watchers) f(path); };
  return {
    data, base, watch: f => watchers.push(f),
    get: p => { const [s, k] = p.split('.'); return data[s][k]; },
    set(p, v) { const [s, k] = p.split('.'); if (data[s][k] === v) return; data[s][k] = v; tell(p); },
    reset(s) { Object.assign(data[s], copy(base[s])); tell(s); },
    resetAll() { for (const s in base) if (typeof base[s] === 'object') Object.assign(data[s], copy(base[s])); tell('all'); },
    load(json) { const r = merge(data, json); if (r.used) tell('all'); return r; },
    text: () => JSON.stringify({ ...data, app: data.pjos.name }, null, 2)
  };
})();
addEventListener('pagehide', () => Disk.set('settings', Cfg.data));

// ---------- files: in this browser only (IndexedDB). Without it they last until the page closes ----------
const Files = (() => {
  let db = null, list = []; const watchers = [], tell = () => { for (const f of [...watchers]) f(); };
  const open = () => new Promise(ok => { let q; try { q = indexedDB.open('pj-os', 1); } catch { return ok(null); } q.onupgradeneeded = () => q.result.createObjectStore('files', { keyPath: 'id' }); q.onsuccess = () => ok(q.result); q.onerror = q.onblocked = () => ok(null); });
  const put = f => new Promise((ok, no) => { if (!db) return ok(false); const t = db.transaction('files', 'readwrite'); t.objectStore('files').put(f); t.oncomplete = () => ok(true); t.onerror = t.onabort = () => no(t.error); });
  const drop = id => { if (db) db.transaction('files', 'readwrite').objectStore('files').delete(id); };
  const ready = open().then(d => { db = d; return !db ? [] : new Promise(ok => { const q = db.transaction('files').objectStore('files').getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => ok([]); }); }).then(l => { list = l; tell(); });
  const kind = f => f.type.startsWith('image/') ? 'picture' : f.type.startsWith('audio/') ? 'music' : f.type.startsWith('text/') ? 'note' : 'other';
  return {
    ready, kind, get lasting() { return !!db; }, watch(f) { watchers.push(f); return () => watchers.splice(watchers.indexOf(f), 1); },
    all: (k, bin = false) => list.filter(f => !!f.bin === bin && (!k || kind(f) === k)).sort((a, b) => b.date - a.date), byId: id => list.find(f => f.id === id),
    async add(name, blob, type) { const f = { id: crypto.randomUUID?.() || Date.now() + '-' + Math.random(), name, type: type || blob.type || 'application/octet-stream', size: blob.size ?? blob.length, date: Date.now(), blob }; await put(f); list.push(f); tell(); return f; },
    async change(f, what, quiet) { Object.assign(f, what); if (!('date' in what) && 'blob' in what) f.date = Date.now(); await put(f); if (!quiet) tell(); },
    remove(f) { list = list.filter(x => x !== f); drop(f.id); tell(); }
  };
})();

// ---------- maths for the calculator and Spotlight. No eval: only numbers and signs get through ----------
function maths(text) {
  const s = text.toLowerCase().replace(/,/g, '').replace(/[×x](?=\s*[\d.(√])/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\bof\b/g, '*').replace(/√/g, 'sqrt').replace(/π/g, 'pi').replace(/\*\*/g, '^');
  const t = s.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z]+|[-+*/^%()]|\S/g) || []; let i = 0, bad = false;
  const FN = { sqrt: Math.sqrt, sin: a => Math.sin(a * Math.PI / 180), cos: a => Math.cos(a * Math.PI / 180), tan: a => Math.tan(a * Math.PI / 180), log: Math.log10, ln: Math.log, abs: Math.abs, round: Math.round }, CONST = { pi: Math.PI, e: Math.E }, BIG = { k: 1e3, lakh: 1e5, lakhs: 1e5, crore: 1e7, crores: 1e7 };
  const fail = () => { bad = true; return NaN; };
  function atom() {
    const x = t[i++]; if (x === undefined) return fail(); let v;
    if (x === '-') return -power(); if (x === '+') return power();
    if (x === '(') { v = sum(); if (t[i++] !== ')') return fail(); } else if (/^[\d.]/.test(x)) v = parseFloat(x); else if (x in CONST) v = CONST[x]; else if (x in FN) { v = FN[x](atom()); } else return fail();
    if (t[i] in BIG) v *= BIG[t[i++]]; return v;
  }
  function power() { const a = atom(); if (t[i] === '^') { i++; return a ** power(); } return a; }
  function percent() { let v = power(), p = false; while (t[i] === '%') { i++; v /= 100; p = true; } return { v, p }; }
  function product() { let a = percent(); while (t[i] === '*' || t[i] === '/') { const o = t[i++], b = percent(); a = { v: o === '*' ? a.v * b.v : a.v / b.v, p: false }; } return a; }
  function sum() { let a = product().v; while (t[i] === '+' || t[i] === '-') { const o = t[i++], b = product(), n = b.p ? a * b.v : b.v; a = o === '+' ? a + n : a - n; } return a; }      // 200 + 10% = 220
  const v = sum(); return bad || i < t.length || !Number.isFinite(v) ? null : +v.toPrecision(13);
}
const number = v => v.toLocaleString('en-IN', { maximumFractionDigits: 10 });

// ---------- icons ----------
const Icon = (() => {
  const app = (bg, body) => `<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="1" y="1" width="62" height="62" rx="15" fill="${bg}"/>${body}<rect x="1.5" y="1.5" width="61" height="61" rx="14.5" fill="none" stroke="#fff" stroke-opacity=".22"/></svg>`;
  const teeth = Array.from({ length: 10 }, (_, i) => `<rect x="28.6" y="10" width="6.8" height="10" rx="2" transform="rotate(${i * 36} 32 32)"/>`).join('');
  const line = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  return {
    files: () => app('#1287e6', '<path d="M12 21a4 4 0 0 1 4-4h10l5 5h17a4 4 0 0 1 4 4v4H12z" fill="#bfe6ff"/><path d="M12 28h40v16a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z" fill="#fff"/><path d="M12 28h40v3H12z" fill="#dff2ff"/>'),
    launcher: () => app('#f5f5f8', ['#ff4f6d', '#ffb020', '#19b38a', '#1287e6', '#6a4df0', '#e4379b', '#0fa3b8', '#ff7a35', '#3c4257'].map((c, i) => `<rect x="${13 + i % 3 * 14}" y="${13 + (i / 3 | 0) * 14}" width="10" height="10" rx="3" fill="${c}"/>`).join('')),
    notes: () => app('#fffaf0', '<path d="M1 16A15 15 0 0 1 16 1h32a15 15 0 0 1 15 15v3H1z" fill="#ffb51f"/><path d="M13 30h38M13 39h38M13 48h23" stroke="#cfc6b4" stroke-width="2.6" stroke-linecap="round"/><path d="m40 51 2-6 11-11 4 4-11 11z" fill="#e2582f"/>'),
    calendar: () => { const d = new Date(); return app('#fff', `<path d="M1 16A15 15 0 0 1 16 1h32a15 15 0 0 1 15 15v4H1z" fill="#ef3d5b"/><text x="32" y="15.5" text-anchor="middle" font-size="10.5" font-weight="700" fill="#fff">${d.toLocaleDateString('en', { weekday: 'short' })}</text><text x="32" y="52" text-anchor="middle" font-size="31" font-weight="600" letter-spacing="-1" fill="#23242c">${d.getDate()}</text>`); },
    calc: () => app('#2a2c36', '<rect x="12" y="11" width="40" height="11" rx="3" fill="#a9e3c9"/>' + Array.from({ length: 12 }, (_, i) => `<rect x="${12 + i % 4 * 10.4}" y="${27 + (i / 4 | 0) * 9.2}" width="8.4" height="7" rx="2.2" fill="${i % 4 === 3 ? '#ff9a2e' : '#eef0f6'}"/>`).join('')),
    photos: () => app('#48b7ee', '<circle cx="45" cy="19" r="7" fill="#ffe27a"/><path d="M1 47 20 24l14 17 7-8 22 23a15 15 0 0 1-14 7H16A15 15 0 0 1 1 48z" fill="#156a73"/><path d="M1 52c12-8 24-7 34-1s18 5 27 2a15 15 0 0 1-14 10H16A15 15 0 0 1 1 52z" fill="#2fb38a"/>'),
    music: () => app('#e4286f', '<path d="M25 17.5 47 13v27.5a6.5 5.6 0 1 1-4-5.2V22.6l-14 2.9v19a6.5 5.6 0 1 1-4-5.2z" fill="#fff"/>'),
    links: () => app('#4b3fd6', '<circle cx="32" cy="32" r="19" fill="#fff"/><path d="M32 13v38M13 32h38M32 13c-7 5-9.500 12-9.500 19S25 46 32 51c7-5 9.500-12 9.500-19S39 18 32 13z" fill="none" stroke="#4b3fd6" stroke-width="2.6"/><path d="M40.500 38.500 57 44l-7 3-3 7z" fill="#ffb51f" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>'),
    settings: () => app('#6c7486', `<g fill="#f3f5fa">${teeth}<circle cx="32" cy="32" r="16.500"/></g><circle cx="32" cy="32" r="10" fill="#6c7486"/><circle cx="32" cy="32" r="4.500" fill="#f3f5fa"/>`),
    bin: full => `<svg viewBox="0 0 64 64" aria-hidden="true">${full ? '<path d="m19 19 7-9 9 5 8-7 5 10z" fill="#fff" stroke="#c3cad8"/>' : ''}<path d="M13 17h38l-4.500 39a5 5 0 0 1-5 4.500h-19a5 5 0 0 1-5-4.500z" fill="#e9eef8" fill-opacity=".62" stroke="#fff" stroke-opacity=".85" stroke-width="1.500"/><path d="M24 26l2 26M32 26v26M40 26l-2 26" stroke="#8b96ab" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/><rect x="10" y="13.500" width="44" height="6" rx="3" fill="#fff" fill-opacity=".9"/></svg>`,
    line: { wifi: line('<path d="M2.500 9a14 14 0 0 1 19 0M5.800 12.600a9 9 0 0 1 12.400 0M9 16a4.300 4.300 0 0 1 6 0"/><circle cx="12" cy="19" r=".8" fill="currentColor"/>'), nowifi: line('<path d="M2.500 9a14 14 0 0 1 5-3.200M12 5a14 14 0 0 1 9.500 4M9 16a4.300 4.300 0 0 1 6 0M4 3l16 18"/>'), search: line('<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/>'), sliders: line('<rect x="3" y="4" width="18" height="7" rx="3.500"/><rect x="3" y="13" width="18" height="7" rx="3.500"/><circle cx="7" cy="7.500" r="1.300" fill="currentColor"/><circle cx="17" cy="16.500" r="1.300" fill="currentColor"/>'), moon: line('<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z" fill="currentColor"/>'), half: line('<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500a8.500 8.500 0 0 1 0 17z" fill="currentColor"/>'), full: line('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'), sun: line('<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400"/>'), sound: line('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/><path d="M15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'), bell: line('<path d="M6 10a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7zM10 20a2.200 2.200 0 0 0 4 0"/>'), play: line('<path d="M7 4.500v15l12-7.500z" fill="currentColor"/>'), pause: line('<path d="M8.500 5v14M15.500 5v14" stroke-width="3.500"/>'), next: line('<path d="M5 6v12l8-6zM13 6v12l8-6z" fill="currentColor"/>'), prev: line('<path d="M19 6v12l-8-6zM11 6v12l-8-6z" fill="currentColor"/>'), plus: line('<path d="M12 5v14M5 12h14"/>'), left: line('<path d="m14.500 5-7 7 7 7"/>'), right: line('<path d="m9.500 5 7 7-7 7"/>'), file: line('<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>'), globe: line('<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c-5 5-5 12 0 17 5-5 5-12 0-17z"/>'), windows: line('<rect x="3" y="4" width="11" height="8" rx="1.500"/><rect x="10" y="12" width="11" height="8" rx="1.500"/>') }
  };
})();
