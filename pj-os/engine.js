// Draws the pieces of glass. Uses the MIT-licensed glass shader (glass.js, see licenses/glass-shader-MIT.txt).
// A Surface is one canvas. Every element with data-g="<look>" inside its host gets a piece of glass at its own place.
'use strict';
const Glass = (() => {
  const VS = '#version 300 es\nvoid main(){vec2 t=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(t*2.-1.,0,1);}';
  const FLAT = '#version 300 es\nprecision highp float;uniform sampler2D t;uniform vec2 z;out vec4 o;void main(){o=vec4(texture(t,vec2(gl_FragCoord.x,z.y-gl_FragCoord.y)/z).rgb,1);}';
  const all = [], state = { looks: {}, low: false, scale: 1 };
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

  // Letters as a distance field. The shader needs it to bend light along the strokes.
  const FS = 150, PAD = 26, fields = new Map();
  function field(text, font, spacing) {
    const key = font + '|' + spacing + '|' + text; if (fields.has(key)) return fields.get(key);
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), set = () => { c.font = font; c.letterSpacing = spacing * FS + 'px'; };
    set(); const w = c.canvas.width = Math.ceil(c.measureText(text).width + 2 * PAD), h = c.canvas.height = Math.ceil(FS * 1.06 + 2 * PAD);
    set(); c.textBaseline = 'alphabetic'; const m = c.measureText('B'); c.fillText(text, PAD, PAD + (FS * 1.06 + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
    const a = c.getImageData(0, 0, w, h).data, INF = 1e9, n = Math.max(w, h), g = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    const line = (f, o, s, len) => {
      for (let q = 0; q < len; q++) g[q] = f[o + q * s];
      let j = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < len; q++) { let t; do { const p = v[j]; t = (g[q] + q * q - g[p] - p * p) / (2 * q - 2 * p); } while (t <= z[j] && --j > -1); v[++j] = q; z[j] = t; z[j + 1] = INF; }
      j = 0; for (let q = 0; q < len; q++) { while (z[j + 1] < q) j++; f[o + q * s] = (q - v[j]) ** 2 + g[v[j]]; }
    };
    const edt = inside => {
      const f = new Float64Array(w * h);
      for (let i = 0; i < w * h; i++) { const e = a[i * 4 + 3] / 255, q = inside ? e : 1 - e; f[i] = q >= 1 ? INF : q <= 0 ? 0 : (q * .5) ** 2; }
      for (let x = 0; x < w; x++) line(f, x, w, h); for (let y = 0; y < h; y++) line(f, y * w, 1, w); return f;
    };
    const out = edt(false), inn = edt(true), s = new Float32Array(w * h), t = new Float32Array(w * h), R = 3;
    for (let i = 0; i < w * h; i++) s[i] = Math.sqrt(out[i]) - Math.sqrt(inn[i]);
    const b = s.slice();
    for (let k = 0; k < 2; k++) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let u = 0; for (let e = -R; e <= R; e++) u += b[y * w + clamp(x + e, 0, w - 1)]; t[y * w + x] = u / (2 * R + 1); }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let u = 0; for (let e = -R; e <= R; e++) u += t[clamp(y + e, 0, h - 1) * w + x]; b[y * w + x] = u / (2 * R + 1); }
    }
    const px = new Float32Array(w * h * 2); for (let i = 0; i < w * h; i++) { px[2 * i] = s[i] / 512; px[2 * i + 1] = b[i] / 512; }
    const r = { w, h, px, key }; fields.set(key, r); if (fields.size > 12) fields.delete(fields.keys().next().value); return r;
  }

  class Surface {
    // host: where the [data-g] elements are.  paint(ctx, W, H): what lies behind the glass.  solid: also show that picture.
    constructor(canvas, host, paint, solid) {
      Object.assign(this, { cv: canvas, host, paint, solid, back: document.createElement('canvas'), dirty: true, fresh: true, until: 0, freshUntil: 0, tex: new Map() });
      this.c = this.back.getContext('2d', { alpha: false });
      const gl = this.gl = window.GLASS_GLSL && canvas.getContext('webgl2', { antialias: false, alpha: !solid, premultipliedAlpha: true }); if (!gl) return;
      const make = fs => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); } gl.linkProgram(p); return p; };
      this.flat = make(FLAT); this.glass = make(window.GLASS_GLSL); if (!gl.getProgramParameter(this.glass, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(this.glass)); return; }
      this.zl = gl.getUniformLocation(this.flat, 'z'); gl.useProgram(this.glass); gl.uniform1i(gl.getUniformLocation(this.glass, 'gDesktop'), 0); gl.uniform1i(gl.getUniformLocation(this.glass, 'gSdf'), 1);
      gl.uniformBlockBinding(this.glass, gl.getUniformBlockIndex(this.glass, 'Params'), 0);
      this.ub = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.ub); gl.bufferData(gl.UNIFORM_BUFFER, 176, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ub);
      this.pic = this.texture(0, gl.LINEAR_MIPMAP_LINEAR); this.none = this.texture(1, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 1, 1, 0, gl.RG, gl.FLOAT, new Float32Array(2));
      gl.bindVertexArray(gl.createVertexArray()); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      canvas.addEventListener('webglcontextlost', () => { this.ok = false; document.documentElement.classList.add('nogl'); });
      this.ok = true; all.push(this);
    }
    texture(unit, min) {
      const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    }
    poke(ms = 0) { this.dirty = true; this.until = Math.max(this.until, performance.now() + ms); }
    repaint(ms = 0) { this.fresh = true; this.freshUntil = Math.max(this.freshUntil, performance.now() + ms); this.poke(ms); }
    draw(now) {
      const gl = this.gl, w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, state.low ? 1 : w > 1500 ? 1.25 : 2), W = Math.round(w * d), H = Math.round(h * d); if (W < 8 || H < 8) return; this.dirty = false;
      if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; this.fresh = true; }
      gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.pic);
      if (this.fresh || this.freshUntil) {
        this.fresh = false; const moving = now < this.freshUntil; if (!moving) this.freshUntil = 0; const q = this.q = (moving ? .5 : 1) * clamp(state.scale, .5, 1), bw = Math.round(W * q), bh = Math.round(H * q);
        if (this.back.width !== bw || this.back.height !== bh) { this.back.width = bw; this.back.height = bh; }
        this.c.setTransform(d * q, 0, 0, d * q, 0, 0); this.paint(this.c, w, h); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.back); gl.generateMipmap(gl.TEXTURE_2D);
      }
      if (this.solid) { gl.useProgram(this.flat); gl.uniform2f(this.zl, W, H); gl.drawArrays(gl.TRIANGLES, 0, 3); } else { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
      gl.useProgram(this.glass); gl.enable(gl.BLEND); gl.enable(gl.SCISSOR_TEST);
      for (const e of this.host.querySelectorAll('[data-g]')) {
        const o = state.looks[e.dataset.g]; if (!o) continue; const r = e.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < -60 || r.top > h + 60) continue;
        const layer = e.closest('[data-layer]'), alpha = layer ? +getComputedStyle(layer).opacity : 1; if (alpha < .01) continue;
        const clip = e.closest('[data-clip]'), k = clip && clip !== e ? clip.getBoundingClientRect() : null;
        if (o.shape === 2) this.letters(e, o, r, alpha, W, H, d); else this.piece(r.x, r.y, r.width, r.height, o.r ?? (parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0), o, alpha, W, H, d, e, k);
      }
    }
    piece(x, y, w, h, radius, o, alpha, W, H, d, e, clip, scale = 1) {
      const gl = this.gl, m = Math.min(o.sh[1] * 2.5, 90) + 24, sh = o.shape || 0; let x0 = Math.max(0, Math.floor((x - m) * d)), y0 = Math.max(0, Math.floor((y - m) * d)), x1 = Math.min(W, Math.ceil((x + w + m) * d)), y1 = Math.min(H, Math.ceil((y + h + m) * d));
      if (clip) { x0 = Math.max(x0, Math.floor(clip.left * d)); y0 = Math.max(y0, Math.floor(clip.top * d)); x1 = Math.min(x1, Math.ceil(clip.right * d)); y1 = Math.min(y1, Math.ceil(clip.bottom * d)); }
      if (x1 <= x0 || y1 <= y0) return; const r = Math.min(radius, Math.min(w, h) / 2);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, new Float32Array([
        W, H, (x + w / 2) * d, (y + h / 2) * d,   w * d, h * d, 0, 0,   W, H, d, 0,   ...o.s,   o.grain || 0, r, o.sh[0], Math.max(o.sh[1], .5),   ...o.t, alpha,   x0, y0, x1, y1,
        0, sh === 2 ? 5 : 4, m, 1,   sh, this.q || 1, o.b, 0,   ...(sh === 2 ? [scale, 0, 0, 0] : sh === 3 ? [e.tail || 0, 6.4, 1, 0] : [e.glow || 0, e.gx || 0, e.gy || 0, Math.max(w, 60)]),   o.fx, o.k ?? 1, o.a ?? 1, state.low ? 8 : 0 ]));
      gl.scissor(x0, H - y1, x1 - x0, y1 - y0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    letters(e, o, r, alpha, W, H, d) {
      const text = e.textContent; if (!text.trim()) return; const gl = this.gl, st = getComputedStyle(e), size = parseFloat(st.fontSize), f = field(text, `${st.fontWeight} ${FS}px ${st.fontFamily}`, o.spacing ?? -.045), k = FS / size, grow = e.grow ?? 1;
      let t = this.tex.get(f.key); gl.activeTexture(gl.TEXTURE1);
      if (!t) { t = { id: this.texture(1, gl.LINEAR), grow: -1 }; this.tex.set(f.key, t); if (this.tex.size > 6) { const [old, v] = this.tex.entries().next().value; gl.deleteTexture(v.id); this.tex.delete(old); } }
      gl.bindTexture(gl.TEXTURE_2D, t.id);
      if (t.grow !== grow) {
        // opening animation: the strokes swell up from thin threads, from the first letter to the last
        let px = f.px; if (grow < 1) { px = new Float32Array(f.px.length); const soft = .34, off = new Float32Array(f.w); for (let i = 0; i < f.w; i++) { const p = clamp((grow * (1 + soft) - i / f.w) / soft, 0, 1); off[i] = (1 - p * p * (3 - 2 * p)) * 24 / 512; } for (let i = 0, n = f.w * f.h; i < n; i++) { const a = off[i % f.w]; px[2 * i] = f.px[2 * i] + a; px[2 * i + 1] = f.px[2 * i + 1] + a; } }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, f.w, f.h, 0, gl.RG, gl.FLOAT, px); t.grow = grow;
      }
      gl.activeTexture(gl.TEXTURE0); const w = f.w / k, h = f.h / k; this.piece(r.x + r.width / 2 - w / 2, r.y + r.height / 2 - h / 2, w, h, 0, o, alpha, W, H, d, e, null, 1 / k);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.none); gl.activeTexture(gl.TEXTURE0);
    }
  }

  // One clock for all surfaces. Nothing is drawn while nothing changes.
  let last = 0, run = 0, sum = 0;
  function tick(t) {
    const now = performance.now(); let moving = false;
    for (const s of all) if (s.ok && (s.dirty || s.until)) { if (now >= s.until) s.until = 0; s.draw(now); moving = true; }      // the last round comes after the animation has ended
    if (moving && now - last < 400) { sum += now - last; if (++run >= 40) { if (state.auto && sum / run > 36) { state.low = true; for (const s of all) s.repaint(); } run = sum = 0; } } else run = sum = 0;
    last = now; requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  addEventListener('resize', () => { for (const s of all) s.repaint(); });
  return { Surface, state, forget: () => { fields.clear(); for (const s of all) { for (const v of s.tex.values()) s.gl.deleteTexture(v.id); s.tex.clear(); s.repaint(); } } };
})();
