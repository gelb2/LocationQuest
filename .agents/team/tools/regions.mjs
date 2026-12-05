import { chromium } from 'playwright-core';
import sharp from 'sharp';
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
// Close Chrome on a failure, Ctrl-C or SIGTERM too: a killed Chrome leaves its code-sign clone folder behind.
const quit = (code, error) => { if (error) console.error(error); b.close().catch(() => {}).finally(() => process.exit(code)); };
process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143)); process.once('uncaughtException', error => quit(1, error));
const shots = [];
for (const q of process.argv.slice(3)) {
  const p = await b.newPage({ viewport: { width: 1262, height: 752 } }); let kb = 0;
  p.on('response', async r => { kb += Number((await r.allHeaders().catch(() => ({})))['content-length'] || 0) / 1024; }); p.on('pageerror', e => console.log('ERR', e.message));
  const t = Date.now(); await p.goto('http://127.0.0.1:' + process.env.LQ_MAP_PORT + '/game-map/index.html?view=3d&' + q);
  await p.locator('#scene canvas').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(7000);
  console.log(q, Math.round(kb) + 'KB'); shots.push(await sharp(await p.screenshot()).resize(900, 536).toBuffer()); await p.close();
}
await b.close();
await sharp({ create: { width: 1800, height: 536 * Math.ceil(shots.length / 2), channels: 3, background: '#000' } }).composite(shots.map((input, i) => ({ input, left: i % 2 * 900, top: (i >> 1) * 536 }))).jpeg({ quality: 82 }).toFile(process.argv[2]);
