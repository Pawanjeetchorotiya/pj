// A browser without WebGL and without a battery, and the weather with made-up answers from open-meteo.com
require('./lib')('fallback', { viewport: { width: 1280, height: 800 }, before: async ctx => {
  await ctx.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t === 'webgl2' ? null : get.call(this, t, ...a); }; delete Navigator.prototype.getBattery; });
  await ctx.route(/open-meteo\.com/, r => { const u = r.request().url(), body = u.includes('geocoding') ? (u.includes('Jaipur') ? { results: [{ name: 'Jaipur', latitude: 26.9, longitude: 75.8 }] } : {}) : { current: { temperature_2m: 23.6, weather_code: 2 }, daily: { temperature_2m_max: [27.2], temperature_2m_min: [11.8] } }; r.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } }); });
} }, async ({ p, ok, wait, shot }) => {
  ok('falls back to simple glass', await p.evaluate(() => document.documentElement.classList.contains('nogl') && !!document.querySelector('#paper'))); ok('menu bar has no stray words', !/false|null|undefined/.test(await p.textContent('#bar')));
  await p.evaluate(() => Cfg.set('pjos.city', 'Jaipur')); await wait(900); ok('weather widget shows the city', /Jaipur24°.*Partly cloudy.*H:27° L:12°/.test(await p.textContent('#widgets')));
  await p.click('#ncb'); await wait(900); ok('the clock can be read without WebGL', await p.evaluate(() => getComputedStyle(document.querySelector('#nc .time')).color !== 'rgba(0, 0, 0, 0)')); await p.keyboard.press('Escape'); await wait(700); await p.click('[data-app=files]'); await wait(700); await shot('x-fallback');
  await p.evaluate(() => Cfg.set('pjos.city', 'Xyzabc')); await wait(700); ok('unknown city is explained', (await p.textContent('#widgets')).includes('No city called'));
});
