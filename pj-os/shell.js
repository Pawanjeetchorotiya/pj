// The desktop itself: menu bar, dock, windows, menus, launcher, Spotlight, Control Center, Notification Center, Mission Control, widgets.
'use strict';
const C = Cfg.data, root = document.documentElement, Apps = {};       // Apps is filled by apps.js
const ms = s => calm.matches ? 1 : s * 1000 / clamp(C.general.animationSpeed, .25, 4);
const L = Icon.line, svg = (code, cls = '') => h('span.ic' + cls, { svg: code });

// ---------- glass ----------
const over = new Glass.Surface($('#over'), $('#top'), (c, W, H) => {
  c.drawImage(Wallpaper.screen(C.pjos.wallpaper), 0, 0, W, H); if (NC.open && C.notificationCenter.wallpaperWhenOpen) return;
  // the glass on top can't read the page, so the windows are sketched into the picture behind it: their colours bend in the dock
  const light = C.pjos.mode === 'light';
  for (const w of [...Win.list].sort((a, b) => a.z - b.z)) { if (w.min && !MC.open) continue; const r = w.el.getBoundingClientRect(), op = +getComputedStyle(w.el).opacity; if (op < .05) continue; c.globalAlpha = op * .95; c.fillStyle = light ? '#f3f3f8' : '#25262f'; c.beginPath(); c.roundRect(r.x, r.y, r.width, r.height, w.max ? 0 : C.general.windowRadius); c.fill(); c.strokeStyle = light ? '#1a1d3030' : '#ffffff40'; c.stroke(); c.globalAlpha = 1; }
}, false);
const under = new Glass.Surface($('#under'), $('#widgets'), (c, W, H) => c.drawImage(Wallpaper.screen(C.pjos.wallpaper), 0, 0, W, H), true);
function plain() { root.classList.add('nogl'); root.classList.remove('gl'); let p = $('#paper'); if (!p) $('#under').after(p = h('canvas#paper')); const s = Wallpaper.screen(C.pjos.wallpaper); p.width = s.width; p.height = s.height; p.getContext('2d').drawImage(s, 0, 0); }
const gl = () => over.ok && under.ok; if (gl()) root.classList.add('gl');
for (const id of ['#over', '#under']) $(id).addEventListener('webglcontextlost', plain);

function looks() {
  const G = (o, p, x) => ({ s: [o[p + 'Refraction'], Math.max(o[p + 'Edge'], .5), o[p + 'Chroma'], o[p + 'Frost']], grain: o[p + 'Grain'], r: o[p + 'Radius'], sh: [o[p + 'ShadowOpacity'], o[p + 'ShadowSize']], t: [o[p + 'TintRed'], o[p + 'TintGreen'], o[p + 'TintBlue']], b: o[p + 'Blur'], fx: 0, k: 1, a: 1, ...x });
  const bar = G(C.menuBar, 'glass', { r: 0 }), clear = !bar.s[0] && !bar.s[3] && !bar.b, cc = G(C.controlCenter, 'tile', { fx: 8, a: C.controlCenter.innerShadows, r: undefined });
  Glass.state.looks = {
    bar: clear ? null : bar, dock: G(C.dock, 'glass', { fx: C.pjos.mode === 'light' ? 1.3 : 1, a: C.dock.appleLayers }), label: G(C.label, 'glass', { fx: 9, shape: 3 }),
    menu: G(C.menus, 'glass', { fx: C.menus.appleLayers ? 2 : 8, a: C.menus.appleLayers || 1 }), launcher: G(C.apps, 'glass', { fx: 8, k: .8 }), spot: G(C.startMenu, 'glass', { fx: 8, k: .5, r: 27 }),
    tile: cc, widget: { ...cc, k: .8, s: [cc.s[0], cc.s[1], cc.s[2], Math.max(cc.s[3], .4)] }, panel: G(C.notificationCenter, 'panel', { r: Math.min(C.notificationCenter.panelRadius, 80) }), card: G(C.notificationCenter, 'card', { fx: 8, k: .5 }),
    time: C.clock.seeThrough ? G(C.clock, 'glass', { fx: 5, shape: 2, k: 1.2, a: C.clock.highlights }) : null, boot: G(C.openingAnimation, 'glass', { fx: 5, shape: 2, k: 1.3, a: C.openingAnimation.highlights })
  };
  const p = C.compatibility; Glass.state.auto = p.performanceMode === 'Automatic'; Glass.state.low = p.performanceMode === 'On' || (Glass.state.auto && Glass.state.low); Glass.state.scale = p.captureResolution;
}
const fam = (n, ...more) => [n, ...more].map(f => `"${String(f).replace(/["\\;{}<>]/g, '')}"`).join(',') + ',system-ui,sans-serif';
function apply(path = 'all') {
  const s = root.style, v = (k, x) => s.setProperty('--' + k, x), g = C.general, n = C.notificationCenter;
  root.dataset.mode = C.pjos.mode; document.title = C.pjos.name; v('font', fam(g.font, 'SF Pro Display', 'Figtree', 'Segoe UI')); v('accent', /^#[0-9a-f]{6}$/i.test(C.pjos.accent) ? C.pjos.accent : '#3b7bf0');
  v('bar', C.menuBar.show ? C.menuBar.height + 'px' : '0px'); $('#bar').hidden = !C.menuBar.show; v('winr', (g.roundWindows ? g.windowRadius : 0) + 'px'); v('rim', g.windowEdgeLight * .13);
  v('lw', C.apps.width + 'px'); v('lh', C.apps.height + 'px'); v('li', C.apps.iconSize + 'px'); v('rowh', (C.menus.compactRows ? 27 : 34) + 'px'); v('cardw', n.cardWidth + 'px');
  v('cs', C.clock.size + 'px'); v('cw', C.clock.weight); v('cfont', fam(C.clock.font, 'SF Pro Rounded', 'PJ Rounded', 'Figtree')); v('spotw', C.spotlight.widthPercent + 'vw'); v('spottop', C.spotlight.heightPercent + 'vh'); v('bootdim', C.openingAnimation.dim); v('dockbottom', C.dock.bottomMargin + 'px');
  $('#dim').style.opacity = (100 - clamp(C.pjos.brightness, 20, 100)) / 125; Player.volume();
  looks(); Dock.draw(); Bar.draw(); Widgets.draw(); if (NC.open) NC.draw(); if (path.startsWith('pjos.wall') || path === 'all') { if (!gl()) plain(); under.repaint(); }
  for (const w of Win.list) if (w.max) Win.fill(w); under.poke(300); over.repaint(300);
}

// ---------- sounds, made on the spot ----------
let ac; function beep(f, len = .09, to = f, vol = .16) { if (!C.general.sounds || !C.pjos.volume || !navigator.userActivation?.hasBeenActive) return; try { ac ||= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol * C.pjos.volume / 100, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ac.destination); o.start(); o.stop(t + len); } catch { } }

