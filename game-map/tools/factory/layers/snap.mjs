// Pictures of the 3D map at a running address (a vite dev server over a tile set, see serve_set.sh).
//   node snap.mjs <base address> <out folder> '<name>=<query>' ...
//   e.g. node snap.mjs http://127.0.0.1:5791 /tmp/out 'jongno=city=seoul&view=3d&region=jongno&light=day'
// Waits for the places to show, then for the tiles around the camera to be drawn, and writes <out>/<name>.png (1262x752). No frame timing is taken.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { takeSlot } from '../../capture-slot.mjs';

const [base, out, ...views] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
await takeSlot();
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const quit = (code, error) => { if (error) console.error(error); browser.close().catch(() => {}).finally(() => process.exit(code)); };
process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143));
try {
  for (const view of views) {
    const [name, ...rest] = view.split('='), query = rest.join('=');
    const [q, drag = '0,0', zoom = '0', wait = '9000'] = query.split('|');
    const page = await browser.newPage({ viewport: { width: 1262, height: 752 } });
    page.on('pageerror', error => console.log('ERR', name, error.message));
    page.on('console', message => { if (message.type() === 'error') console.log('console.error', name, message.text().slice(0, 200)); });
    await page.goto(`${base}/index.html?${q}`);
    await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 120000 });
    const box = await page.locator('#scene canvas, .stage canvas').first().boundingBox();
    const [dx, dy] = drag.split(',').map(Number);
    if (dx || dy) { const x = box.x + box.width / 2, y = box.y + box.height * .6; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 12 }); await page.mouse.up(); }
    for (let i = 0; i < Math.abs(Number(zoom)); i++) await page.locator(Number(zoom) > 0 ? '#zoom-in' : '#zoom-out').click();
    await page.waitForTimeout(Number(wait));
    await page.screenshot({ path: join(out, `${name}.png`), clip: box });
    await page.close();
    console.log(name, 'ok');
  }
} catch (error) { quit(1, error); }
await browser.close();
