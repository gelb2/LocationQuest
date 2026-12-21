// 모형을 사진과 비슷한 방향에서 찍는다(landmarks/shoot-all.mjs와 같은 장면 view.html). 프레임은 재지 않는다.
//   jobs: [{ id, model(부품 모형 JSON), building(조각의 structures 건물), angleDeg(정면 앞 0, 정면을 볼 때 오른쪽 +), far(true면 멀리) }]
import { createReadStream, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';
import { faces, frontOf, middle } from '../../../src/world-real/jongno/facade-kit.js';
import { REPO, safe } from './lib.mjs';

const here = new URL('.', import.meta.url).pathname, types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const first = { v: 1, ops: [{ op: 'module', id: 'landmark', at: [0, 0, 0], args: { type: 'house', name: '' } }] };

/** 카메라: 정면 바깥 방향을 angleDeg만큼 돌린 쪽에서 건물 가운데를 본다. */
export function camera(job) {
  const { model, building: b, angleDeg = 0, far } = job, raw = faces(b.ring), facing = model.ops[0]?.args?.facing, f = facing === undefined ? raw.reduce((p, e) => e.length > p.length ? e : p) : frontOf(raw, facing), [x, z] = middle(b.ring), H = b.heightM ?? 10, R = Math.max(...b.ring.map(([p, q]) => Math.hypot(p - x, q - z)));
  const a = angleDeg * Math.PI / 180, dx = f.nx * Math.cos(a) + f.tx * Math.sin(a), dz = f.nz * Math.cos(a) + f.tz * Math.sin(a), reach = (Math.max(R * 1.75, H * 1.75) + 7) * (far ? 1.6 : 1);
  if (job.top) { const half = R + 10, up = H + half / Math.tan(2 * Math.PI / 180); return { eye: [x, up, z + up * 1e-4], look: [x, 0, z], fov: 4, w: 360, h: 360, sun: [.35, .9, .5] }; }
  return { eye: [x + dx * reach, H * .55 + reach * .28 + 1, z + dz * reach], look: [x, H * .46, z], fov: 44, w: 640, h: 480, sun: [dx * .7 + f.tx * .5, .9, dz * .7 + f.tz * .5] };
}

export async function shootModels(jobs, outDir) {
  mkdirSync(outDir, { recursive: true });
  const server = createServer((req, res) => { const path = decodeURIComponent(req.url.split('?')[0]); if (path === '/given.json') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ model: first, outlines: [[[0, 0], [9, 0], [9, 9], [0, 9], [0, 0]]] })); return; } const file = /^\/view\.(html|js)$/.test(path) ? join(here, '../models', path) : join(REPO, normalize(path)); try { statSync(file); res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }); createReadStream(file).pipe(res); } catch { res.writeHead(404).end(); } });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 640, height: 480 } }), out = new Map(), bad = [];
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/view.html?json=1`); await page.waitForFunction(() => window.__ready, null, { timeout: 90000 });
    for (const job of jobs) {
      const { model, building: b } = job, file = join(outDir, safe(job.id) + '.jpg');
      try { await page.evaluate(given => window.load(given), { model, outlines: [b.ring], holes: b.holes, year: b.year, use: b.use, heightM: b.heightM, floors: b.floors }); await page.evaluate(s => window.shoot(s), camera(job)); await page.locator('canvas').screenshot({ path: file, type: 'jpeg', quality: 86 }); out.set(job.id, file); }
      catch (error) { bad.push(`${job.id}: ${error.message.slice(0, 120)}`); }
    }
  } finally { await Promise.race([browser.close(), new Promise(done => setTimeout(done, 5000))]); server.close(); server.closeAllConnections(); }
  return { files: out, bad };
}