// ---------- music ----------
const Player = {
  a: new Audio(), track: null, url: null, watchers: [],
  tell() { for (const f of [...this.watchers]) f(); }, name() { return this.track ? this.track.name.replace(/\.\w{2,4}$/, '') : 'Nothing playing'; },
  play(f) { if (this.url) URL.revokeObjectURL(this.url); this.track = f; this.url = URL.createObjectURL(f.blob); this.a.src = this.url; this.a.play().catch(() => Toast.show('Music', 'This file can\'t be played here.')); this.tell(); },
  toggle() { if (!this.track) { const f = Files.all('music')[0]; return f ? this.play(f) : openApp('music'); } this.a.paused ? this.a.play().catch(() => 0) : this.a.pause(); },
  step(d) { const l = Files.all('music'); if (!l.length) return; const i = l.indexOf(this.track); this.play(l[(i + d + l.length) % l.length]); },
  volume() { this.a.volume = clamp(C.pjos.volume / 100, 0, 1); },
  controls() { return h('div.ctl', h('button', { 'aria-label': 'Previous', svg: L.prev, onclick: () => Player.step(-1) }), h('button', { 'aria-label': Player.a.paused ? 'Play' : 'Pause', svg: Player.a.paused ? L.play : L.pause, onclick: () => Player.toggle() }), h('button', { 'aria-label': 'Next', svg: L.next, onclick: () => Player.step(1) })); }
};
for (const e of ['play', 'pause']) Player.a.addEventListener(e, () => Player.tell()); Player.a.addEventListener('ended', () => Player.step(1));

// ---------- things that open over the desktop ----------
const spring = () => `cubic-bezier(.25,${1 + C.general.openBounce * .9},.45,1)`;
function show(e, t = C.general.openTime) { e.closing?.cancel(); e.closing = null; e.hidden = false; e.animate([{ opacity: 0, transform: `scale(${C.general.openStartSize})` }, { opacity: 1, transform: 'none' }], { duration: ms(t), easing: spring() }); over.poke(ms(t) + 90); }
function hide(e, t = .14) { if (e.hidden || e.closing) return; const a = e.closing = e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms(t), fill: 'forwards' }); a.onfinish = () => { e.hidden = true; e.closing = null; a.cancel(); over.poke(60); }; over.poke(ms(t) + 90); }
const Pops = { shut(except) { if (except !== 'menu') Menu.shut(); if (except !== 'launcher') Launcher.shut(); if (except !== 'cc') CC.shut(); if (except !== 'spot') Spot.shut(); } };
document.addEventListener('pointerdown', e => { const t = e.target; if (!t.closest('#menu,#bar')) Menu.shut(); if (!t.closest('#launcher,[data-app=launcher]')) Launcher.shut(); if (!t.closest('#cc,#ccb')) CC.shut(); if (!t.closest('#spot,#spotb')) Spot.shut(); }, true);

const Menu = {
  from: null,
  open(items, x, y, from, up) {
    const m = $('#menu'); this.from = from || null; from?.setAttribute('aria-expanded', 'true');
    put(m, ...items.filter(Boolean).map(i => i === '-' ? h('hr') : h('button', { role: 'menuitem', disabled: i.off, onclick: () => { Menu.shut(); i.run(); } }, items.some(q => q?.tick !== undefined) && h('span.tick', { style: 'flex:none' }, i.tick ? '✓' : ''), h('span', i.t), i.key && h('kbd', i.key))));
    m.closing?.cancel(); m.closing = null; m.hidden = false; const r = m.getBoundingClientRect(); m.style.left = clamp(x, 6, innerWidth - m.offsetWidth - 6) + 'px'; m.style.top = clamp(up ? y - m.offsetHeight : y, 6, innerHeight - m.offsetHeight - 6) + 'px'; m.style.transformOrigin = up ? '50% 100%' : '0 0'; show(m, .14); m.tabIndex = -1; m.focus({ preventScroll: true });
  },
  shut() { if ($('#menu').hidden) return; this.from?.setAttribute('aria-expanded', 'false'); this.from = null; hide($('#menu'), .1); }
};
$('#menu').addEventListener('keydown', e => { const b = $$('#menu button:not(:disabled)'), i = b.indexOf(document.activeElement); if (e.key === 'ArrowDown') b[(i + 1) % b.length]?.focus(); else if (e.key === 'ArrowUp') b[(i - 1 + b.length) % b.length]?.focus(); else return; e.preventDefault(); });

// ---------- menu bar ----------
const Bar = {
  draw() {
    const w = Win.front(), app = w ? w.app.name : 'Desktop', tile = C.menuBar.icon !== 'Logo' || !C.menuBar.iconWhite;
    const m = (t, items, cls = '') => h('button' + cls, { 'aria-haspopup': 'menu', onclick: e => { const b = e.currentTarget, r = b.getBoundingClientRect(); if (Menu.from === b) return Menu.shut(); Pops.shut(); Menu.open(items(), r.left, r.bottom + 5, b); }, onpointerenter: e => { if (Menu.from && Menu.from !== e.currentTarget && e.currentTarget.parentNode === Menu.from.parentNode) e.currentTarget.click(); } }, t);
    put($('#menus'), 
      m(h('span', C.pjos.logo || 'PJ'), () => [{ t: 'About ' + C.pjos.name, run: () => openApp('about') }, { t: 'Settings…', run: () => openApp('settings') }, '-', { t: 'All apps', run: () => Launcher.open() }, { t: 'Spotlight', key: 'Ctrl Space', run: () => Spot.open(), off: !C.spotlight.enabled }, { t: document.fullscreenElement ? 'Leave full screen' : 'Full screen', run: full }, '-', { t: 'Play opening again', run: () => Boot.run(true) }, { t: 'Restart', run: () => location.reload() }], '.logo' + (tile ? '.tile' : '')),
      m(app, () => w ? [{ t: 'Close window', key: 'Alt W', run: () => Win.close(w) }, { t: 'Settings…', run: () => openApp('settings') }] : [...deskMenu()]),
      m('Window', () => [{ t: 'Minimise', key: 'Alt M', off: !w, run: () => Win.minimise(w) }, { t: w?.max ? 'Normal size' : 'Zoom', off: !w, run: () => Win.zoom(w) }, { t: 'Left half', off: !w, run: () => Win.half(w, 0) }, { t: 'Right half', off: !w, run: () => Win.half(w, 1) }, '-', { t: 'Mission Control', key: 'Alt ↑', run: () => MC.toggle() }, { t: 'Next window', key: 'Alt `', off: Win.list.length < 2, run: () => Win.next() }, { t: 'Show desktop', run: () => Win.desktop() }, Win.list.length ? '-' : null, ...Win.list.map(x => ({ t: x.name, tick: x === w, run: () => Win.focus(x) }))]),
      m('Help', () => [{ t: 'Keyboard shortcuts', run: () => openApp('about', 'keys') }, { t: 'Back up my settings', run: () => openApp('settings', 'backup') }])
    ); this.status();
  },
  status() {
    const d = new Date(), b = Battery.b, time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }), day = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), on = navigator.onLine;
    put($('#status'), 
      h('button.hide', { title: on ? 'Online' : 'Offline', 'aria-label': on ? 'Online' : 'Offline', svg: on ? L.wifi : L.nowifi, onclick: () => CC.open() }),
      b && h('button.hide', { title: 'Battery', onclick: () => CC.open() }, Math.round(b.level * 100) + '%', h('span.batt' + (b.charging ? '.on' : b.level < .2 ? '.low' : ''), h('i', { style: `width:${b.level * 100}%` }))),
      C.spotlight.enabled && h('button#spotb', { 'aria-label': 'Spotlight', svg: L.search, onclick: () => Spot.toggle() }), h('button#ccb', { 'aria-label': 'Control Center', svg: L.sliders, onclick: () => CC.toggle() }), h('button#ncb', { 'aria-label': 'Notification Center', onclick: () => NC.toggle() }, h('span.hide', day), time));
  }
};
const Battery = { b: null, start() { navigator.getBattery?.().then(b => { this.b = b; for (const e of ['levelchange', 'chargingchange']) b.addEventListener(e, () => { Bar.status(); Widgets.draw(); }); Bar.status(); Widgets.draw(); }).catch(() => 0); } };
function full() { document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen?.().catch(() => Toast.show('Full screen', 'Your browser didn\'t allow it. Press F11 instead.')); }
const deskMenu = () => [{ t: 'New note', run: () => openApp('notes', 'new') }, { t: 'Add files…', run: pick }, '-', { t: 'Change wallpaper…', run: () => openApp('settings', 'wallpaper') }, { t: C.pjos.mode === 'dark' ? 'Light windows' : 'Dark windows', run: () => Cfg.set('pjos.mode', C.pjos.mode === 'dark' ? 'light' : 'dark') }, '-', { t: 'Mission Control', run: () => MC.toggle() }, { t: 'Settings…', run: () => openApp('settings') }];
$('#desk').addEventListener('contextmenu', e => { if (e.target.closest('.win')) { if (!e.target.closest('input,textarea,a,img')) e.preventDefault(); return; } e.preventDefault(); if (C.menus.desktopMenu) { Pops.shut(); Menu.open(deskMenu(), e.clientX, e.clientY); } });

