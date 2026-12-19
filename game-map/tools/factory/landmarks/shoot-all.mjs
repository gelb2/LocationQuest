// 명소 모형을 하나도 빼지 않고 정면 비스듬히 찍는다: node tools/factory/landmarks/shoot-all.mjs --zone <구역> --out <폴더> [--only <건물키 일부,...>]
// 모형은 F/landmarks/models/<구역>과 models/json, 윤곽은 지도 조각에서 온다. 프레임은 재지 않는다.
import { createReadStream, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import { faces, frontOf, middle } from '../../../src/world-real/jongno/facade-kit.js';
import { landmarkModels } from '../run/landmark-models.mjs';
const o = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map(text => { const [key, ...rest] = text.trim().split(' '); return [key, rest.join(' ')]; })), here = new URL('.', import.meta.url).pathname, root = join(here, '../../../..');
const F = join(process.env.LQ_FACTORY_CACHE, 'seoul/factory'), read = file => JSON.parse(file.endsWith('.gz') ? gunzipSync(readFileSync(file)) : readFileSync(file)), tiles = join(F, 'run/tiles', o.zone, 'public/tiles'), index = read(join(tiles, 'index.json')), book = new Map();
for (const [id, tile] of Object.entries(index.tiles)) for (const b of read(join(tiles, id, `structures-${tile.layers.structures[0].slice(0, 12)}.json.gz`)).data.buildings) if (!book.has(b.sourceId ?? b.id)) book.set(b.sourceId ?? b.id, { ...b, tileId: id });
const only = o.only?.split(','), jobs = [], none = [];
for (const { text, building, name, by } of landmarkModels(o.zone).models) { const b = book.get(building); if (!b) { none.push(name); continue; } if (!only || only.some(part => building.includes(part))) jobs.push({ json: JSON.parse(text), building, by, b }); }
mkdirSync(o.out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' }, first = { v: 1, ops: [{ op: 'module', id: 'landmark', at: [0, 0, 0], args: { type: 'house', name: '' } }] };
const server = createServer((req, res) => { const path = decodeURIComponent(req.url.split('?')[0]); if (path === '/given.json') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ model: first, outlines: [[[0, 0], [9, 0], [9, 9], [0, 9], [0, 0]]] })); return; } const file = /^\/view\.(html|js)$/.test(path) ? join(here, '../models', path) : join(root, normalize(path)); try { statSync(file); res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }); createReadStream(file).pipe(res); } catch { res.writeHead(404).end(); } });
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 640, height: 480 } }), bad = [];
try {
  page.on('pageerror', error => bad.push(error.message)); await page.goto(`http://127.0.0.1:${server.address().port}/view.html?json=1`); await page.waitForFunction(() => window.__ready, null, { timeout: 90000 });
  for (const { json, building, b, by } of jobs) {
    const raw = faces(b.ring), facing = json.ops[0]?.args?.facing ?? json.facing, f = facing === undefined ? raw.reduce((p, e) => e.length > p.length ? e : p) : frontOf(raw, facing), [x, z] = middle(b.ring), H = b.heightM, R = Math.max(...b.ring.map(([p, q]) => Math.hypot(p - x, q - z)));
    const reach = Math.max(R * 1.75, H * 1.75) + 7, dx = f.nx * .86 + f.tx * .5, dz = f.nz * .86 + f.tz * .5, shot = { eye: [x + dx * reach, H * .55 + reach * .28 + 1, z + dz * reach], look: [x, H * .46, z], fov: 44, w: 640, h: 480, sun: [dx * .7 + f.tx * .5, .9, dz * .7 + f.tz * .5] };
    if (o.top) { const half = R + 10, up = H + half / Math.tan(2 * Math.PI / 180); Object.assign(shot, { eye: [x, up, z + up * 1e-4], look: [x, 0, z], fov: 4, w: 360, h: 360, sun: [.35, .9, .5] }); }
    try { await page.evaluate(given => window.load(given), { model: json, outlines: [b.ring], holes: b.holes, year: b.year, use: b.use, heightM: H, floors: b.floors }); await page.evaluate(s => window.shoot(s), shot); await page.locator('canvas').screenshot({ path: join(o.out, building.replaceAll('/', '_') + '.jpg'), type: 'jpeg', quality: 84 }); }
    catch (error) { bad.push(json.name + ': ' + error.message.slice(0, 160)); }
  }
} finally { await Promise.race([browser.close(), new Promise(done => setTimeout(done, 5000))]); server.close(); server.closeAllConnections(); }
writeFileSync(join(o.out, 'index.json'), JSON.stringify(jobs.map(({ json, building, by, b }) => ({ name: json.name, building, by, type: json.ops[0]?.args?.type, use: b.use, floors: b.floors, heightM: b.heightM, own: b.name, ring: b.ring, at: middle(b.ring), half: Math.max(...b.ring.map(([p, q]) => Math.hypot(p - middle(b.ring)[0], q - middle(b.ring)[1]))) + 10, tile: b.tileId }))));
console.log(JSON.stringify({ 찍음: jobs.length, 자리없음: none, 오류: [...new Set(bad)].slice(0, 10) })); process.exit(bad.length || none.length ? 1 : 0);
