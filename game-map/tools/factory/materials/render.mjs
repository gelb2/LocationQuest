// 다섯 건물을 근접·거리·모서리 구도로 찍는다.
//   node game-map/tools/factory/materials/render.mjs <출력 폴더> [A,B,C,D,E] [close,far,corner,high] [day|dusk]
// 로컬 서버가 저장소 루트를 열고, 헤드리스 Chrome이 demo.html을 연다. 프레임은 재지 않는다.
import { createReadStream, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { takeSlot } from '../../capture-slot.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '../../../..');
const [out, keys = 'A,B,C,D,E', views = 'close,far', light = 'day'] = process.argv.slice(2);
if (!out) throw new Error('출력 폴더를 주세요.');
mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  const file = path === '/demo.html' || path === '/demo.js' || path === '/five.json' ? join(here, path) : join(root, normalize(path));
  try { statSync(file); res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }); createReadStream(file).pipe(res); } catch { res.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
await takeSlot();
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const quit = (code, error) => { if (error) console.error(error); browser.close().catch(() => {}).finally(() => { server.close(); process.exit(code); }); };
process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143)); process.once('uncaughtException', error => quit(1, error));
const results = [];
const t6 = async () => {
  // T6: 빛을 좌우로 바꾼 두 캡처에서 줄눈의 어두운 쪽이 바뀐다. 가로 밝기 미분의 상관이 음수면 통과한다.
  const sharp = (await import('sharp')).default, shots = {};
  for (const side of ['left', 'right']) {
    const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
    await page.goto(`http://127.0.0.1:${server.address().port}/demo.html?b=A&view=t6&side=${side}&preset=${process.env.T6_PRESET ?? 'brick-red'}`);
    await page.waitForFunction(() => window.__ready, null, { timeout: 90000 });
    await page.waitForTimeout(300);
    const png = await page.screenshot({ path: join(out, `t6-${side}.png`) });
    shots[side] = await sharp(png).extract({ left: 280, top: 150, width: 400, height: 300 }).greyscale().raw().toBuffer();
    await page.close();
  }
  // 줄눈(밝은 회반죽이 파인 홈)의 자리를 두 캡처의 평균 열 밝기에서 봉우리로 찾고, 봉우리 양옆(+-3화소)의 밝기 차를 빛 방향마다 평균한다.
  // 왼쪽 빛과 오른쪽 빛에서 그 차의 부호가 반대면 줄눈의 어두운 쪽이 바뀐 것이다.
  const w = 400, h = 300, column = buf => { const c = new Float32Array(w); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c[x] += buf[y * w + x] / h; return c; };
  const L = column(shots.left), R = column(shots.right), avg = L.map((v, i) => (v + R[i]) / 2);
  const mean = avg.reduce((s, v) => s + v, 0) / w; let aL = 0, aR = 0, n = 0;
  // 줄눈은 재료에 따라 낱장보다 밝거나 어둡다. 둘레 평균(+-8화소)에서 가장 크게 벗어난 점을 줄눈으로 본다.
  const local = x => { let s = 0; for (let k = -8; k <= 8; k++) s += avg[x + k] / 17; return s; };
  for (let x = 10; x < w - 10; x++) {
    const dev = Math.abs(avg[x] - local(x));
    if (dev > 2.5 && [-4, -3, -2, -1, 1, 2, 3, 4].every(k => Math.abs(avg[x + k] - local(x + k)) <= dev)) { aL += L[x - 3] - L[x + 3]; aR += R[x - 3] - R[x + 3]; n++; }
  }
  aL /= n || 1; aR /= n || 1;
  const ok = n >= 5 && aL * aR < 0 && Math.abs(aL - aR) > 3;
  console.log('T6', process.env.T6_PRESET ?? 'brick-red', '줄눈', n, '개, 왼쪽 빛 좌우 밝기차', aL.toFixed(1), ', 오른쪽 빛', aR.toFixed(1), ok ? '통과' : '실패');
  return ok;
};
if (keys === 'T6') { const ok = await t6(); await browser.close(); server.close(); process.exit(ok ? 0 : 1); }
try {
  for (const key of keys.split(',')) for (const view of views.split(',')) {
    const page = await browser.newPage({ viewport: { width: 960, height: 600 } }), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (['error', 'warning'].includes(message.type()) && !/GPU stall|ReadPixels|favicon|Failed to load resource/.test(message.text())) errors.push(message.text().slice(0, 300)); });
    await page.goto(`http://127.0.0.1:${server.address().port}/demo.html?b=${key}&view=${view}&light=${light}`);
    await page.waitForFunction(() => window.__ready, null, { timeout: 90000 }).catch(() => {});
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => window.__ready);
    await page.screenshot({ path: join(out, `${key}-${view}-${light}.png`) });
    results.push({ key, view, info, errors });
    console.log(key, view, JSON.stringify(info), errors.length ? 'ERRORS ' + errors.join(' | ') : '');
    await page.close();
  }
} finally { await browser.close(); server.close(); }
process.exit(results.some(r => r.errors.length || !r.info) ? 1 : 0);