// ---------- dock ----------
const Dock = {
  pins: Disk.get('pins', ['files', 'launcher', 'notes', 'calendar', 'photos', 'music', 'links', 'calc', 'settings']), items: [], mx: null, hover: null, on: false,
  draw() {
    const D = C.dock, run = new Set(Win.list.map(w => w.app.id)), ids = [...this.pins.filter(i => Apps[i] && (i !== 'settings' || D.systemSettings) && (i !== 'files' || D.finder)), ...[...run].filter(i => !this.pins.includes(i) && Apps[i].icon)], n = ids.length + 1, tight = innerWidth < 700;
    this.pad = tight ? Math.min(8, D.padding) : D.padding; let gap = tight ? Math.min(5, D.gap) : D.gap, size = Math.min(D.iconSize, (innerWidth - 16 - 2 * this.pad - n * gap - 4) / n); if (size < 24) { gap = 2; size = (innerWidth - 16 - 2 * this.pad - n * gap - 4) / n; }
    this.size = size; this.gap = gap; for (const [k, x] of [['icon', size], ['dockgap', gap], ['dockpad', this.pad]]) root.style.setProperty('--' + k, x + 'px');
    this.items = ids.map(id => { const old = this.items.find(i => i.id === id), b = h('button' + (run.has(id) ? '.run' : ''), { 'data-app': id, 'aria-label': Apps[id].name, svg: Apps[id].icon(), onclick: () => Dock.press(id), oncontextmenu: e => { e.preventDefault(); Dock.menu(id, e); }, onfocus: () => { if (b.matches(':focus-visible')) Dock.point(b); }, onblur: () => Dock.point(null) }); return { id, b, name: Apps[id].name, s: old?.s || 1 }; });
    const full = Files.all(null, true).length > 0, bin = h('button', { 'aria-label': 'Bin', svg: Icon.bin(full), onclick: () => openApp('files', 'bin'), oncontextmenu: e => { e.preventDefault(); Menu.open([{ t: 'Open', run: () => openApp('files', 'bin') }, { t: 'Empty bin', off: !full, run: emptyBin }], e.clientX, innerHeight - this.size - 40, null, true); }, onfocus: () => { if (bin.matches(':focus-visible')) Dock.point(bin); }, onblur: () => Dock.point(null) });
    const old = this.items.length && this.bin; this.bin = { id: 'bin', b: bin, name: 'Bin', s: old?.s || 1 }; this.items.push(this.bin); put($('#dock .row'), ...this.items.slice(0, -1).map(i => i.b), h('div.sep'), bin);
    // where every icon stands while nothing is magnified
    let x = this.pad; for (const i of this.items) { if (i === this.bin) x += 1.5 - 4 + gap; i.x = x + size / 2; x += size + gap; } this.wide = x - gap + this.pad; this.wake();
  },
  press(id) { const l = Win.list.filter(w => w.app.id === id), top = l.at(-1); this.label(null); if (id === 'launcher') return Launcher.toggle(); if (!top) return openApp(id); if (top.min) Win.restore(top); else if (Win.front() === top) Win.minimise(top); else Win.focus(top); },
  menu(id, e) { const l = Win.list.filter(w => w.app.id === id), pinned = this.pins.includes(id); Pops.shut(); this.leave(); Menu.open([{ t: l.length ? 'Show' : 'Open', run: () => l.length ? Win.focus(l.at(-1)) : openApp(id) }, l.length ? { t: 'Close', run: () => l.forEach(w => Win.close(w)) } : null, '-', { t: pinned ? 'Remove from dock' : 'Keep in dock', run: () => { this.pins = pinned ? this.pins.filter(p => p !== id) : [...this.pins, id]; Disk.set('pins', this.pins); this.draw(); } }], e.clientX - 60, innerHeight - this.size - 40, null, true); },
  bounce(id) { const i = this.items.find(i => i.id === id), D = C.dock; if (!i || !D.bounceCount || calm.matches) return; i.b.firstElementChild.animate([{ transform: 'none', easing: 'cubic-bezier(.2,.7,.4,1)' }, { transform: `translateY(${-D.bounceHeight * this.size}px)`, easing: 'cubic-bezier(.6,0,.8,.3)' }, { transform: 'none' }], { duration: ms(D.bounceTime), iterations: D.bounceCount }); },
  target(id) { const i = this.items.find(i => i.id === id) || this.bin; return i.b.getBoundingClientRect(); },
  point(b) { this.focus = b; this.wake(); }, leave() { this.mx = null; this.wake(); }, wake() { if (!this.on) { this.on = true; requestAnimationFrame(t => this.tick(t)); } },
  tick() {
    const D = C.dock, range = Math.max(D.magnifyRange, .5) * (this.size + this.gap), left = innerWidth / 2 - this.wide / 2; let moving = false;
    for (const i of this.items) { const d = this.mx == null ? 9e9 : Math.abs(this.mx - left - i.x), to = d < range ? 1 + (D.magnification - 1) * (Math.cos(Math.PI * d / range) + 1) / 2 : 1; const step = (to - i.s) * (calm.matches ? 1 : .3); if (Math.abs(to - i.s) > .003) { i.s += step; moving = true; } else i.s = to; i.b.style.width = i.b.style.height = this.size * i.s + 'px'; }
    over.poke(); const hot = this.focus ? this.items.find(i => i.b === this.focus) : this.mx == null ? null : this.items.reduce((a, i) => { const r = i.b.getBoundingClientRect(), d = Math.abs((r.left + r.right) / 2 - this.mx); return d < r.width / 2 + this.gap / 2 && (!a || d < a.d) ? { ...i, d } : a; }, null); this.label(hot);
    if (moving) requestAnimationFrame(t => this.tick(t)); else this.on = false;
  },
  label(i) { const l = $('#label'); if (!i || !C.label.show || !$('#menu').hidden) { if (!l.hidden) { l.hidden = true; over.poke(); } return; } l.hidden = false; if (l.textContent !== i.name) l.textContent = i.name; const r = i.b.getBoundingClientRect(), half = l.offsetWidth / 2, x = (r.left + r.right) / 2, at = clamp(x, half + 6, innerWidth - half - 6); l.tail = x - at; l.style.left = at + 'px'; l.style.top = r.top - C.label.distance - l.offsetHeight + 'px'; over.poke(); }
};
addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch' && !root.matches('.ncopen,.booting')) { const r = $('#dock').getBoundingClientRect(), grown = Dock.mx != null ? Dock.size * (C.dock.magnification - 1) : 0, inside = !e.buttons && e.clientX > r.left - 4 && e.clientX < r.right + 4 && e.clientY > r.top - grown && !MC.open; if (inside) { if (Dock.mx !== e.clientX) { Dock.mx = e.clientX; Dock.wake(); } } else if (Dock.mx != null) Dock.leave(); }
  corner(e);
});
document.addEventListener('pointerleave', () => Dock.leave());
let cornerWas = ''; function corner(e) {
  if (e.pointerType === 'touch' || e.buttons || root.classList.contains('booting')) return; const x = e.clientX <= 2 ? 'Left' : e.clientX >= innerWidth - 3 ? 'Right' : '', y = e.clientY <= 2 ? 'top' : e.clientY >= innerHeight - 3 ? 'bottom' : '', c = x && y ? y + x : ''; if (c === cornerWas) return; cornerWas = c; if (!c) return;
  ({ 'Mission Control': () => MC.toggle(), 'Desktop': () => Win.desktop(), 'Notification Center': () => NC.toggle(), 'Control Center': () => CC.toggle(), 'Apps': () => Launcher.toggle() })[C.missionControl[c]]?.();
}

