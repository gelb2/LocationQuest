import { chromium } from 'playwright-core';
import sharp from 'sharp';
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal'] });
// Close Chrome on a failure, Ctrl-C or SIGTERM too: a killed Chrome leaves its code-sign clone folder behind.
const quit = (code, error) => { if (error) console.error(error); b.close().catch(() => {}).finally(() => process.exit(code)); };
process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143)); process.once('uncaughtException', error => quit(1, error));
const shots = [];
for (const [q, zoom] of [['region=gyeongan', 0], ['spot=37.4105,127.2572&name=.', 2], ['region=taejeon', 1], ['region=namhansanseong', 1]]) {
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } }); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('http://127.0.0.1:' + process.env.LQ_MAP_PORT + '/game-map/index.html?view=2d&' + q); await p.locator('#scene canvas').first().waitFor({ timeout: 30000 }); await p.waitForTimeout(3500);
  for (let i = 0; i < zoom; i++) await p.locator('#zoom-in').click().catch(() => {}); await p.waitForTimeout(1800);
  shots.push(await p.screenshot({ clip: { x: 0, y: 50, width: 950, height: 700 } })); await p.close();
}
await b.close();
await sharp({ create: { width: 1900, height: 1400, channels: 3, background: '#000' } }).composite(shots.map((input, i) => ({ input, left: i % 2 * 950, top: (i >> 1) * 700 }))).jpeg({ quality: 88 }).toFile(process.argv[2]);
