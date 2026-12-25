// PJ RGHS One end to end: the extension in Chromium against mock portal pages (query panel, reject appeal, less paid appeal).
// Proves the whole chain: read queries -> draft -> documents -> one PDF -> form filled -> the PERSON presses Submit -> case moves on.
// Usage: node tests/one-e2e.js [--shots]      (synthetic data only)
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http'), https = require('https'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { PDFDocument } = require('../lib/pdf-lib.min.js');
const ROOT = path.join(__dirname, '..'), SHOTS = process.argv.includes('--shots'), OUT = process.env.PJ_OUT || path.join(os.tmpdir(), 'pj-one-e2e');
fs.mkdirSync(OUT, { recursive: true });
const VENDOR = fs.readFileSync(path.join(__dirname, 'vendor/jquery-3.7.1.min.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'vendor/jquery.dataTables-1.13.11.min.js'), 'utf8');

const back = (n) => { const d = new Date(Date.now() - n * 86400000); const p = (x) => String(x).padStart(2, '0'); return { iso: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), dmy: p(d.getDate()) + '-' + p(d.getMonth() + 1) + '-' + d.getFullYear() }; };
const tid = (n, k) => back(n).iso.replace(/-/g, '') + '1011' + String(4000 + k);
// 12 OPD queries so that the DataTable has a second page
const Q = []; for (let i = 0; i < 12; i++) Q.push({ tid: tid(20, i), name: 'Query Patient ' + (i + 1), amount: 500 + i, date: back(12 - (i % 5)), st: i === 11 ? '7' : '2', dept: i === 10 ? '1' : '2', text: i === 0 ? 'Kindly attach final itemized bill, and investigation report.' : i === 1 ? 'Mention chief complaints with duration' : 'Attach final bill' });
const REJ = { tid: tid(25, 50), name: 'Reject Patient', amount: 1466 }, LESS = { tid: tid(40, 60), name: 'Less Patient', amount: 13400, approved: 10900 };
let rejStatus = 'Claim rejected by TPA';

const css = '<style>body{font:14px Arial;margin:0}.h{background:#0a7;color:#fff;padding:10px 16px}.w{margin:14px}.modal{display:none;position:fixed;inset:60px 25% auto 5%;background:#fff;border:2px solid #888;padding:14px}.modal.show{display:block}td,th{padding:4px 8px}textarea{width:90%;height:90px}</style>';
const queryPage = () => `<!doctype html><meta charset="utf-8"><title>RGHS</title>${css}<body><div class="h">RGHS <span>Welcome TEST HOSPITAL</span></div><div class="w"><h4>Claim Query Panel</h4>
  <select id="qpStatus"><option value="">Select</option><option value="1">Pending with TPA</option><option value="2">Pending with Hospital From TPA</option><option value="8">Pending with CU</option><option value="7">Pending with Hospital From CU</option><option value="21">Audit Claim Query Pending with Hospital</option></select>
  <select id="dep"><option value="">Select</option><option value="2">OPD</option><option value="1">IPD/DC</option></select> <button type="button" id="go">SEARCH</button>
  <table id="t"><thead><tr><th>S. No.</th><th>Transaction Id</th><th>Patient Name</th><th>RGHS Card Number</th><th>Mobile No.</th><th>Status</th><th>Query Date</th><th>Hospital Claim Amount</th></tr></thead><tbody></tbody></table></div>
  <div class="modal" id="m"><button class="close" type="button">x</button><h4>Query Details</h4><table id="d" border="1"><thead><tr><th>Transaction Id</th><th>Query Date</th><th>Query</th><th>Created By</th><th>View Document</th></tr></thead><tbody></tbody></table>
   <p><label for="rep">Hospital Reply</label><br><textarea id="rep" name="hospitalReply" maxlength="600"></textarea></p><p>Upload Document <input type="file" id="f" accept="application/pdf"></p><button type="button" id="sub">SUBMIT</button><div class="alert" id="al" style="display:none"></div></div>
  <script>${VENDOR}</script><script>window.__submits=[];$(function(){var t=$('#t').DataTable({pageLength:5});
   $('#go').on('click',function(){$.getJSON('/RGHS/__q?s='+$('#qpStatus').val()+'&d='+$('#dep').val(),function(r){t.clear();t.rows.add(r.map(function(x,i){return [i+1,'<a href="javascript:void(0)" class="o">'+x.tid+'</a>',x.name,'9900','90000',$('#qpStatus option:selected').text(),x.date+' 09:40:12 PM',x.amount]})).draw();});});
   $('#t').on('click','.o',function(){var id=$(this).text();$.getJSON('/RGHS/__d?t='+id,function(x){$('#d tbody').html('<tr><td>'+x.tid+'</td><td>'+x.date+' 09:40:12 PM</td><td>'+x.text+'</td><td>TPA</td><td><a>View</a></td></tr>');$('#rep').val('');$('#f').val('');$('#al').hide();$('#m').addClass('show').data('tid',x.tid)})});
   $('.close').on('click',function(){$('#m').removeClass('show')});
   $('#sub').on('click',function(){window.__submits.push({tid:$('#m').data('tid'),text:$('#rep').val(),file:$('#f')[0].files[0]&&$('#f')[0].files[0].name,size:$('#f')[0].files[0]&&$('#f')[0].files[0].size});setTimeout(function(){$('#al').text('Query reply submitted successfully').show()},300)});
  });</script></body>`;
const appealPage = (list, title) => `<!doctype html><meta charset="utf-8"><title>RGHS</title>${css}<body><div class="h">RGHS <span>Welcome TEST HOSPITAL</span></div><div class="w"><h4>${title}</h4>
  <label for="transactionId">Transaction Id</label> <input type="text" id="transactionId"> <button type="button" id="go">Search</button><div id="r"></div></div>
  <script>${VENDOR}</script><script>window.__submits=[];var L=${JSON.stringify(list)};$('#go').on('click',function(){var v=$('#transactionId').val();setTimeout(function(){$('#r').html(L.indexOf(v)<0?'<p>No record found</p>':'<table border=1><tr><th>Transaction Id</th><th>Amount</th><th>TPA Remarks</th></tr><tr><td>'+v+'</td><td>1</td><td>Implant cost restricted</td></tr></table><p>Appeal Remarks<br><textarea id="rk" name="appealRemark"></textarea></p><input type="file" name="doc1"><input type="file" name="doc2"><button type="button" id="sub">Submit</button>');
   $('#sub').on('click',function(){window.__submits.push({tid:v,text:$('#rk').val(),size:$('[name=doc1]')[0].files[0]&&$('[name=doc1]')[0].files[0].size});});},200)});</script></body>`;
const table = (id, H, R) => `<!doctype html><meta charset="utf-8"><title>RGHS</title>${css}<body><div class="h">RGHS <span>Welcome TEST HOSPITAL</span></div><div class="w"><table id="${id}"><thead><tr>${H.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${R.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div><script>${VENDOR}</script><script>$('#${id}').DataTable()</script></body>`;
const tracker = () => table('tbl', ['S.No.', 'Transaction Id', 'Patient Name', 'Gender', 'Age', 'RGHS Card No.', 'Department', 'Transaction Id Created On', 'Hospital Claim Amount', 'Transaction Id Status', 'Remarks'],
  [[1, REJ.tid, REJ.name, 'Male', 40, '99', 'OPD', back(25).dmy, REJ.amount, rejStatus, 'Documents not attached'], [2, LESS.tid, LESS.name, 'Female', 50, '98', 'IPD', back(40).dmy, LESS.amount, 'Payment done', '']].concat(Q.slice(0, 3).map((q, i) => [3 + i, q.tid, q.name, 'Male', 30, '97', 'OPD', back(20).dmy, q.amount, 'Query raised by TPA', ''])));
const payment = () => table('pay', ['S.No.', 'TID', 'Patient Name', 'Hospital Claim Amount', 'CU Approved Amount', 'Paid Amount', 'UTR No', 'Payment Date', 'Payment Status'], [[1, LESS.tid, LESS.name, LESS.amount, LESS.approved, LESS.approved, 'UTR0007771', back(3).dmy, 'Paid']]);
const hospital = () => { const R = Q.slice(0, 3).concat(REJ).map((q, i) => ['MR' + (700 + i), q.name, back(20).iso.slice(5, 7) + '/' + back(20).iso.slice(8) + '/' + back(20).iso.slice(0, 4), 'APPOINTMENT', q.tid, 'B' + i, i === 2 ? 'DR TEST A (Medicine)' : 'DR TEST A (Medicine)', 1, i === 2 ? q.amount - 100 : q.amount]);
  return `<!doctype html><meta charset="utf-8"><title>Hospital</title><table border="1"><thead><tr>${['UHID No', 'Patient Name', 'Date', 'Type', 'Claim Ref', 'Bill No', 'Service', 'Qty', 'Net'].map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${R.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`; };

(async () => {
  const res = [], ok = (n, p, info = '') => { res.push(!!p); console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${p ? '' : '  ' + String(info).slice(0, 500)}`); };
  const pdfOf = async (n) => { const d = await PDFDocument.create(); for (let i = 0; i < n; i++) d.addPage([300, 400]); return Buffer.from(await d.save()); };
  const bill = { name: 'final_bill.pdf', mimeType: 'application/pdf', buffer: await pdfOf(2) }, report = { name: 'usg report.pdf', mimeType: 'application/pdf', buffer: await pdfOf(1) };
  // The portal and the hospital software are real local servers: tabs that the extension opens or reloads by itself must reach them too.
  const tls = fs.mkdtempSync(path.join(os.tmpdir(), 'pj-tls-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=rghs.rajasthan.gov.in', '-keyout', path.join(tls, 'k.pem'), '-out', path.join(tls, 'c.pem')], { stdio: 'ignore' });
  const portal = (rq, rs) => {
    const u = new URL(rq.url, 'https://x'), p = u.pathname, J = (o) => { rs.writeHead(200, { 'content-type': 'application/json' }); rs.end(JSON.stringify(o)); };
    if (/__q$/.test(p)) return setTimeout(() => J(Q.filter((q) => q.st === u.searchParams.get('s') && q.dept === u.searchParams.get('d')).map((q) => ({ tid: q.tid, name: q.name, amount: q.amount, date: q.date.dmy }))), 120);
    if (/__d$/.test(p)) { const q = Q.find((x) => x.tid === u.searchParams.get('t')); return J({ tid: q.tid, date: q.date.dmy, text: q.text }); }
    rs.writeHead(200, { 'content-type': 'text/html' });
    rs.end(/hosQueryPanel/.test(p) ? queryPage() : /tmsRejectedReopen/.test(p) ? appealPage([REJ.tid], 'Appeal Against Rejected TIDs') : /tmsShortPayment/.test(p) ? appealPage([LESS.tid], 'Appeal Against less paid TIDs') : /tmsBisTrack/.test(p) ? tracker() : /tmsPaymentTrack/.test(p) ? payment() : '<!doctype html><body>Welcome TEST HOSPITAL</body>');
  };
  const up = (srv) => new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
  const sv1 = https.createServer({ key: fs.readFileSync(path.join(tls, 'k.pem')), cert: fs.readFileSync(path.join(tls, 'c.pem')) }, portal), sv2 = http.createServer((rq, rs) => { rs.writeHead(200, { 'content-type': 'text/html' }); rs.end(hospital()); });
  const p1 = await up(sv1), p2 = await up(sv2);
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pj-one-')), { headless: true, channel: 'chromium', acceptDownloads: true, viewport: { width: 1380, height: 860 }, deviceScaleFactor: SHOTS ? 2 : 1, args: [`--disable-extensions-except=${ROOT}`, `--load-extension=${ROOT}`, '--no-proxy-server', '--ignore-certificate-errors', `--host-resolver-rules=MAP rghs.rajasthan.gov.in:443 127.0.0.1:${p1},MAP 117.211.8.251:80 127.0.0.1:${p2}`] });
  const errs = [], watch = (p, n) => { p.on('pageerror', (e) => errs.push(n + ': ' + e.message)); p.on('console', (m) => m.type() === 'error' && !/favicon|ERR_|Failed to load/.test(m.text()) && errs.push(n + ' console: ' + m.text())); return p; };
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 }), id = new URL(sw.url()).host, P = 'https://rghs.rajasthan.gov.in/RGHS/';
  const get = (k) => sw.evaluate((x) => chrome.storage.local.get(x), k), until = async (f, ms = 15000) => { const e = Date.now() + ms; let v; while (Date.now() < e) { v = await f(); if (v) return v; await new Promise((r) => setTimeout(r, 150)); } return v; };
  const panel = (p, sel) => p.locator('[data-pj-rghs="assist"] ' + sel);

  // 1) tracker and payment pages make the appeal cases by themselves
  const tr = watch(await ctx.newPage(), 'tracker'); await tr.goto(P + 'tmsBisTrack'); const py = watch(await ctx.newPage(), 'payment'); await py.goto(P + 'tmsPaymentTrack');
  let c = await until(async () => { const x = (await get('cases')).cases || {}; return x['rejected:' + REJ.tid] && x['less:' + LESS.tid] ? x : null; });
  ok('O1 reject and less-paid TIDs become appeal cases by themselves', !!c, JSON.stringify((await get('cases')).cases));
  ok('O1 the less-paid case has the right amount', c && c['less:' + LESS.tid].less === 2500, JSON.stringify(c && c['less:' + LESS.tid]));
  ok('O1 notifications are shown by Chrome', await until(async () => Object.keys(await sw.evaluate(() => chrome.notifications.getAll())).length >= 1), '');
  await py.close();

  // 2) hospital software with other column names
  await sw.evaluate(() => chrome.storage.local.set({ hospital: { url: 'http://117.211.8.251/', map: { tid: 'Claim Ref', item: 'Service', mr: 'UHID No', amount: 'Net' } } }));
  const ho = watch(await ctx.newPage(), 'hospital'); await ho.goto('http://117.211.8.251/x/report');
  const hk = 'h:' + REJ.tid.slice(0, 4) + '-' + REJ.tid.slice(4, 6), hq = 'h:' + Q[0].tid.slice(0, 4) + '-' + Q[0].tid.slice(4, 6);
  const hs = await until(async () => { const x = await get([hk, hq]); const a = Object.assign({}, x[hk], x[hq]); return Object.keys(a).length >= 4 ? a : null; });
  ok('O2 bills are read from a report with other column names', hs && hs[Q[0].tid].total === 500 && hs[Q[2].tid].total === 402, JSON.stringify(hs));
  await ho.close();

  // 3) query panel: one click reads everything, all statuses, all pages
  const qp = watch(await ctx.newPage(), 'query'); await qp.goto(P + 'hosQueryPanel');
  await panel(qp, '[data-a=read]').click();
  await until(async () => /query mili/.test(await panel(qp, '.s').innerText({ timeout: 1000 }).catch(() => '')), 60000);
  let q = (await get('queries')).queries || {};
  ok('O3 all 12 queries read (2 pages, 3 statuses, 2 departments)', Object.keys(q).length === 12, Object.keys(q).length + ' ' + await panel(qp, '.s').innerText());
  ok('O3 the text of each query is read', Object.values(q).every((x) => x.texts.length === 1), JSON.stringify(Object.values(q).filter((x) => !x.texts.length).map((x) => x.tid)));
  ok('O3 IPD and CU queries keep department and status', q[Q[10].tid].dept === 'IPD' && /CU/.test(q[Q[11].tid].status), JSON.stringify([q[Q[10].tid], q[Q[11].tid]]));
  ok('O3 reading pressed no Submit', (await qp.evaluate(() => window.__submits.length)) === 0);
  if (SHOTS) await qp.screenshot({ path: path.join(OUT, 'o3-query-panel.png') });

  // 4) One: open the case, add documents, the PDF makes itself
  const one = watch(await ctx.newPage(), 'one'); await one.goto(`chrome-extension://${id}/one.html#case/query:${Q[0].tid}`);
  await one.waitForSelector('#text');
  ok('O4 without documents the reply is not ready', /Abhi taiyar nahi/.test(await one.locator('.foot').innerText()) && /attach karein/.test(await one.locator('#text').inputValue()), await one.locator('.foot').innerText());
  await one.locator('#fDoc').setInputFiles([bill, report]);
  await one.waitForFunction(() => /PDF ban gayi/.test(document.querySelector('.foot').textContent), null, { timeout: 15000 });
  const txt = await one.locator('#text').inputValue();
  ok('O4 with the documents the reply writes itself', /^Reply to query dated/.test(txt) && /itemized bill of Rs\. 500/.test(txt) && /Investigation report is attached/.test(txt) && !/\[/.test(txt), txt);
  ok('O4 one PDF of 3 pages', /3 page/.test(await one.locator('.foot').innerText()), await one.locator('.foot').innerText());
  if (SHOTS) await one.screenshot({ path: path.join(OUT, 'o4-one-query.png') });
  const [dl] = await Promise.all([one.waitForEvent('download'), one.locator('[data-a=pdf]').click()]); const fp = path.join(OUT, 'q.pdf'); await dl.saveAs(fp);
  ok('O4 the saved PDF opens and has 3 pages', (await PDFDocument.load(fs.readFileSync(fp))).getPageCount() === 3);

  // 5) from One to the portal: the form is filled, Submit is left for the person
  await one.locator('.foot [data-a=portal]').click();
  await until(async () => /Form bhar gaya/.test(await panel(qp, '.s').innerText({ timeout: 1000 }).catch(() => '')), 15000);
  const f = await qp.evaluate(() => ({ t: document.querySelector('#rep').value, n: document.querySelector('#f').files[0] && document.querySelector('#f').files[0].name, s: window.__submits.length, id: $('#m').data('tid') }));
  ok('O5 reply text and PDF are in the form of the right TID', f.id === Q[0].tid && /itemized bill of Rs\. 500/.test(f.t) && f.n === Q[0].tid + '_reply.pdf', JSON.stringify(f) + await panel(qp, '.s').innerText());
  ok('O5 the text has no character that the portal refuses', !/[,/()&]/.test(f.t), f.t);
  ok('O5 the tool did not press Submit', f.s === 0);
  if (SHOTS) { await qp.bringToFront(); await qp.screenshot({ path: path.join(OUT, 'o5-filled.png') }); }
  await qp.locator('#sub').click();
  const sent = await until(async () => (await get('cases')).cases['query:' + Q[0].tid].state === 'sent');
  ok('O5 after the person presses Submit the case is marked as sent', sent && (await qp.evaluate(() => window.__submits.length)) === 1);
  await panel(qp, '[data-a=undo]').click();
  ok('O5 "Wapas lein" puts it back', await until(async () => (await get('cases')).cases['query:' + Q[0].tid].state === 'todo'));
  await panel(qp, `[data-a=sel][data-id="query:${Q[2].tid}"]`).click();
  ok('O6 a bill that does not match the claim cannot be sent', await panel(qp, `[data-a=fill][data-id="query:${Q[2].tid}"]`).isDisabled());

  // 7) reject appeal: letter first page + documents
  await one.bringToFront(); await one.evaluate(() => chrome.storage.local.set({ profile: { name: 'Test Hospital', sign: 'Claim Incharge', id: 'H1' } })); await one.reload();
  await one.goto(`chrome-extension://${id}/one.html#case/rejected:${REJ.tid}`); await one.reload(); await one.waitForSelector('#letter', { state: 'attached' });
  await one.locator('#fDoc').setInputFiles([bill]);
  await one.waitForFunction(() => /PDF ban gayi/.test(document.querySelector('.foot').textContent), null, { timeout: 15000 }).catch(async (e) => { console.log(await one.locator('.foot').innerText(), '|', await one.locator('#toast').innerText(), '|', await one.locator('[data-live=blank]').innerText(), '|', await one.locator('#letter').inputValue(), errs); throw e; });
  const L = await one.locator('#letter').inputValue();
  ok('O7 the appeal letter has TID, remark, hospital and no blank', L.includes(REJ.tid) && /Documents not attached/.test(L) && /Test Hospital/.test(L) && !/\[/.test(L), L);
  ok('O7 letter + 2 pages = 3 pages', /3 page/.test(await one.locator('.foot').innerText()), await one.locator('.foot').innerText());
  if (SHOTS) await one.screenshot({ path: path.join(OUT, 'o7-one-appeal.png') });
  const [ap] = await Promise.all([ctx.waitForEvent('page'), one.locator('.foot [data-a=portal]').click()]); watch(ap, 'appeal');
  await until(async () => /Form bhar gaya/.test(await panel(ap, '.s').innerText({ timeout: 1000 }).catch(() => '')), 40000);
  const g = await ap.evaluate(() => ({ t: document.querySelector('#rk') && document.querySelector('#rk').value, n: document.querySelector('[name=doc1]') && document.querySelector('[name=doc1]').files.length, v: document.querySelector('#transactionId').value, s: window.__submits.length }));
  ok('O7 appeal form filled for the right TID, Submit not pressed', g.v === REJ.tid && /Appeal/.test(g.t || '') && g.n === 1 && g.s === 0, JSON.stringify(g));
  ok('O7 it warns that the page has two file boxes', /2 file box/.test(await panel(ap, '.s').innerText()), await panel(ap, '.s').innerText());
  if (SHOTS) await ap.screenshot({ path: path.join(OUT, 'o7-appeal-filled.png') });
  await panel(ap, '[data-a=sent]').click();
  ok('O7 "Submit ho gaya" marks the appeal as sent', await until(async () => (await get('cases')).cases['rejected:' + REJ.tid].state === 'sent'));

  // 8) the same claim is rejected again -> round 2 draft by itself
  rejStatus = 'Claim under process with TPA'; await tr.reload(); await until(async () => (await get('cases')).cases['rejected:' + REJ.tid].state === 'review');
  rejStatus = 'Claim rejected by TPA'; await tr.reload();
  const k2 = await until(async () => { const k = (await get('cases')).cases['rejected:' + REJ.tid]; return k.state === 'todo' && k.round === 2 ? k : null; });
  ok('O8 rejected again: round 2 opens by itself', !!k2, JSON.stringify((await get('cases')).cases['rejected:' + REJ.tid]));
  await one.goto(`chrome-extension://${id}/one.html#case/rejected:${REJ.tid}`); await one.reload(); await one.waitForSelector('#letter', { state: 'attached' });
  ok('O8 the round 2 letter names the earlier appeal', /second request\. Earlier appeal filed on/.test(await one.locator('#letter').inputValue()), (await one.locator('#letter').inputValue()).slice(0, 400));

  // 9) less paid page, notifications, badge, permission
  await ap.goto(P + 'tmsShortPayment'); await until(async () => (await panel(ap, '.k').count()) > 0);
  await ap.fill('#transactionId', LESS.tid); await ap.click('#go');
  ok('O9 the remark shown on the appeal page goes into the case', await until(async () => (await get('cases')).cases['less:' + LESS.tid].remark === 'Implant cost restricted'), JSON.stringify((await get('cases')).cases['less:' + LESS.tid]));
  const inbox = (await get('inbox')).inbox || [];
  ok('O9 notifications: query, reject, less paid and round 2 are in the inbox', ['query', 'rejected', 'less', 'again'].every((t) => inbox.some((n) => n.type === t)), JSON.stringify(inbox.map((n) => n.type)));
  ok('O9 the toolbar badge shows the open work', Number(await sw.evaluate(() => chrome.action.getBadgeText({}))) > 0, await sw.evaluate(() => chrome.action.getBadgeText({})));
  const no = await one.evaluate(() => new Promise((r) => chrome.runtime.sendMessage({ type: 'hospital:connect', url: 'https://hospital.example/' }, r)));
  ok('O9 a new hospital address is refused until Chrome has the permission', no && no.ok === false && /Permission/.test(no.error), JSON.stringify(no));

  // payment report -> the appeal case in One
  await one.goto(`chrome-extension://${id}/app/payments.html`); await one.waitForSelector('#tabs button');
  for (const b of await one.locator('#tabs button').all()) { await b.click(); if (await one.locator('[data-open=appeal]').count()) break; }
  await one.locator('[data-open=appeal]').first().click(); await one.waitForSelector('#letter', { state: 'attached' });
  ok('O9 "Appeal" in the payment report opens the case in One', one.url().endsWith('#case/less:' + LESS.tid), one.url());

  // 10) backup file -> phone (web page, no extension)
  await one.goto(`chrome-extension://${id}/one.html#settings`); await one.waitForSelector('[data-a=backup]');
  const [bk] = await Promise.all([one.waitForEvent('download'), one.locator('[data-a=backup]').click()]); const bf = path.join(OUT, 'backup.json'); await bk.saveAs(bf);
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
  const srv = http.createServer((a, r) => { const x = path.join(ROOT, decodeURIComponent(a.url.split('?')[0])); if (!x.startsWith(ROOT) || !fs.existsSync(x) || fs.statSync(x).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(x)] || 'application/octet-stream' }); fs.createReadStream(x).pipe(r); }).listen(0);
  const br = await chromium.launch(), m = await br.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true }), ph = watch(await m.newPage(), 'phone');
  await ph.goto('http://127.0.0.1:' + srv.address().port + '/one.html'); await ph.waitForSelector('.steps');
  ok('O10 phone: first page tells how to start', /Backup file kholein/.test(await ph.locator('main').innerText()));
  await ph.locator('#fBak').setInputFiles(bf); await ph.waitForSelector('.row');
  ok('O10 phone: the backup shows the same work', (await ph.locator('.row').count()) >= 13, await ph.locator('.row').count());
  const over = []; for (const h of ['kaam', 'query', 'appeal', 'paise', 'suchna', 'guide', 'settings', 'aur', 'new', 'tid/' + REJ.tid, 'case/rejected:' + REJ.tid]) { await ph.evaluate((x) => { location.hash = x; }, h); await ph.waitForTimeout(250); const w = await ph.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 0) over.push(h + ':' + w); }
  ok('O10 phone 360px: no page is wider than the screen', !over.length, over.join());
  await ph.evaluate(() => { location.hash = 'new'; }); await ph.waitForSelector('#nf'); await ph.fill('[name=tid]', '2026120110104444'); await ph.fill('[name=amount]', '900'); await ph.fill('#nf [name=text]', 'Attach discharge summary'); await ph.locator('#nf .btn').click(); await ph.waitForSelector('#text');
  ok('O10 phone: a case typed by hand gets its own reply draft', /Discharge summary attach karein/.test(await ph.locator('#text').inputValue()), await ph.locator('#text').inputValue());
  await br.close(); srv.close();

  ok('O11 no page or console errors', !errs.length, errs.join(' | '));
  console.log(`\n${res.filter(Boolean).length}/${res.length} passed`);
  await ctx.close(); sv1.close(); sv2.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