// ---------- windows ----------
const Win = {
  list: [], z: 10,
  front() { return this.list.filter(w => !w.min).sort((a, b) => b.z - a.z)[0] || null; },
  area() { const t = C.menuBar.show ? C.menuBar.height : 0, b = C.general.reserveSpace ? Dock.size + 2 * Dock.pad + C.dock.bottomMargin + 6 : 0; return { x: 0, y: t, w: innerWidth, h: innerHeight - t - b }; },
  put(w, r) { Object.assign(w, r); const s = w.el.style; s.left = w.x + 'px'; s.top = w.y + 'px'; s.width = w.w + 'px'; s.height = w.h + 'px'; over.repaint(120); },
  to(w, r) { const o = { left: w.x + 'px', top: w.y + 'px', width: w.w + 'px', height: w.h + 'px' }; this.put(w, r); w.el.animate([o, { left: w.x + 'px', top: w.y + 'px', width: w.w + 'px', height: w.h + 'px' }], { duration: ms(.24), easing: 'cubic-bezier(.2,.9,.3,1)' }); over.repaint(ms(.24) + 60); },
  make(app, arg) {
    const a = this.area(), small = innerWidth < 700, w = { app, name: app.name, z: 0, stop: [] }, n = this.list.length, ww = Math.min(app.w, a.w - 20), hh = Math.min(app.h, a.h - 16);
    const light = (t, d, f) => h('button', { 'aria-label': t, title: t, svg: `<svg viewBox="0 0 8 8" aria-hidden="true"><path d="${d}"/></svg>`, onclick: f });
    w.h2 = h('h2', app.name); w.body = h('div.body'); w.head = h('header', h('div.lights', light('Close', 'M1.500 1.500l5 5M6.500 1.500l-5 5', () => this.close(w)), light('Minimise', 'M1 4h6', () => this.minimise(w)), light('Zoom', 'M4 1v6M1 4h6', () => this.zoom(w))), w.h2);
    w.el = h('section.win', { 'aria-label': app.name, tabIndex: -1, onpointerdown: () => { if (MC.open) return; if (this.front() !== w) this.focus(w); } }, w.head, w.body, ...['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map(d => h('i.grip.' + d, { onpointerdown: e => this.resize(w, d, e) })));
    w.title = t => { w.name = t; w.h2.textContent = t; w.el.setAttribute('aria-label', t); }; this.drag(w); this.list.push(w); $('#windows').append(w.el);
    const shift = (n % 6) * 28, room = innerWidth > 1180 && C.widgets.onDesktop ? 190 : 0; this.put(w, small ? { x: 8, y: a.y + 4, w: a.w - 16, h: Math.min(a.h - 10, Math.max(app.h, 480)) } : { x: Math.round(clamp((a.w - ww + room) / 2 + shift, 8, a.w - ww - 8)), y: Math.round(a.y + clamp((a.h - hh) * .34 + shift, 6, a.h - hh)), w: ww, h: hh });
    app.make(w, arg); this.focus(w); const t = ms(C.general.openTime), G = C.general; w.el.animate([{ opacity: 0, transform: `scale(${G.openStartSize})` }, { opacity: 1, transform: 'none' }], { duration: t, easing: spring() }); w.body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms(G.openContentFade) + 1 }); over.repaint(t + 80); beep(520, .1, 780); return w;
  },
  focus(w) { if (w.min) return this.restore(w); w.z = ++this.z; w.el.style.zIndex = w.z; for (const x of this.list) x.el.classList.toggle('front', x === w); if (!w.el.contains(document.activeElement)) w.el.focus({ preventScroll: true }); this.list.sort((a, b) => a.z - b.z); Bar.draw(); over.repaint(); },
  after() { const f = this.front(); if (f) this.focus(f); else Bar.draw(); Dock.draw(); over.repaint(); },
  close(w) { if (!this.list.includes(w)) return; this.list = this.list.filter(x => x !== w); for (const f of w.stop) f(); const a = w.el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.95)' }], { duration: ms(.14), fill: 'forwards' }); a.onfinish = () => { w.el.remove(); over.repaint(); }; beep(500, .08, 330); this.after(); },
  // the window is drawn into its dock icon through a narrowing neck
  genie(w, back) {
    const r = w.el.getBoundingClientRect(), t = Dock.target(w.app.id), dx = (t.left + t.right) / 2 - (r.left + r.right) / 2, dy = t.bottom - r.bottom, neck = clamp(50 + dx / r.width * 60, 12, 88), D = C.dock, k = [{ transform: 'none', clipPath: 'polygon(0 0,100% 0,100% 100%,0 100%)', opacity: 1 }];
    if (D.genie) k.push({ transform: `translate(${dx * .25}px,${dy * .45}px) scale(.86,.95)`, clipPath: `polygon(0 0,100% 0,${neck + 14}% 100%,${neck - 14}% 100%)`, opacity: 1, offset: .42 });
    k.push({ transform: `translate(${dx}px,${dy}px) scale(${t.width / r.width},${t.height / r.height})`, clipPath: D.genie ? 'polygon(0 0,100% 0,70% 100%,30% 100%)' : 'polygon(0 0,100% 0,100% 100%,0 100%)', opacity: .15 });
    const a = w.el.animate(k, { duration: ms(D.genieTime), easing: 'cubic-bezier(.45,.05,.35,1)', direction: back ? 'reverse' : 'normal' }); over.repaint(ms(D.genieTime) + 60); return a;
  },
  minimise(w) { if (!w || w.min) return; const a = this.genie(w); w.min = true; w.el.inert = true; beep(620, .16, 240); a.onfinish = () => { w.el.classList.add('min'); over.repaint(); }; this.after(); },
  restore(w) { if (!w.min) return this.focus(w); w.min = false; w.el.inert = false; w.el.classList.remove('min'); this.focus(w); this.genie(w, true); beep(260, .16, 620); },
  fill(w) { const a = this.area(); this.put(w, { x: a.x, y: a.y, w: a.w, h: a.h }); },
  zoom(w) { if (!w) return; if (w.max) { w.max = false; w.el.classList.remove('big'); this.to(w, w.was); } else { w.was = { x: w.x, y: w.y, w: w.w, h: w.h }; w.max = true; const a = this.area(); this.to(w, { x: a.x, y: a.y, w: a.w, h: a.h }); w.el.classList.add('big'); } Bar.draw(); },
  half(w, side) { const a = this.area(); w.max = false; w.el.classList.remove('big'); this.to(w, { x: side ? a.w / 2 + 3 : 6, y: a.y + 2, w: a.w / 2 - 9, h: a.h - 4 }); },
  next() { const l = this.list; if (l.length > 1) this.focus(l[0]); }, desktop() { const l = this.list.filter(w => !w.min); if (l.length) l.forEach(w => this.minimise(w)); else this.list.forEach(w => this.restore(w)); },
  drag(w) {
    let s; const snap = $('#snap'), place = e => { const a = this.area(); return e.clientY < a.y + 3 ? 'full' : e.clientX < 4 ? 'left' : e.clientX > innerWidth - 5 ? 'right' : ''; };
    w.head.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button') || MC.open) return; s = { x: e.clientX, y: e.clientY, ox: w.x, oy: w.y, go: false }; w.head.setPointerCapture(e.pointerId); });
    w.head.addEventListener('pointermove', e => {
      if (!s) return; const dx = e.clientX - s.x, dy = e.clientY - s.y; if (!s.go) { if (Math.hypot(dx, dy) < 4) return; s.go = true; if (w.max) { w.max = false; w.el.classList.remove('big'); const k = (e.clientX - w.x) / w.w; w.w = w.was.w; w.h = w.was.h; s.ox = e.clientX - w.w * k - dx; } }
      const a = this.area(); this.put(w, { x: clamp(s.ox + dx, 80 - w.w, a.w - 80), y: clamp(s.oy + dy, a.y, innerHeight - 60) }); const p = s.snap = innerWidth < 700 ? '' : place(e); snap.hidden = !p; if (p) { snap.style.cssText = `left:${p === 'right' ? a.w / 2 + 3 : 6}px;top:${a.y + 4}px;height:${a.h - 6}px;width:${p === 'full' ? a.w - 12 : a.w / 2 - 9}px`; }
    });
    const end = () => { if (!s) return; const p = s.go && s.snap; s = null; snap.hidden = true; if (p === 'full') { if (!w.max) this.zoom(w); } else if (p) this.half(w, p === 'right' ? 1 : 0); over.repaint(); }; w.head.addEventListener('pointerup', end); w.head.addEventListener('pointercancel', end);
    w.head.addEventListener('dblclick', e => { if (!e.target.closest('button')) this.zoom(w); });
  },
  resize(w, d, e) {
    if (e.button) return; e.preventDefault(); const g = e.currentTarget, s = { x: e.clientX, y: e.clientY, r: { x: w.x, y: w.y, w: w.w, h: w.h } }, top = this.area().y, W = 280, H = 220; g.setPointerCapture(e.pointerId);
    const move = m => { let { x, y, w: ww, h: hh } = s.r; const dx = m.clientX - s.x, dy = m.clientY - s.y; if (d.includes('e')) ww = Math.max(W, ww + dx); if (d.includes('s')) hh = Math.max(H, hh + dy); if (d.includes('w')) { const n = Math.max(W, ww - dx); x += ww - n; ww = n; } if (d.includes('n')) { const n = Math.max(H, Math.min(hh - dy, hh + y - top)); y += hh - n; hh = n; } this.put(w, { x, y, w: ww, h: hh }); };
    const end = () => { g.removeEventListener('pointermove', move); over.repaint(); }; g.addEventListener('pointermove', move); g.addEventListener('pointerup', end, { once: true }); g.addEventListener('pointercancel', end, { once: true });
  }
};
function openApp(id, arg) {
  Pops.shut(); if (NC.open) NC.toggle(); if (MC.open) MC.toggle(); if (id === 'launcher') return Launcher.open(); const app = Apps[id]; if (!app) return; const w = Win.list.find(w => w.app === app);
  if (w) { Win.focus(w); if (arg !== undefined) w.go?.(arg); return w; } const n = Win.make(app, arg); Dock.draw(); Dock.bounce(id); return n;
}

