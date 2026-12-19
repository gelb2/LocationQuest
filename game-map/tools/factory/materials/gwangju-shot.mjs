// 광주 건물의 근접 화면을 찍는다(비교용). 빌드된 public 폴더를 읽기만 한다.
//   node game-map/tools/factory/materials/gwangju-shot.mjs <출력 폴더> <public 폴더> '<이름>=<위도>,<경도>[@서울이면 seoul]' ... [--time=day|dusk|night]
import { createReadStream, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';
import { takeSlot } from '../../capture-slot.mjs';

const [out, served, ...rest] = process.argv.slice(2), light = rest.find(a => a.startsWith('--time='))?.slice(7) ?? 'day', targets = rest.filter(a => !a.startsWith('--'));
mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  if (req.url.startsWith('/api/me/')) return res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const file = join(served, normalize(decodeURIComponent(req.url.split('?')[0])));
  try { const { size } = statSync(file); res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size }); createReadStream(file).pipe(res); } catch { res.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
await takeSlot();
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  for (const target of targets) {
    const [name, spot] = target.split('='), [at, city] = spot.split('@'), page = await browser.newPage({ viewport: { width: 960, height: 600 } });
    page.on('pageerror', error => console.log('ERR', name, error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/game-map/index.html?` + new URLSearchParams({ view: '3d', ...city && { city }, spot: at, name, kind: 'building', still: 1, light }));
    await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 120000 });
    await page.addStyleTag({ content: '.bar,.trail-panel,.tools,.modes,.stage-title,.stage-note,.real-marker,.render-measure,.overlay{display:none!important} main{display:block!important} .stage{position:fixed!important;inset:0!important;height:auto!important;width:auto!important}' });
    await page.waitForTimeout(4500);
    await page.screenshot({ path: join(out, name + (light === 'day' ? '' : '-' + light) + '.png') });
    console.log(name, at, '찍음');
    await page.close();
  }
} finally { await browser.close(); server.close(); }
