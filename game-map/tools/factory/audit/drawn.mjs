// 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
// node drawn.mjs <표본.json> <출력 폴더> [--public <public 폴더>] [--city <도시>]
// 배포할 지도를 열어, 정한 건물의 원자료 윤곽 안에 실제로 그려진 삼각형을 장면에서 바로 꺼낸다. 제작기가 적은 값은 읽지 않는다.
// 표본은 audit.py가 만든다: [{ id, lat, lon, ring: [[동, 북] …](EPSG:5186) }]. 결과는 drawn.json과 drawn.f64(삼각형 좌표: 동, 높이, 북)이다.
// 건물마다 파일에 적는 것: 바닥 높이, 부분(장면 물체 이름, 재질, 삼각형 수), 지도가 스스로 적는 모형(window.__buildings가 있을 때).
import { createReadStream, mkdirSync, openSync, closeSync, readFileSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { takeSlot } from '../../capture-slot.mjs';

const root = new URL('../../../../', import.meta.url).pathname;
const { values: { public: publicDir, city }, positionals: [list, out] } = parseArgs({
  options: { public: { type: 'string', default: join(root, 'public') }, city: { type: 'string', default: 'seoul' } }, allowPositionals: true,
});
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream', '.gz': 'application/gzip' };
const targets = JSON.parse(readFileSync(list, 'utf8')), groups = new Map();
for (const item of targets) {
  const cell = item.ring[0].map(value => Math.floor(value / 600)).join('_');
  groups.set(cell, [...groups.get(cell) ?? [], item]);
}
mkdirSync(out, { recursive: true });
const server = createServer((request, response) => {
  if (request.url.startsWith('/api/me/')) return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const file = join(publicDir, normalize(decodeURIComponent(request.url.split('?')[0])));
  try { const { size } = statSync(file); response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size }); createReadStream(file).pipe(response); } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
await takeSlot();
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const quit = code => browser.close().catch(() => {}).finally(() => { server.close(); process.exit(code); });
process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143));

/** 윤곽(0.6m 넓힌 것) 안에 무게중심이 있고 땅에서 떨어진 삼각형. 나무·사람·차·전선처럼 움직이거나 따로 놓인 묶음은 뺀다. */
function cut({ ring, at, east, north }) {
  const scene = window.__scene, [px, , pz] = at, dx = px - east, dz = pz + north;
  const line = ring.map(([e, n]) => [e + dx, dz - n]);
  let west = Infinity, right = -Infinity, top = Infinity, low = -Infinity;
  for (const [x, z] of line) { west = Math.min(west, x); right = Math.max(right, x); top = Math.min(top, z); low = Math.max(low, z); }
  const grow = .6, inside = (x, z, grow) => {
    let odd = false;
    for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
      const [ax, az] = line[i], [bx, bz] = line[j], ex = bx - ax, ez = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
      if (Math.hypot(x - ax - ex * t, z - az - ez * t) < grow) return true;
      if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) odd = !odd;
    }
    return odd;
  };
  const grounds = line.map(([x, z]) => window.__ground(x, z)), floor = Math.min(...grounds), parts = [], skipped = {};
  scene.updateMatrixWorld();
  scene.traverseVisible(object => {
    const position = object.geometry?.attributes?.position;
    if (!object.isMesh || !position?.array) return;
    const name = object.name || object.parent?.name || '';
    if (object.isInstancedMesh || object.isBatchedMesh || object.isSkinnedMesh) { skipped[name || object.type] = (skipped[name || object.type] ?? 0) + 1; return; }
    const box = object.geometry.boundingBox ?? (object.geometry.computeBoundingBox(), object.geometry.boundingBox), m = object.matrixWorld.elements;
    const plain = m[1] === 0 && m[2] === 0 && m[4] === 0 && m[6] === 0 && m[8] === 0 && m[9] === 0;
    if (plain && (box.min.x * m[0] + m[12] > right + grow || box.max.x * m[0] + m[12] < west - grow || box.min.z * m[10] + m[14] > low + grow || box.max.z * m[10] + m[14] < top - grow)) return;
    const index = object.geometry.index, count = index ? index.count : position.count, range = object.geometry.drawRange;
    const materials = [object.material].flat(), sets = object.geometry.groups.length && materials.length > 1 ? object.geometry.groups : [{ start: 0, count, materialIndex: 0 }];
    for (const set of sets) {
      const material = materials[set.materialIndex ?? 0], kept = [], kinds = new Set();
      const tags = Object.entries(object.geometry.attributes).filter(([key]) => /skin|finish|preset|palette|layer|material/i.test(key));
      const end = Math.min(set.start + set.count, range.start + range.count, count);
      for (let i = Math.max(set.start, range.start); i + 2 < end; i += 3) {
        const corner = [0, 1, 2].map(k => {
          const v = index ? index.getX(i + k) : i + k, x = position.getX(v), y = position.getY(v), z = position.getZ(v);
          return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], v];
        });
        const mx = (corner[0][0] + corner[1][0] + corner[2][0]) / 3, mz = (corner[0][2] + corner[1][2] + corner[2][2]) / 3;
        // 서 있는 면은 벽에 붙은 간판과 창틀까지, 누운 면은 옆 건물 지붕이 섞이지 않게 윤곽 안만 받는다.
        const lying = Math.abs((corner[1][0] - corner[0][0]) * (corner[2][2] - corner[0][2]) - (corner[1][2] - corner[0][2]) * (corner[2][0] - corner[0][0])) > .02;
        if (Math.max(corner[0][1], corner[1][1], corner[2][1]) < floor + .15 || mx < west - grow || mx > right + grow || mz < top - grow || mz > low + grow || !inside(mx, mz, lying ? .05 : grow)) continue;
        // 비탈에서는 지면·보도·바닥 그림자도 가장 낮은 모서리보다 높다. 세 꼭짓점이 모두 그 자리 땅에 붙은 것은 건물이 아니다.
        if (corner.every(([x, y, z]) => y < window.__ground(x, z) + .3)) continue;
        for (const [x, y, z] of corner) kept.push(x - dx, y, dz - z);
        for (const [key, values] of tags) kinds.add(key + ':' + values.getX(corner[0][3]));
      }
      if (kept.length) parts.push({ object: name, material: material.name || material.uuid, tags: [...kinds].slice(0, 40), points: kept });
    }
  });
  return { floor, parts, skipped };
}