// ---------- Mission Control ----------
const MC = {
  open: false,
  toggle() {
    const l = Win.list, desk = $('#desk'); if (!this.open && !l.length) { Toast.show('Mission Control', 'No windows are open yet.'); return; } this.open = !this.open; Pops.shut(); desk.classList.toggle('mc', this.open); $('#widgets').inert = this.open;
    if (this.open) {
      const a = Win.area(), n = l.length, cols = Math.min(n, innerWidth < 700 ? 1 : Math.ceil(Math.sqrt(n * 1.4))), rows = Math.ceil(n / cols), cw = a.w / cols, ch = a.h / rows;
      l.forEach((w, i) => { w.el.classList.remove('min'); w.el.inert = false; const last = i >= (rows - 1) * cols ? n - (rows - 1) * cols : cols, k = Math.min((cw - 50) / w.w, (ch - 46) / w.h, 1), cx = (i % cols + .5) * cw + (cols - last) * cw / 2, cy = a.y + ((i / cols | 0) + .5) * ch; w.el.style.transformOrigin = '0 0'; w.el.style.transform = `translate(${cx - w.w * k / 2 - w.x}px,${cy - w.h * k / 2 - w.y}px) scale(${k})`; w.pick = e => { e.stopPropagation(); e.preventDefault(); w.min = false; this.toggle(); Win.focus(w); }; w.el.addEventListener('click', w.pick, true); });
    } else for (const w of l) { w.el.removeEventListener('click', w.pick, true); w.el.style.transform = w.el.style.transformOrigin = ''; if (w.min) { w.el.classList.add('min'); w.el.inert = true; } }
    over.repaint(420); under.poke(420);
  }
};
$('#desk').addEventListener('click', e => { if (MC.open && !e.target.closest('.win')) MC.toggle(); });

// ---------- all apps ----------
const linkIcon = l => h('span.ic', h('span.mono', { style: `background:${l.color}` }, (l.name.trim()[0] || '?').toUpperCase()));
const Launcher = {
  open() { if (!$('#launcher').hidden && !$('#launcher').closing) return; Pops.shut('launcher'); if (NC.open) NC.toggle(); const box = $('#launcher'), grid = h('div.grid', { 'data-clip': true }), find = h('input', { type: 'text', placeholder: 'Search apps and links', 'aria-label': 'Search apps and links', oninput: () => fill(), onkeydown: e => { if (e.key === 'Enter') $('button,a', grid)?.click(); } });
    const fill = () => { const q = find.value.trim().toLowerCase(), ok = n => n.toLowerCase().includes(q); put(grid, ...Object.values(Apps).filter(a => a.icon && a.id !== 'launcher' && ok(a.name)).map(a => h('button', { onclick: () => openApp(a.id) }, svg(a.icon()), h('span.nm', a.name))), ...Links.list.filter(l => ok(l.name)).map(l => h('button', { onclick: () => { Launcher.shut(); Links.go(l); } }, linkIcon(l), h('span.nm', l.name)))); if (!grid.children.length) grid.append(h('p', 'Nothing with that name.')); };
    fill(); put(box, h('label.find', { svg: L.search }, find), grid); show(box); if (matchMedia('(pointer:fine)').matches) find.focus(); },
  shut() { hide($('#launcher')); }, toggle() { const b = $('#launcher'); b.hidden || b.closing ? this.open() : this.shut(); }
};

