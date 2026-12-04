import { chromium } from 'playwright-core';
import sharp from 'sharp';
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const shots = [], size = { width: 1280, height: 720 };
{ const p = await b.newPage({ viewport: size }); await p.goto('https://open-crab-canyon.vercel.app/', { waitUntil: 'load', timeout: 60000 }).catch(e => console.log(e.message.slice(0, 80)));
  await p.waitForTimeout(12000); shots.push(await p.screenshot()); console.log((await p.locator('body').innerText()).slice(0, 200).replace(/\n/g, ' / '));
  await p.mouse.click(640, 400).catch(() => {}); await p.waitForTimeout(1000); await p.keyboard.press('Enter').catch(() => {}); await p.waitForTimeout(5000); shots.push(await p.screenshot());
  await p.keyboard.down('w'); await p.waitForTimeout(3500); await p.keyboard.up('w'); await p.waitForTimeout(800); shots.push(await p.screenshot()); await p.close(); }
for (const [q, zoom, drag] of [['spot=37.4092,127.2605&name=.', 1, [0, 0]], ['spot=37.4790,127.1835&name=.', 2, [60, 0]], ['spot=37.3920,127.2330&name=.', 3, [150, 0]]]) {
  const p = await b.newPage({ viewport: size }); await p.goto('http://127.0.0.1:' + process.env.LQ_MAP_PORT + '/game-map/index.html?view=3d&' + q); await p.locator('#scene canvas').first().waitFor(); await p.waitForTimeout(5000);
  const x = 450, y = 430; if (drag[0]) { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + drag[0], y, { steps: 10 }); await p.mouse.up(); }
  for (let i = 0; i < zoom; i++) await p.locator('#zoom-in').click(); await p.waitForTimeout(5000); shots.push(await p.screenshot({ clip: { x: 0, y: 50, width: 950, height: 535 } })); await p.close(); }
await b.close();
const t = await Promise.all(shots.map(s => sharp(s).resize(900, 506, { fit: 'cover' }).toBuffer()));
await sharp({ create: { width: 1810, height: 512 * 3, channels: 3, background: '#fff' } }).composite(t.map((input, i) => ({ input, left: i < 3 ? 0 : 910, top: i % 3 * 512 }))).jpeg({ quality: 84 }).toFile(process.argv[2]);
