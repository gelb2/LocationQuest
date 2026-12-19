// 명소 전용 모형을 독립 장면에서 구도 목록대로 찍는다. 프레임은 재지 않는다.
//   node game-map/tools/factory/models/shoot.mjs <모형 이름 또는 부품 모형.json> <구도.json> <출력 폴더> [far]
// 부품 모형.json은 { "model": 설계 1.7의 JSON, "outlines": [[[x, z], ...]], "year", "use" }다. 구도의 좌표는 이때 윤곽과 같은 좌표다.
// 구도.json은 [{ "name", "eye", "look", "fov", "w", "h", "sun" }]이고 좌표는 모형 자기 좌표(x 정면을 보고 오른쪽, y 위, z 정면 바깥쪽)다.
import { createReadStream, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '../../../..');
const [model, shots, out, far] = process.argv.slice(2);
if (!out) throw new Error('모형 이름, 구도 파일, 출력 폴더를 주세요.');
mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const json = model.endsWith('.json');
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]), file = path === '/given.json' && json ? model : /^\/view\.(html|js)$/.test(path) ? join(here, path) : join(root, normalize(path));
  try { statSync(file); res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }); createReadStream(file).pipe(res); } catch { res.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['error', 'warning'].includes(message.type()) && !/GPU stall|ReadPixels|favicon|Failed to load resource/.test(message.text())) errors.push(message.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/view.html?${json ? 'json=1' : 'model=' + model}${far ? '&far=1' : ''}`);
  await page.waitForFunction(() => window.__ready, null, { timeout: 90000 }).catch(() => {});
  console.log(JSON.stringify(await page.evaluate(() => window.__ready)));
  for (const shot of JSON.parse(readFileSync(shots, 'utf8'))) {
    await page.setViewportSize({ width: shot.w, height: shot.h });
    const info = await page.evaluate(s => window.shoot(s), shot);
    await page.locator('canvas').screenshot({ path: join(out, `${shot.name}${far ? '-far' : ''}.png`) });
    console.log(shot.name, JSON.stringify(info));
  }
} finally { await Promise.race([browser.close(), new Promise(done => setTimeout(done, 5000))]); server.close(); server.closeAllConnections(); }
if (errors.length) { console.error('오류', [...new Set(errors)].join('\n')); process.exit(1); }
process.exit(0);