const file = openSync(join(out, 'drawn.f64'), 'w'), buildings = {}, errors = [], modules = { requested: [], loaded: [] };
let at = 0;
try {
  for (const items of groups.values()) {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    // 지도는 GPU에 올린 좌표를 메모리에서 비운다(this.array = null). 검사용 화면에서만 비우지 않게 한다.
    await page.addInitScript(() => {
      const kept = Symbol('array');
      Object.defineProperty(Object.prototype, 'array', { configurable: true, get() { return this[kept]; }, set(value) { if (value !== null) Object.defineProperty(this, kept, { value, writable: true, configurable: true }); } });
    });
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text().slice(0, 300)); });
    // 모형 모듈 파일을 달라고 한 것과 실제로 받은 것.
    page.on('request', request => { if (/\.js(\?|$)/.test(request.url())) modules.requested.push(request.url().split('/').pop()); });
    page.on('response', response => { if (/\.js(\?|$)/.test(response.url()) && response.ok()) modules.loaded.push(response.url().split('/').pop()); });
    const query = new URLSearchParams({ city, view: '3d', measure: 1, light: 'day', spot: `${items[0].lat},${items[0].lon}`, name: 'x', still: 1 });
    await page.goto(`http://127.0.0.1:${server.address().port}/game-map/index.html?${query}`);
    await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 180000 });
    for (const item of items) {
      const point = await page.evaluate(([lat, lon]) => window.__point(lat, lon), [item.lat, item.lon]);
      await page.evaluate(([x, y, z]) => window.__restore({ close: true, zoom: 1, target: [x, y + 6, z], offset: [26, 24, 26] }), point);
      for (let i = 0, calm = 0; i < 60 && calm < 3; i++) {
        await page.waitForTimeout(400);
        const { tiles, built } = await page.evaluate(() => window.__view());
        calm = tiles === undefined || built >= tiles ? calm + 1 : 0;
      }
      const found = await page.evaluate(cut, { ring: item.ring, at: point, east: item.east, north: item.north });
      const used = await page.evaluate(id => window.__buildings?.().find(row => row.key.endsWith('/' + id)) ?? null, item.id);
      const parts = [];
      for (const { points, ...part } of found.parts) {
        const bytes = Buffer.from(new Float64Array(points).buffer);
        writeSync(file, bytes);
        parts.push({ ...part, start: at, count: points.length / 9 });
        at += points.length;
      }
      buildings[item.id] = { floor: found.floor, parts, skipped: found.skipped, used };
    }
    await page.close();
    console.log(Object.keys(buildings).length + '/' + targets.length);
  }
} finally {
  closeSync(file);
  await browser.close();
  server.close();
}
writeFileSync(join(out, 'drawn.json'), JSON.stringify({ at: new Date().toISOString(), errors: [...new Set(errors)],
  modulesRequested: [...new Set(modules.requested)], modulesLoaded: [...new Set(modules.loaded)], buildings }, null, 1));
process.exit(0);
