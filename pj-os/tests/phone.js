require('./lib')('phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async ({ p, ok, wait, shot }) => {
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth); await shot('s-phone'); ok('fits the width', await wide()); const d = await p.locator('#dock').boundingBox(); ok('dock fits', d.x >= 0 && d.x + d.width <= 390);
  await p.tap('[data-app=settings]'); await wait(1000); await shot('t-phone-settings'); ok('settings fit', await wide()); await p.tap('.lights button[aria-label=Close]'); await wait(500); await p.tap('[data-app=calc]'); await wait(900); await shot('u-phone-calc'); await p.tap('.lights button[aria-label=Close]'); await wait(400);
  await p.tap('#ccb'); await wait(900); await shot('v-phone-cc'); await p.tap('#ncb'); await wait(1300); await shot('w-phone-nc'); ok('notification center fits', await wide());
});
