/* PJ RGHS One - documents of a case.
   Files stay in this browser (IndexedDB). They are joined into one PDF (letter first), pictures are made smaller to fit the portal limit.
   Used by one.html (adds files, makes the PDF) and by the background worker (hands the ready PDF to the portal page). */
(function (root) {
  'use strict';
  let dbp = null;
  const open = () => (dbp = dbp || new Promise((res, rej) => {
    const r = indexedDB.open('pj-one-docs', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('parts'); r.result.createObjectStore('out'); };
    r.onsuccess = () => res(r.result); r.onerror = () => { dbp = null; rej(r.error); };
  }));
  const tx = async (store, mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error); }); };
  const D = {
    /** [{id, name, type, mime, size, bytes}] of one case */
    parts: async (id) => (await tx('parts', 'readonly', (o) => o.get(id))) || [],
    setParts: (id, list) => tx('parts', 'readwrite', (o) => (list.length ? o.put(list, id) : o.delete(id))),
    out: (id) => tx('out', 'readonly', (o) => o.get(id)),
    setOut: (id, v) => tx('out', 'readwrite', (o) => (v ? o.put(v, id) : o.delete(id))),
    async index() { // {caseId: [{name,type,size}]} without the file bytes
      const d = await open(), out = {};
      await new Promise((res, rej) => { const c = d.transaction('parts').objectStore('parts').openCursor(); c.onerror = () => rej(c.error);
        c.onsuccess = () => { const k = c.result; if (!k) return res(); out[k.key] = k.value.map((p) => ({ id: p.id, name: p.name, type: p.type, size: p.size })); k.continue(); }; });
      return out;
    }
  };

  const isPdf = (p) => /pdf/i.test(p.mime) || /\.pdf$/i.test(p.name);
  const isPic = (p) => /^image\//i.test(p.mime) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(p.name);
  D.accepts = (f) => isPdf({ mime: f.type || '', name: f.name }) || isPic({ mime: f.type || '', name: f.name });

  const A4 = [595.28, 841.89];
  async function picture(p, side, q) {
    const bmp = await createImageBitmap(new Blob([p.bytes], { type: p.mime || 'image/jpeg' }));
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h); bmp.close();
    return jpeg(c, q);
  }
  const jpeg = async (c, q) => new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg', q))).arrayBuffer());

  function wrap(text, width, measure) {
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const w of para.split(' ')) { const t = line ? line + ' ' + w : w; if (line && measure(t) > width) { out.push(line); line = w; } else line = t; }
      out.push(line);
    }
    return out;
  }
  async function letterPages(pdf, PDFLib, text) {
    const t = String(text).replace(/\u20b9/g, 'Rs. ').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u00a0/g, ' ').replace(/\r/g, '');
    const M = 64, size = 11, lh = 16, per = Math.floor((A4[1] - 2 * M) / lh);
    if (/^[\x0a\x20-\x7e\u00a1-\u00ff]*$/.test(t)) {
      const font = await pdf.embedFont(PDFLib.StandardFonts.TimesRoman), bold = await pdf.embedFont(PDFLib.StandardFonts.TimesRomanBold);
      const lines = wrap(t, A4[0] - 2 * M, (s) => font.widthOfTextAtSize(s, size));
      for (let i = 0; i < lines.length; i += per) { const pg = pdf.addPage(A4); lines.slice(i, i + per).forEach((l, j) => pg.drawText(l, { x: M, y: A4[1] - M - j * lh, size, font: /^Subject:/.test(l) ? bold : font })); }
      return;
    }
    // Hindi letter: drawn by the browser (joins the letters correctly), kept as a picture
    const k = 2.2, c = document.createElement('canvas'); c.width = A4[0] * k; c.height = A4[1] * k;
    const g = c.getContext('2d'); const f = size * k + 'px Mukta, "Nirmala UI", "Noto Sans Devanagari", sans-serif';
    try { await document.fonts.load(f, t.slice(0, 200)); } catch (e) { /* system font */ }
    g.font = f; const lines = wrap(t, (A4[0] - 2 * M) * k, (s) => g.measureText(s).width);
    for (let i = 0; i < lines.length; i += per) {
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; g.font = f;
      lines.slice(i, i + per).forEach((l, j) => g.fillText(l, M * k, (M + (j + 0.8) * lh) * k));
      const im = await pdf.embedJpg(await jpeg(c, 0.8)), pg = pdf.addPage(A4); pg.drawImage(im, { x: 0, y: 0, width: A4[0], height: A4[1] });
    }
  }
  /** every page of a scanned PDF as a smaller picture (only when the file is over the limit) */
  async function flatPages(p, side, q) {
    const L = root.pdfjsLib, doc = await L.getDocument({ data: new Uint8Array(p.bytes).slice(), isEvalSupported: false }).promise, out = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i), v = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: side / Math.max(v.width, v.height) });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvasContext: g, viewport: vp }).promise; out.push({ bytes: await jpeg(c, q), w: v.width, h: v.height });
    }
    return out;
  }
  /** -> {bytes, pages, size, tight}. Throws an Error with a message for the person. */
  D.build = async function (o) {
    const PDFLib = root.PDFLib; if (!PDFLib) throw new Error('PDF library load nahi hui. Page dobara kholein.');
    const max = (o.maxMB || 10) * 1048576;
    let bytes = null, pages = 0;
    const some = (o.parts || []).length > 0, pdfs = (o.parts || []).some(isPdf) && !!root.pdfjsLib, pics = (o.parts || []).some((p) => !isPdf(p));
    for (const [side, q, flat] of [[1800, 0.75, false], [1400, 0.6, false], [1500, 0.55, true], [1200, 0.45, true], [1000, 0.35, true], [850, 0.28, true]]) {
      if (bytes && (!some || (flat && !pdfs && !pics) || (!flat && !pics))) continue; // nothing left to make smaller this way
      const pdf = await PDFLib.PDFDocument.create();
      pdf.setTitle(o.title || 'RGHS documents'); pdf.setProducer('PJ RGHS One');
      if (o.letter) await letterPages(pdf, PDFLib, o.letter);
      for (const p of o.parts || []) {
        if (isPdf(p) && flat && pdfs) {
          for (const x of await flatPages(p, side, q)) { const im = await pdf.embedJpg(x.bytes); pdf.addPage([x.w, x.h]).drawImage(im, { x: 0, y: 0, width: x.w, height: x.h }); }
        } else if (isPdf(p)) {
          let src; try { src = await PDFLib.PDFDocument.load(p.bytes); } catch (e) { throw new Error('"' + p.name + '" nahi khuli. Shayad password lagi ya kharab PDF hai.'); }
          (await pdf.copyPages(src, src.getPageIndices())).forEach((x) => pdf.addPage(x));
        } else {
          let im; try { im = await pdf.embedJpg(await picture(p, side, q)); } catch (e) { throw new Error('"' + p.name + '" photo nahi khuli.'); }
          const land = im.width > im.height, W = land ? A4[1] : A4[0], H = land ? A4[0] : A4[1], m = 18, k = Math.min((W - 2 * m) / im.width, (H - 2 * m) / im.height);
          pdf.addPage([W, H]).drawImage(im, { x: (W - im.width * k) / 2, y: (H - im.height * k) / 2, width: im.width * k, height: im.height * k });
        }
      }
      pages = pdf.getPageCount(); if (!pages) throw new Error('Koi document nahi hai.');
      bytes = await pdf.save();
      if (bytes.length <= max) return { bytes, pages, size: bytes.length };
    }
    throw new Error('PDF ' + (bytes.length / 1048576).toFixed(1) + ' MB ki hai, limit ' + (o.maxMB || 10) + ' MB hai. Kam page lagayein ya kam DPI par scan karein.');
  };
  D.b64 = (bytes) => { const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  root.PJDocs = D;
})(typeof self !== 'undefined' ? self : globalThis);
