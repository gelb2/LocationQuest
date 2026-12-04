import { chromium } from 'playwright-core';
import sharp from 'sharp';
const [out, list] = process.argv.slice(2), shots = [];
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
for (const [spot, drag = [0, 0], zoom = 0] of JSON.parse(list)) {
  const p = await b.newPage({ viewport: { width: 1262, height: 752 } });
  p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log('CON', m.text().slice(0, 300)));
  await p.goto('http://127.0.0.1:' + process.env.LQ_MAP_PORT + '/game-map/index.html?measure=1&view=3d' + (spot ? '&name=view&spot=' + spot : ''));
  await p.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
  const box = await p.locator('#scene canvas').first().boundingBox(), x = box.x + box.width / 2, y = box.y + box.height * .6;
  if (drag[0] || drag[1]) { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + drag[0], y + drag[1], { steps: 12 }); await p.mouse.up(); }
  for (let i = 0; i < Math.abs(zoom); i++) await p.locator(zoom > 0 ? '#zoom-in' : '#zoom-out').click();
  await p.waitForTimeout(5500);
  console.log(spot || '전체', await p.locator('.render-measure').innerText().catch(() => ''));
  shots.push(await sharp(await p.screenshot({ clip: box })).resize(900, 700, { fit: 'cover' }).toBuffer()); await p.close();
}
await b.close();
await sharp({ create: { width: 1800, height: 700 * Math.ceil(shots.length / 2), channels: 3, background: '#000' } }).composite(shots.map((input, i) => ({ input, left: i % 2 * 900, top: (i >> 1) * 700 }))).jpeg({ quality: 88 }).toFile(out);