// ---------- Spotlight ----------
const Spot = {
  open() {
    if (!C.spotlight.enabled || (!$('#spot').hidden && !$('#spot').closing)) return; Pops.shut('spot'); if (NC.open) NC.toggle(); if (MC.open) MC.toggle(); const box = $('#spot'), ul = h('ul', { role: 'listbox', id: 'spotlist' }); let hits = [], at = 0;
    const mark = () => { [...ul.children].forEach((li, i) => { li.setAttribute('aria-selected', i === at); if (i === at) li.scrollIntoView({ block: 'nearest' }); }); }, go = i => { const x = hits[i]; if (!x) return; this.shut(); x.run(); };
    const q = h('input', { type: 'text', placeholder: 'Spotlight', 'aria-label': 'Search apps, files, settings, or type a sum', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'spotlist', autocomplete: 'off', spellcheck: false, oninput: () => { hits = this.find(q.value); at = 0; put(ul, ...hits.map((x, i) => h('li' + (x.sum ? '.sum' : ''), { role: 'option', onclick: () => go(i), onpointermove: () => { if (at !== i) { at = i; mark(); } } }, x.icon, h('span.nm', x.name), h('small', x.what)))); ul.hidden = !hits.length; mark(); over.poke(60); }, onkeydown: e => { if (e.key === 'ArrowDown') at = (at + 1) % (hits.length || 1); else if (e.key === 'ArrowUp') at = (at - 1 + hits.length) % (hits.length || 1); else if (e.key === 'Enter') return go(at); else return; e.preventDefault(); mark(); } });
    ul.hidden = true; put(box, h('div.q', { svg: L.search }, q), ul); show(box); q.focus();
  },
  find(text) {
    const q = text.trim().toLowerCase(); if (!q) return []; const out = [], m = /[\d)π]/.test(q) && /[-+*/^%×÷√(a-z]/.test(q) ? maths(q) : null, icon = s => h('span.ic', { svg: s });
    if (m !== null) out.push({ name: '= ' + number(m), what: 'Copy', sum: true, icon: icon(Icon.calc()), run: () => copyText(String(m), 'Result copied') });
    const score = n => { n = n.toLowerCase(); return n.startsWith(q) ? 3 : n.split(/\s+/).some(w => w.startsWith(q)) ? 2 : n.includes(q) ? 1 : 0; }, add = (l, f) => out.push(...l.map(f).map(x => ({ ...x, s: Math.max(score(x.name), ...(x.also || []).map(a => score(a) * .8)) })).filter(x => x.s).sort((a, b) => b.s - a.s).slice(0, 5));
    add(Object.values(Apps).filter(a => a.icon), a => ({ name: a.name, also: a.also, what: 'App', icon: icon(a.icon()), run: () => openApp(a.id) })); add(Links.list, l => ({ name: l.name, what: 'Link', icon: linkIcon(l), run: () => Links.go(l) }));
    add(SettingsPages, p => ({ name: p.name, also: p.also, what: 'Setting', icon: icon(Icon.settings()), run: () => openApp('settings', p.id) })); add(Files.all(), f => ({ name: f.name, what: { note: 'Note', picture: 'Picture', music: 'Music', other: 'File' }[Files.kind(f)], icon: icon({ note: Icon.notes, picture: Icon.photos, music: Icon.music, other: Icon.files }[Files.kind(f)]()), run: () => openFile(f) }));
    out.push({ name: `Search the web for “${text.trim()}”`, what: 'Google', icon: icon(Icon.links()), run: () => Links.go({ url: 'https://www.google.com/search?q=' + encodeURIComponent(text.trim()) }) }); return out.slice(0, 12);
  },
  shut() { hide($('#spot')); }, toggle() { const b = $('#spot'); b.hidden || b.closing ? this.open() : this.shut(); }
};
async function copyText(t, done) { try { await navigator.clipboard.writeText(t); } catch { const a = h('textarea', { value: t, style: 'position:fixed;opacity:0' }); document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); if (!ok) return Toast.show('Copy', 'The browser didn\'t allow copying.'); } if (done) Toast.show(done, t.length > 90 ? '' : t); return true; }

// ---------- Control Center ----------
const slider = (label, value, min, max, step, f) => { const p = v => (v - min) / (max - min) * 100 + '%', i = h('input', { type: 'range', min, max, step, value, 'aria-label': label, style: `--v:${p(value)}`, oninput: () => { i.style.setProperty('--v', p(i.value)); f(+i.value); } }); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = value; return i; };
const CC = {
  draw() {
    const P = C.pjos, on = navigator.onLine, sw = (name, text, icon, state, f) => h('button.tile.wide', { 'data-g': 'tile', 'aria-pressed': String(state), onclick: f }, h('span.dot', { svg: icon }), h('span', name, h('small', text)));
    put($('#cc'), 
      h('div.tile.wide' + (on ? '.on' : ''), { 'data-g': 'tile' }, h('span.dot', { svg: on ? L.wifi : L.nowifi }), h('span', 'Internet', h('small', on ? 'Connected' : 'Offline'))),
      h('div.tile.now', { 'data-g': 'tile' }, h('div', h('b', Player.name()), h('small', Player.track ? 'Music' : 'Add songs in Music')), Player.controls()),
      sw('Focus', P.focus ? 'On' : 'Off', L.moon, P.focus, () => { Cfg.set('pjos.focus', !P.focus); this.draw(); }), sw('Dark', P.mode === 'dark' ? 'On' : 'Off', L.half, P.mode === 'dark', () => { Cfg.set('pjos.mode', P.mode === 'dark' ? 'light' : 'dark'); this.draw(); }),
      sw('Full screen', document.fullscreenElement ? 'On' : 'Off', L.full, !!document.fullscreenElement, full),
      h('div.tile.bar', { 'data-g': 'tile' }, 'Display', h('div', { svg: L.sun }, slider('Brightness', P.brightness, 20, 100, 1, v => { $('#dim').style.opacity = (100 - v) / 125; Cfg.set('pjos.brightness', v); }))),
      h('div.tile.bar', { 'data-g': 'tile' }, 'Sound', h('div', { svg: L.sound }, slider('Volume', P.volume, 0, 100, C.controlCenter.volumeStep, v => { Cfg.set('pjos.volume', v); beep(700, .06); }))));
    over.poke(80);
  },
  open() { const b = $('#cc'); if (!C.controlCenter.popup) return openApp('settings', 'look'); if (!b.hidden && !b.closing) return; Pops.shut('cc'); if (NC.open) NC.toggle(); this.draw(); show(b); }, shut() { hide($('#cc')); }, toggle() { const b = $('#cc'); b.hidden || b.closing ? this.open() : this.shut(); }
};
document.addEventListener('fullscreenchange', () => { if (!$('#cc').hidden) CC.draw(); });
Player.watchers.push(() => { if (!$('#cc').hidden) CC.draw(); Widgets.draw(); if (NC.open) NC.draw(); });

