// Puts everything together and starts the desktop.
'use strict';
{
  Cfg.watch(path => {
    if (path === 'pjos.volume') return Player.volume();
    if (path === 'pjos.brightness' || path === 'pjos.focus') return;
    if (path === 'pjos.city' || path === 'widgets.weather' || path === 'all') Weather.load(true);
    if (path.startsWith('clock.font')) Glass.forget();
    apply(path);
  });
  const photo = async () => { if (C.pjos.wallpaper !== 'photo') return; const f = Files.byId(Disk.get('paper', '')); try { if (!f) throw 0; Wallpaper.setPhoto(await createImageBitmap(f.blob)); } catch { C.pjos.wallpaper = 'thar'; } };
  const fonts = Promise.race([document.fonts ? Promise.all([document.fonts.load('800 100px "PJ Rounded"', 'PJ 0123456789:'), document.fonts.load('600 15px Figtree')]) : 0, new Promise(ok => setTimeout(ok, 1500))]).catch(() => 0);
  Promise.all([Promise.race([Files.ready, new Promise(ok => setTimeout(ok, 1500))]).then(photo), fonts]).then(() => {
    Battery.start(); apply('all'); Weather.load(); Boot.done = () => { Boot.done = null; if (!Disk.get('met', false)) { Disk.set('met', true); Toast.show('Welcome to ' + C.pjos.name, 'Name, logo, wallpaper and glass can be changed in Settings.', () => openApp('settings')); } }; Boot.run();
  });
}
