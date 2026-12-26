// The wallpapers are drawn, not photographed: they are sharp on every screen and weigh nothing.
'use strict';
const Wallpaper = (() => {
  const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const ramp = (c, x0, y0, x1, y1, ...stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, col]) => g.addColorStop(p, col)); return g; };

  // Dunes at dusk, a fort on the ridge, kites in the air
  function thar(c, W, H) {
    const u = Math.max(W, H * 1.5) / 1440, hz = H * .6;
    c.fillStyle = ramp(c, 0, 0, 0, hz, [0, '#1d1557'], [.34, '#5a2187'], [.62, '#c9357a'], [.84, '#fb7b46'], [1, '#ffc766']); c.fillRect(0, 0, W, H);
    const r = dice(7); c.fillStyle = '#fff'; for (let i = 0; i < 90; i++) { const y = r() ** 2 * H * .3; c.globalAlpha = (1 - y / (H * .3)) * (.25 + r() * .6); const s = (.5 + r() * .9) * u; c.beginPath(); c.arc(r() * W, y, s, 0, 7); c.fill(); } c.globalAlpha = 1;
    // long thin clouds
    for (let i = 0; i < 9; i++) { const y = H * (.22 + i * .038), x = W * (r() * 1.1 - .1), w = W * (.22 + r() * .4), g = ramp(c, x, 0, x + w, 0, [0, '#ffd9a000'], [.5, i < 4 ? '#ff9fb85e' : '#ffe0a37a'], [1, '#ffd9a000']); c.fillStyle = g; c.beginPath(); c.ellipse(x + w / 2, y, w / 2, (2 + r() * 5) * u, -.02, 0, 7); c.fill(); }
    const sx = W * .69, sy = hz - 62 * u, sr = 84 * u; let g = c.createRadialGradient(sx, sy, sr * .8, sx, sy, sr * 4.6); g.addColorStop(0, '#fff0b8a8'); g.addColorStop(.3, '#ffc56a55'); g.addColorStop(1, '#ff9a5000'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = ramp(c, 0, sy - sr, 0, sy + sr, [0, '#fff8dc'], [1, '#ffd36a']); c.beginPath(); c.arc(sx, sy, sr, 0, 7); c.fill();
    const dune = (pts, fill, rim, rimW = 2) => { c.beginPath(); c.moveTo(-20, H + 20); c.lineTo(-20, pts[0][1]); c.lineTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], mx = (ax + bx) / 2; c.bezierCurveTo(mx, ay, mx, by, bx, by); } c.lineTo(W + 20, pts.at(-1)[1]); c.lineTo(W + 20, H + 20); c.closePath(); c.fillStyle = fill; c.fill(); if (rim) { c.save(); c.clip(); c.strokeStyle = rim; c.lineWidth = rimW * 2 * u; c.stroke(); c.restore(); } };
    const P = a => a.map(([x, y]) => [x * W, y * H]);
    dune(P([[0, .575], [.18, .545], [.4, .585], [.62, .57], [.82, .555], [1, .58]]), ramp(c, 0, H * .54, 0, H * .7, [0, '#d85a5c'], [1, '#a03a63']), '#ffb37a88', 1);
    // the fort
    { const x = W * (W > H ? .33 : .12), b = H * .567, k = u * 1.12, s = '#6d235c', win = '#ffd37a'; c.fillStyle = s; const box = (a, y, w, h) => c.fillRect(x + a * k, b - (y + h) * k, w * k, h * k + 1), dome = (a, y, w) => { c.beginPath(); c.moveTo(x + (a - w) * k, b - y * k); c.bezierCurveTo(x + (a - w * 1.15) * k, b - (y + w * 1.1) * k, x + (a - w * .3) * k, b - (y + w * 1.25) * k, x + a * k, b - (y + w * 1.75) * k); c.bezierCurveTo(x + (a + w * .3) * k, b - (y + w * 1.25) * k, x + (a + w * 1.15) * k, b - (y + w * 1.1) * k, x + (a + w) * k, b - y * k); c.fill(); c.fillRect(x + (a - .7) * k, b - (y + w * 2.3) * k, 1.4 * k, w * .7 * k); };
      box(-40, -70, 330, 102); for (let i = 0; i < 33; i++) box(-40 + i * 10, 32, 6, 6);
      box(0, 30, 74, 46); box(110, 30, 96, 34); box(222, 30, 40, 52); for (const [a, y, w] of [[12, 76, 11], [37, 76, 15], [62, 76, 11], [128, 64, 10], [158, 64, 15], [188, 64, 10], [242, 82, 16]]) { box(a - w * .8, y, w * 1.6, 8); dome(a, y + 8, w); }
      for (const a of [-40, 84, 276]) { c.beginPath(); c.moveTo(x + (a - 4) * k, b + 22 * k); c.lineTo(x + a * k, b - 50 * k); c.lineTo(x + (a + 24) * k, b - 50 * k); c.lineTo(x + (a + 28) * k, b + 70 * k); c.lineTo(x + (a - 4) * k, b + 70 * k); c.fill(); for (let i = 0; i < 3; i++) box(a + i * 9, 50, 6, 6); }
      c.fillStyle = win; for (const [a, y] of [[10, 46], [24, 46], [38, 46], [52, 46], [122, 42], [138, 42], [154, 42], [170, 42], [186, 42], [234, 56], [246, 56], [60, 8], [200, 8]]) { c.beginPath(); c.roundRect(x + a * k, b - (y + 9) * k, 5 * k, 9 * k, [2.5 * k, 2.5 * k, 0, 0]); c.fill(); } }
    dune(P([[0, .6], [.16, .625], [.36, .6], [.55, .655], [.78, .6], [1, .64]]), ramp(c, 0, H * .58, W * .2, H * .85, [0, '#f0784a'], [.5, '#c14463'], [1, '#7c2a63']), '#ffc98c', 1.6);
    // the big dune: one side in the light, one in the shade, a sharp crest between
    const crest = () => { c.moveTo(W * -.02, H * .80); c.bezierCurveTo(W * .2, H * .78, W * .34, H * .6, W * .52, H * .64); c.bezierCurveTo(W * .66, H * .67, W * .5, H * .78, W * .62, H * .84); c.bezierCurveTo(W * .74, H * .9, W * .6, H * .96, W * .66, H * 1.03); };
    c.beginPath(); crest(); c.lineTo(-20, H + 20); c.closePath(); c.fillStyle = ramp(c, 0, H * .62, W * .3, H, [0, '#8b2a68'], [.55, '#5b1d5e'], [1, '#341550']); c.fill();
    c.beginPath(); c.moveTo(W * .52, H * .64); c.bezierCurveTo(W * .66, H * .67, W * .5, H * .78, W * .62, H * .84); c.bezierCurveTo(W * .74, H * .9, W * .6, H * .96, W * .66, H * 1.03); c.lineTo(W + 20, H + 20); c.lineTo(W + 20, H * .72); c.bezierCurveTo(W * .86, H * .67, W * .7, H * .69, W * .52, H * .64); c.fillStyle = ramp(c, W * .5, H * .64, W * .9, H, [0, '#ffc46b'], [.35, '#f98b4c'], [.75, '#d9515f'], [1, '#a5336b']); c.fill();
    c.save(); c.clip(); c.lineWidth = 2.2 * u; for (let i = 0; i < 24; i++) { const y = H * (.69 + i * .0165); c.strokeStyle = i % 2 ? '#ffe0a02e' : '#8c26582b'; c.beginPath(); c.moveTo(W * .48, y); c.bezierCurveTo(W * .64, y + H * .055, W * .8, y - H * .03, W * 1.02, y + H * .028); c.stroke(); } c.restore();
    c.beginPath(); crest(); c.strokeStyle = '#ffe2a6'; c.lineWidth = 2.6 * u; c.stroke();
    // kites
    const kite = (x, y, s, a, c1, c2) => { c.save(); c.strokeStyle = '#ffffff66'; c.lineWidth = 1 * u; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - 30 * u, y + 130 * u, W * (W > H ? .33 : .12) + 42 * u, H * .567 - 92 * u); c.stroke(); c.translate(x, y); c.rotate(a); c.scale(s * u, s * u); c.fillStyle = c1; c.beginPath(); c.moveTo(0, -20); c.lineTo(17, 0); c.lineTo(0, 20); c.lineTo(-17, 0); c.fill(); c.fillStyle = c2; c.beginPath(); c.moveTo(0, -20); c.lineTo(17, 0); c.lineTo(0, 0); c.fill(); c.beginPath(); c.moveTo(0, 20); c.lineTo(-17, 0); c.lineTo(0, 0); c.fill(); c.beginPath(); c.moveTo(0, 17); c.lineTo(6, 29); c.lineTo(-6, 29); c.fill(); c.restore(); };
    kite(W * .5, H * .17, 1.5, .5, '#ffcf3f', '#1fb5a8'); kite(W * .6, H * .31, 1, .25, '#ff4f7b', '#fff1d0'); kite(W * .4, H * .27, .8, .7, '#38b6ff', '#ffe27a');
  }

  // The blue houses of Jodhpur by night
  function neela(c, W, H) {
    const u = Math.max(W, H * 1.5) / 1440, r = dice(21); c.fillStyle = ramp(c, 0, 0, 0, H * .62, [0, '#0c1445'], [.55, '#293a8f'], [1, '#e88a9a']); c.fillRect(0, 0, W, H);
    c.fillStyle = '#fff'; for (let i = 0; i < 80; i++) { c.globalAlpha = .2 + r() * .7; c.beginPath(); c.arc(r() * W, r() * H * .32, (.5 + r()) * u, 0, 7); c.fill(); } c.globalAlpha = 1;
    c.fillStyle = '#fff4d6'; c.beginPath(); c.arc(W * .76, H * .17, 44 * u, 0, 7); c.fill(); c.fillStyle = '#1b2768'; c.beginPath(); c.arc(W * .76 + 17 * u, H * .17 - 9 * u, 39 * u, 0, 7); c.fill();
    const wall = ['#2f7fe0', '#4a9bf0', '#1f62c4', '#69b4f7', '#2a6fd3', '#8cc8fa', '#3558b8'], door = ['#ffb02e', '#ff5d73', '#12b3a6', '#fff1cf'];
    for (let row = 0; row < 8; row++) { const base = H * (.52 + row * .075), s = (46 + row * 15) * u; let x = -r() * s;
      while (x < W) { const w = s * (.8 + r() * .9), h = s * (.9 + r() * 1.1), y = base - h * .55, dark = 1 - row / 9; c.fillStyle = wall[r() * wall.length | 0]; c.fillRect(x, y, w, H); c.fillStyle = `rgba(12,20,80,${.62 * dark})`; c.fillRect(x, y, w, H); c.fillStyle = '#0a144a55'; c.fillRect(x + w * .72, y, w * .28, H); c.fillStyle = '#ffffff40'; c.fillRect(x, y, w, 3 * u);
        const n = 1 + (r() * 2.4 | 0); for (let i = 0; i < n; i++) { const lit = r() < .55, ww = w * .15, xx = x + w * (.1 + i * .22), yy = y + h * .16; c.fillStyle = lit ? '#ffd468' : '#10205f'; c.beginPath(); c.roundRect(xx, yy, ww, ww * 1.5, [ww / 2, ww / 2, 0, 0]); c.fill(); }
        if (r() < .4) { c.fillStyle = door[r() * door.length | 0]; const dw = w * .2; c.beginPath(); c.roundRect(x + w * .3, y + h * .55, dw, h, [dw / 2, dw / 2, 0, 0]); c.fill(); } x += w * .97; } }
  }

  // Leheriya: the diagonal waves of Rajasthani tie-dye
  function leheriya(c, W, H) {
    const u = Math.max(W, H * 1.5) / 1440, bands = ['#e4176b', '#ffb21c', '#fff3da', '#0fa3a3', '#ff5b3a', '#6a1fa0', '#fff3da', '#ffcf3d', '#e4176b', '#1d5fd1'], t = 46 * u; c.fillStyle = '#c4105c'; c.fillRect(0, 0, W, H);
    c.save(); c.translate(W / 2, H / 2); c.rotate(-.62); const R = Math.hypot(W, H) / 2 + 80 * u; c.lineWidth = 2 * u;
    for (let i = 0, y = -R; y < R; i++, y += t) { const col = bands[i % bands.length]; c.fillStyle = col; c.beginPath(); const wave = (x, yy) => yy + Math.sin(x / (58 * u)) * 17 * u + Math.sin(x / (230 * u) + 1) * 26 * u; c.moveTo(-R, wave(-R, y)); for (let x = -R; x <= R; x += 9 * u) c.lineTo(x, wave(x, y)); c.lineTo(R, R); c.lineTo(-R, R); c.fill(); if (i % 2) { c.setLineDash([5 * u, 7 * u]); c.strokeStyle = '#ffffff8c'; c.beginPath(); for (let x = -R; x <= R; x += 9 * u) c.lineTo(x, wave(x, y + t * .5)); c.stroke(); c.setLineDash([]); } }
    c.restore(); c.fillStyle = ramp(c, 0, 0, W, H, [0, '#ffffff1f'], [.5, '#ffffff00'], [1, '#2a004a66']); c.fillRect(0, 0, W, H);
  }

  // Folded sheets in the blue and violet of the PJ logo
  function ribbon(c, W, H) {
    c.fillStyle = ramp(c, 0, 0, W, H, [0, '#0c2f7a'], [.5, '#1c6fe0'], [1, '#141b5c']); c.fillRect(0, 0, W, H);
    const sheet = (a, g) => { c.beginPath(); c.moveTo(a[0] * W, a[1] * H); for (let i = 2; i < a.length; i += 6) c.bezierCurveTo(...a.slice(i, i + 6).map((v, k) => v * (k % 2 ? H : W))); c.lineTo(W * 1.1, H * 1.2); c.lineTo(-W * .1, H * 1.2); c.closePath(); c.fillStyle = g; c.shadowColor = '#04103f99'; c.shadowBlur = W * .035; c.shadowOffsetY = -H * .012; c.fill(); c.shadowColor = 'transparent'; c.save(); c.clip(); c.strokeStyle = '#d9f1ff'; c.lineWidth = Math.max(3, W * .0045); c.stroke(); c.restore(); };
    sheet([-.1, .5, .15, .1, .3, .02, .52, .2, .7, .36, .84, .3, 1.1, -.1], ramp(c, 0, H * .1, W * .8, H, [0, '#27b2f2'], [.45, '#1a7df0'], [1, '#2a35b8']));
    sheet([-.1, .86, .2, .7, .3, .28, .55, .42, .78, .55, .86, .66, 1.1, .3], ramp(c, W * .1, H * .4, W, H, [0, '#4a6cf7'], [.4, '#6b4ff0'], [.8, '#b05af2'], [1, '#ff8bc4']));
    sheet([-.1, 1.02, .25, 1.05, .4, .6, .6, .72, .76, .82, .9, .94, 1.1, .66], ramp(c, W * .2, H * .7, W, H, [0, '#101a63'], [.5, '#2b2f9f'], [1, '#19b0ea']));
  }

  const list = { thar: ['Thar dusk', thar], neela: ['Blue city', neela], leheriya: ['Leheriya', leheriya], ribbon: ['PJ blue', ribbon] };
  let photo = null, cache = null;
  return {
    list,
    setPhoto(img) { photo = img; cache = null; },
    paint(id, c, W, H) { if (id === 'photo' && photo) { const k = Math.max(W / photo.width, H / photo.height), w = photo.width * k, h = photo.height * k; c.drawImage(photo, (W - w) / 2, (H - h) / 2, w, h); } else (list[id] || list.thar)[1](c, W, H); },
    // the finished picture in the size of the screen, drawn once
    screen(id) { const W = innerWidth, H = innerHeight, d = Math.min(devicePixelRatio || 1, 2), key = [id, W, H, d].join(); if (cache?.key !== key) { const cv = document.createElement('canvas'); cv.width = W * d; cv.height = H * d; const c = cv.getContext('2d'); c.scale(d, d); this.paint(id, c, W, H); cache = { key, cv }; } return cache.cv; }
  };
})();