// ---------- notifications ----------
const Toast = {
  log: Disk.get('log', []),
  show(title, text, run) { this.log.unshift({ title, text, at: Date.now() }); this.log.length = Math.min(this.log.length, 30); Disk.set('log', this.log); if (NC.open) NC.draw(); if (C.pjos.focus) return; const t = h('button.card', { 'data-g': 'card', 'data-layer': true, onclick: () => { off(); run?.(); } }, h('h3', title), text && h('p', text)), off = () => { if (!t.isConnected || t.gone) return; t.gone = true; const a = t.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(40px)' }], { duration: ms(.2), fill: 'forwards' }); over.poke(ms(.2) + 90); a.onfinish = () => { t.remove(); over.poke(); }; }; $('#toasts').append(t); t.animate([{ opacity: 0, transform: 'translateX(60px)' }, { opacity: 1, transform: 'none' }], { duration: ms(.3), easing: 'cubic-bezier(.2,1.2,.4,1)' }); over.poke(ms(.3) + 90); beep(880, .14, 1180, .12); setTimeout(off, 5200); }
};
const NC = {
  open: false,
  draw() {
    const N = C.notificationCenter, d = new Date(), card = (t, s, p, f) => h(f ? 'button.card' : 'div.card', { 'data-g': 'card', style: 'text-align:left', onclick: f }, h('h3', t, s && h('small', s)), p && h('p', p)), old = $('#nc .scroll')?.scrollTop || 0;
    const soon = Days.coming(3).map(e => card(e.title, Days.when(e), null, () => openApp('calendar', e.day))), W = C.widgets, x = [];
    if (W.inNotificationCenter) { if (W.weather && Weather.now) x.push(card(Weather.now.city, Weather.now.text, Weather.now.temp + '°, high ' + Weather.now.high + '°, low ' + Weather.now.low + '°')); if (W.battery && Battery.b) x.push(card('Battery', Battery.b.charging ? 'Charging' : '', Math.round(Battery.b.level * 100) + '%')); if (W.music && Player.track) x.push(h('div.card', { 'data-g': 'card', style: 'display:flex;align-items:center;gap:12px' }, h('h3', { style: 'flex:1' }, Player.name()), Player.controls())); }
    const time = h('div.time', { 'data-g': C.clock.seeThrough ? 'time' : null }, clockText(d)); const panel = h('div.panel', { 'data-g': 'panel', style: `width:${N.widthPercent}%;height:calc(${N.heightPercent}% - ${N.margin * 2}px);margin-top:${N.margin}px;border-radius:0 0 ${N.panelRadius}px ${N.panelRadius}px;box-shadow:0 0 0 9999px rgba(0,0,0,${N.widthPercent < 100 || N.heightPercent < 100 ? N.dimOutside : 0})` },
      h('div.scroll', { onclick: e => { if (e.target === e.currentTarget) this.toggle(); }, onscroll: () => over.poke(60) }, C.clock.showDate && h('div.day', d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })), time, ...soon, ...x, ...Toast.log.slice(0, 12).map(n => card(n.title, new Date(n.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }), n.text)), Toast.log.length ? h('button.clear', { onclick: () => { Toast.log = []; Disk.set('log', []); this.draw(); } }, 'Clear notifications') : h('div.hint', 'No new notifications')), h('button.close', { 'aria-label': 'Close', onclick: () => this.toggle() }, h('i')));
    put($('#nc'), panel); $('.scroll', panel).scrollTop = old; over.repaint(60); return panel;
  },
  toggle() {
    const box = $('#nc'), t = ms(C.notificationCenter.openTime); this.open = !this.open; Pops.shut(); if (this.open) { box.hidden = false; const p = this.draw(); root.classList.add('ncopen'); p.animate([{ transform: 'translateY(-101%)' }, { transform: 'none' }], { duration: t, easing: 'cubic-bezier(.2,.85,.25,1)' }); $('.close', p).focus({ preventScroll: true }); }
    else { root.classList.remove('ncopen'); const a = $('.panel', box).animate([{ transform: 'none' }, { transform: 'translateY(-101%)' }], { duration: t * .8, easing: 'cubic-bezier(.5,0,.7,.4)', fill: 'forwards' }); a.onfinish = () => { if (!this.open) { box.hidden = true; put(box); } over.repaint(); }; }
    over.poke(t + 260); over.repaint();
  }
};
const clockText = d => d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?[ap]\.?m\.?/i, '');

