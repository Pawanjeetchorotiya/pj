// Runs PJ OS in a real browser with a fresh profile. Use: node pj-os/tests/apps.js   (OUT=folder keeps screenshots)
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const PAGE = require('url').pathToFileURL(path.join(__dirname, '../index.html')).href;
module.exports = async (name, { before, args = [], ...opts }, run) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pjos-')), log = []; let bad = 0;
  const ctx = await chromium.launchPersistentContext(dir, { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...args], ...opts });
  if (before) await before(ctx);
  const p = ctx.pages()[0] || await ctx.newPage(); p.on('console', m => { if (m.type() === 'error') log.push(m.text().slice(0, 300)); }); p.on('pageerror', e => log.push('PAGEERROR ' + e.stack.slice(0, 500)));
  const ok = (what, v) => { if (!v) bad++; console.log((v ? 'ok    ' : 'FAIL  ') + name + ': ' + what); }, start = async () => { await p.goto(PAGE); await p.waitForFunction(() => document.documentElement.classList.contains('booting') || document.querySelector('#dock button')); await p.waitForTimeout(500); if (await p.evaluate(() => document.documentElement.classList.contains('booting'))) await p.keyboard.press('Escape'); await p.waitForTimeout(900); };
  try { await start(); await run({ p, ctx, ok, start, wait: t => p.waitForTimeout(t), shot: async n => process.env.OUT && p.screenshot({ path: process.env.OUT + '/' + n + '.png' }) }); } catch (e) { bad++; console.log('FAIL  ' + name + ' stopped: ' + e.message.slice(0, 500)); }
  ok('no script errors' + (log.length ? '\n' + log.join('\n') : ''), !log.length); await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exitCode = bad ? 1 : 0;
};
