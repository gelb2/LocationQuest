import { chromium } from 'playwright-core';
import sharp from 'sharp';
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] }), shots = [];
for (const [view, zoom] of [['3d', 0], ['3d', 'near'], ['3d', 'far'], ['2d', 0]]) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, geolocation: { latitude: 37.408807, longitude: 127.261098, accuracy: 6 }, permissions: ['geolocation'] }), p = await c.newPage();
  p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log('CON', m.text().slice(0, 250)));
  await p.goto('http://127.0.0.1:' + process.env.LQ_MAP_PORT + '/game-map/index.html?' + new URLSearchParams({ view, name: '경안동우체국', spot: '37.41069,127.257815' }));
  await p.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2000); await p.locator('#locate').click(); await p.waitForTimeout(2000);
  if (zoom === 'near') await p.locator('#close-view').click(); if (zoom === 'far') await p.locator('#reset').click(); if (zoom === 'far') for (let i = 0; i < 4; i++) await p.locator('#zoom-in').click();
  await p.waitForTimeout(2500); console.log(view, zoom, await p.locator('#walk-status').innerText(), '|', await p.locator('.stage-note').innerText());
  shots.push(await sharp(await p.screenshot()).resize({ height: 1000 }).toBuffer()); await c.close();
}
await b.close(); const w = (await sharp(shots[0]).metadata()).width;
await sharp({ create: { width: (w + 10) * 4, height: 1000, channels: 3, background: '#888' } }).composite(shots.map((input, i) => ({ input, left: i * (w + 10), top: 0 }))).jpeg({ quality: 86 }).toFile(process.argv[2]);