// ---------- weather: only for a city that was typed in. Asks open-meteo.com ----------
const Weather = {
  now: null, error: '', at: 0, key: '',
  art: c => { const sun = '<circle cx="23" cy="20" r="10" fill="#ffd34d"/>', cloud = '<path d="M20 42a9 9 0 0 1 .6-18A13 13 0 0 1 45 27a7.600 7.600 0 0 1-1 15z" fill="#fff"/>', drops = '<path d="m24 46-2 5M33 46l-2 5M42 46l-2 5" stroke="#9fd8ff" stroke-width="3" stroke-linecap="round"/>'; return `<svg viewBox="8 6 46 46" aria-hidden="true">${c === 0 ? '<circle cx="31" cy="29" r="14" fill="#ffd34d"/>' : (c < 3 ? sun : '') + cloud + (c >= 50 ? drops : '')}</svg>`; },
  words: c => c === 0 ? 'Clear' : c < 3 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c < 50 ? 'Fog' : c < 60 ? 'Drizzle' : c < 70 ? 'Rain' : c < 80 ? 'Snow' : c < 90 ? 'Showers' : 'Thunderstorm',
  async load(force) {
    const city = C.pjos.city.trim(); if (!city || !C.widgets.weather) { this.now = null; this.error = ''; return Widgets.draw(); } if (HOSTED) { this.error = 'Weather works in your own copy, not in this preview.'; return Widgets.draw(); } if (!force && this.key === city && Date.now() - this.at < 12e5) return; this.key = city; this.at = Date.now();
    try { const get = async u => { const r = await fetch(u); if (!r.ok) throw 0; return r.json(); }, g = (await get('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(city))).results?.[0]; if (!g) { this.now = null; this.error = `No city called “${city}”.`; } else { const w = await get(`https://api.open-meteo.com/v1/forecast?latitude=${+g.latitude}&longitude=${+g.longitude}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`); this.error = ''; this.now = { city: String(g.name), temp: Math.round(w.current.temperature_2m), code: w.current.weather_code, text: this.words(w.current.weather_code), high: Math.round(w.daily.temperature_2m_max[0]), low: Math.round(w.daily.temperature_2m_min[0]) }; } } catch { this.error = 'Weather can\'t be reached.'; this.at = 0; } Widgets.draw();
  }
};

// ---------- widgets ----------
const Widgets = {
  draw() {
    const box = $('#widgets'), W = C.widgets, out = []; box.hidden = !W.onDesktop; if (!W.onDesktop) { put(box); return under.poke(); } const G = { 'data-g': 'widget' };
    if (W.clock) out.push(h('div.wd.dial', { ...G, role: 'img', 'aria-label': 'Clock', svg: `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="49" fill="#fbfbfd"/>${Array.from({ length: 60 }, (_, i) => `<line x1="50" y1="${i % 5 ? 4.500 : 4}" x2="50" y2="${i % 5 ? 6.500 : 8}" stroke="#20222c" stroke-opacity="${i % 5 ? .35 : .9}" stroke-width="${i % 5 ? .7 : 1.300}" transform="rotate(${i * 6} 50 50)"/>`).join('')}${Array.from({ length: 12 }, (_, i) => `<text x="${50 + 34.500 * Math.sin((i + 1) * Math.PI / 6)}" y="${53.600 - 34.500 * Math.cos((i + 1) * Math.PI / 6)}" text-anchor="middle" font-size="10.500" font-weight="600" fill="#20222c">${i + 1}</text>`).join('')}<g stroke-linecap="round"><line class="hh" x1="50" y1="50" x2="50" y2="27" stroke="#20222c" stroke-width="4"/><line class="mm" x1="50" y1="50" x2="50" y2="13" stroke="#20222c" stroke-width="3"/><line class="ss" x1="50" y1="58" x2="50" y2="10" stroke="#f08a24" stroke-width="1.100"/></g><circle cx="50" cy="50" r="2.300" fill="#f08a24"/></svg>` }));
    if (W.calendar) { const d = new Date(), first = new Date(d.getFullYear(), d.getMonth(), 1), n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); out.push(h('button.wd', { ...G, onclick: () => openApp('calendar') }, h('h3', d.toLocaleDateString('en', { month: 'long' })), h('div.mini', ...'SMTWTFS'.split('').map(x => h('i', x)), ...Array(first.getDay()).fill(0).map(() => h('span')), ...Array.from({ length: n }, (_, i) => h('span' + (i + 1 === d.getDate() ? '.now' : ''), i + 1))))); }
    if (W.weather) { const w = Weather.now; out.push(w ? h('button.wd', { ...G, onclick: () => openApp('settings', 'widgets') }, h('small', w.city), h('b', w.temp + '°'), h('span', { svg: Weather.art(w.code), style: 'width:38px' }), h('div.grow'), h('small', w.text), h('small', `H:${w.high}° L:${w.low}°`)) : h('button.wd', { ...G, onclick: () => openApp('settings', 'widgets') }, h('small', 'Weather'), h('div.grow'), h('span', { svg: Weather.art(1), style: 'width:64px' }), h('div.grow'), h('small', Weather.error || 'Choose your city'))); }
    if (W.battery && Battery.b) { const p = Battery.b.level, len = 2 * Math.PI * 15; out.push(h('div.wd', G, h('small', 'Battery'), h('div.ring', { svg: `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="none" stroke="#fff4" stroke-width="5"/><circle cx="20" cy="20" r="15" fill="none" stroke="${p < .2 && !Battery.b.charging ? '#ff5b5b' : '#4be08a'}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${len * p} ${len}" transform="rotate(-90 20 20)"/></svg>` }), h('div.grow'), h('small', Math.round(p * 100) + '%' + (Battery.b.charging ? ', charging' : '')))); }
    if (W.music) out.push(h('div.wd', G, h('small', 'Music'), h('div.grow'), h('div.t', Player.name()), h('div.grow'), Player.controls()));
    put(box, ...out.slice(0, innerHeight < 700 && innerWidth > 700 ? 4 : 6)); this.hands(); under.poke(80);
  },
  hands() { const d = new Date(), s = d.getSeconds(), m = d.getMinutes() + s / 60, q = (c, a) => $('#widgets ' + c)?.setAttribute('transform', `rotate(${a} 50 50)`); q('.hh', (d.getHours() % 12 + m / 60) * 30); q('.mm', m * 6); q('.ss', s * 6); }
};
let minute = -1; setInterval(() => { Widgets.hands(); const m = new Date().getMinutes(); if (m !== minute) { minute = m; Bar.status(); if (NC.open) NC.draw(); Days.remind(); Weather.load(); if (new Date().getHours() + m === 0) { Dock.draw(); Widgets.draw(); } } }, 1000);
for (const e of ['online', 'offline']) addEventListener(e, () => { Bar.status(); if (!$('#cc').hidden) CC.draw(); });
addEventListener('resize', () => { Dock.draw(); Widgets.draw(); if (!gl()) plain(); const a = Win.area(); for (const w of Win.list) w.max ? Win.fill(w) : Win.put(w, { w: Math.min(w.w, a.w - 8), h: Math.min(w.h, a.h), x: clamp(w.x, 80 - w.w, Math.max(0, a.w - Math.min(w.w, a.w))), y: clamp(w.y, a.y, Math.max(a.y, a.y + a.h - w.h)) }); });

// ---------- keys ----------
addEventListener('keydown', e => {
  if (root.classList.contains('booting')) return Boot.end(); const w = Win.front();
  if (e.code === 'Space' && (e.ctrlKey || (e.altKey && C.spotlight.altSpace)) && !e.shiftKey) { e.preventDefault(); return Spot.toggle(); }
  if (e.key === 'Escape') { const m = !$('#menu').hidden || !$('#spot').hidden || !$('#launcher').hidden || !$('#cc').hidden; if (m) Pops.shut(); else if (NC.open) NC.toggle(); else if (MC.open) MC.toggle(); return; }
  if (!e.altKey || e.ctrlKey || e.metaKey) return; const f = { ArrowUp: () => MC.toggle(), KeyW: () => w && Win.close(w), KeyM: () => w && Win.minimise(w), Backquote: () => Win.next() }[e.code]; if (f) { e.preventDefault(); f(); }
});

// ---------- opening ----------
const Boot = {
  run(again) {
    const O = C.openingAnimation; if ((!O.show && !again) || calm.matches || !gl()) return this.done?.(); const b = $('#boot'), n = $('#bootname'); Pops.shut(); root.classList.add('booting'); b.getAnimations().forEach(a => a.cancel()); b.hidden = false; n.textContent = C.pjos.name; n.style.fontSize = '100px'; const wide = n.offsetWidth; n.style.fontSize = Math.min(100 * innerWidth * O.sizePercent / 100 / wide, innerHeight * .5) + 'px'; n.grow = 0;
    const t0 = this.t0 = performance.now(), total = ms(O.writingTime), step = () => { if (this.t0 !== t0) return; const p = Math.min((performance.now() - t0) / total, 1); n.grow = p; over.poke(); if (p < 1) requestAnimationFrame(step); else this.timer = setTimeout(() => this.end(), ms(O.hold)); }; requestAnimationFrame(step);
  },
  end() { const b = $('#boot'); if (!this.t0) return; this.t0 = 0; clearTimeout(this.timer); $('#bootname').grow = 1; root.classList.remove('booting'); hide(b, .5); for (const [e, y] of [['#dock', '120px'], ['#bar', '-50px']]) $(e).animate([{ translate: `0 ${y}` }, { translate: '0 0' }], { duration: ms(.6), easing: 'cubic-bezier(.2,1.1,.3,1)' }); $('#widgets').animate([{ opacity: 0, translate: '-30px 0' }, { opacity: 1, translate: '0 0' }], { duration: ms(.6), easing: 'cubic-bezier(.2,.9,.3,1)' }); over.poke(ms(.6) + 100); under.poke(ms(.6) + 100); this.done?.(); }
};
$('#boot').addEventListener('click', () => Boot.end());
