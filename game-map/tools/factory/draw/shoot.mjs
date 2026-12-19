// 정본: [담장과 옹벽](../../../../design/RENDERING-STRATEGY-CANON.md#담장과-옹벽)
// 청량리·광주의 같은 자리를 두 빌드로 찍어 나란히 놓는다. 프레임 시간은 재지 않는다.
//   node tools/factory/draw/shoot.mjs <출력 폴더> <js 폴더 이름=경로> [이름=경로 …] -- <자리 파일.json> [자리 이름 …]
// 자리 파일: [{ name, city, tiles(조각 폴더, 없으면 기본), tile, at: [x, z], bearing, away, eye, aim, above(위에서 보는 폭 m) }]. 카메라는 첫 빌드에서 정해 cameras.json에 두고 다시 쓴다.
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { epsg5186, tileOf } from '../../../src/mapped/tile-index.js';
import { clockFor } from '../../../src/sun-path.js';
import { tileGrounds } from '../../../src/world-real/tile-grounds.js';
import { readTile } from './measure.mjs';
import { takeSlot } from '../../capture-slot.mjs';

const args = process.argv.slice(2), cut = args.indexOf('--'), [out, ...builds] = args.slice(0, cut), [list, ...only] = args.slice(cut + 1);
const base = process.env.MAP_PUBLIC ?? new URL('../../../public', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const shots = JSON.parse(readFileSync(list)).filter(shot => !only.length || only.includes(shot.name));
const camerasFile = join(out, 'cameras.json'), cameras = existsSync(camerasFile) ? JSON.parse(readFileSync(camerasFile)) : {};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
let js, tilesDir, served;
const missing = [];
const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(request.url.split('?')[0])).replace(/^\/game-map/, '');
  const send = file => { const { size } = statSync(file); response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size, 'Cache-Control': 'no-store' }); createReadStream(file).pipe(response); };
  try {
    if (path.startsWith('/cities/seoul/tiles/') && served) {
      const sub = path.slice('/cities/seoul/tiles/'.length);
      if (sub === 'index.json') return response.writeHead(200, { 'Content-Type': 'application/json' }).end(served.body);
      if (served.ids.has(sub.split('/')[0])) return send(join(tilesDir, sub));
    }
    for (const root of [js, base]) if (existsSync(join(root, path)) && statSync(join(root, path)).isFile()) return send(join(root, path));
  } catch { /* 없는 파일 */ }
  missing.push(path);
  response.writeHead(404).end();
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
await takeSlot(() => {});
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const quit = code => browser.close().catch(() => {}).finally(() => { server.close(); process.exit(code); });
process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143));
const hide = '.bar,.trail-panel,.tools,.modes,.stage-title,.stage-note,.real-marker,.render-measure,.overlay,.landmark-marker,[data-landmark]{display:none!important} main{display:block!important} .stage{position:fixed!important;inset:0!important;height:auto!important;min-height:0!important}';
const settle = async page => { for (let i = 0, ok = 0; i < 60 && ok < 3; i++) { const { tiles, built } = await page.evaluate(() => window.__view()); ok = tiles === undefined || built >= tiles ? ok + 1 : 0; await page.waitForTimeout(500); } };
const label = text => Buffer.from(`<svg width="900" height="26"><rect width="900" height="26" fill="#000a"/><text x="8" y="18" font-size="16" font-family="Apple SD Gothic Neo" fill="#fff">${text.replace(/&/g, '&amp;')}</text></svg>`);
const made = {}, costs = {};
try {
  for (const build of builds) {
    const [title, folder] = build.split('=');
    js = folder;
    for (const shot of shots) {
      const seoul = shot.city === 'seoul', own = JSON.parse(readFileSync(join(base, seoul ? 'cities/seoul/tiles/index.json' : 'tiles/index.json')));
      let index = own;
      served = undefined;
      if (shot.tiles) {
        const more = JSON.parse(readFileSync(join(shot.tiles, 'index.json')));
        index = { ...own, tiles: { ...own.tiles, ...more.tiles } };
        tilesDir = shot.tiles;
        served = { body: JSON.stringify(index), ids: new Set(Object.keys(more.tiles)) };
      }
      const page = await browser.newPage({ viewport: { width: 1262, height: 752 } }), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text().slice(0, 600)); });
      const [lon, lat] = index.tiles[shot.tile].center, [tx, ty] = tileOf(shot.tile), { west, north, size } = index.grid;
      await page.goto(`http://127.0.0.1:${server.address().port}/game-map/index.html?${new URLSearchParams({ ...(seoul && { city: 'seoul' }), view: '3d', measure: 1, still: 1, light: shot.light ?? 'day', spot: `${lat},${lon}`, name: 'x' })}`);
      await page.waitForFunction(() => window.__view, null, { timeout: 120000 }).catch(async error => { await page.screenshot({ path: join(out, 'failed.png') }); throw new Error(shot.name + ' 지도가 열리지 않음: ' + JSON.stringify({ errors, missing: missing.slice(-12) }), { cause: error }); });
      await page.addStyleTag({ content: hide });
      const there = await page.evaluate(([lat, lon]) => window.__point(lat, lon), [lat, lon]), [e, n] = epsg5186(lon, lat);
      const x = west + (tx + .5) * size + shot.at[0] - e + there[0], z = n - (north - (ty + .5) * size - shot.at[1]) + there[2];
      await page.evaluate(clock => window.__clock(clock), clockFor(shot.light ?? 'day', 172));
      const near = async () => { await page.evaluate(([x, z]) => window.__restore({ target: [x, window.__ground(x, z) + 2, z], offset: [0, 40, 40] }), [x, z]); await page.waitForTimeout(2500); await settle(page); };
      const level = tileGrounds(readTile(shot.tiles ?? join(base, 'tiles'), index, shot.tile)).terrainAt(...shot.at);
      // 조각이 오기 전에는 이웃 조각의 높이가 나온다. 자료의 높이와 같아질 때까지 기다린다.
      for (let turn = 0; turn < 12; turn++) { await near(); if (Math.abs(await page.evaluate(([x, z]) => window.__ground(x, z), [x, z]) - level) < .6) break; }
      if (shot.above) {
        await page.evaluate(([x, z, width]) => { const target = [x, window.__ground(x, z), z]; window.__look({ close: false, target, offset: [0, 260, 200], zoom: 1 }); window.__look({ close: false, target, offset: [0, 260, 200], width }); }, [x, z, shot.above]);
      } else {
        cameras[shot.name] ??= await page.evaluate(([x, z, { bearing, away, eye, aim }]) => {
          const target = [x, window.__ground(x, z) + aim, z];
          for (const turn of [0, 10, -10, 20, -20, 35, -35, 50, -50, 70, -70, 90, -90, 130, -130, 180]) for (const scale of [1, .8, 1.25, .6]) {
            const b = (bearing + turn) * Math.PI / 180, px = x + Math.sin(b) * away * scale, pz = z - Math.cos(b) * away * scale, from = [px, window.__ground(px, pz) + eye, pz];
            const over = window.__blocked([px, from[1] + 60, pz], from), hit = window.__blocked(from, target);
            if ((!over || over.away > 59.5) && (!hit || hit.away > hit.of * .7)) return { target, offset: from.map((v, i) => v - target[i]), turn, scale };
          }
          const b = bearing * Math.PI / 180, px = x + Math.sin(b) * away, pz = z - Math.cos(b) * away;
          return { target, offset: [px - x, window.__ground(px, pz) + eye - target[1], pz - z], blocked: true };
        }, [x, z, shot]);
        writeFileSync(camerasFile, JSON.stringify(cameras, null, 1));
        await page.evaluate(state => { window.__post(true); window.__restore(state); }, cameras[shot.name]);
      }
      await page.waitForTimeout(3000); await settle(page); await page.waitForTimeout(1500);
      const file = join(out, `${shot.name}-${title}.png`);
      await page.screenshot({ path: file });
      (made[shot.name] ??= []).push([title, file]);
      if (process.env.DUMP) writeFileSync(join(out, `${shot.name}-${title}-walls.json`), JSON.stringify(await page.evaluate(() => { const out = []; window.__scene.traverse(mesh => { if (mesh.name === 'Street walls' && mesh.isInstancedMesh) out.push({ at: mesh.matrixWorld.elements.slice(12, 15), count: mesh.count, visible: mesh.visible, matrix: Array.from(mesh.instanceMatrix.array.slice(0, mesh.count * 16), v => +v.toFixed(3)), color: Array.from(mesh.instanceColor.array.slice(0, 9)) }); }); return out; })));
      costs[`${shot.name}-${title}`] = { errors, meshes: await page.evaluate(() => { const out = {}; window.__scene.traverseVisible(mesh => { if (!mesh.isMesh || !/Street walls|Street records|Site |Tunnel/.test(mesh.name)) return; const { geometry } = mesh, row = out[mesh.name] ??= { drawCalls: 0, triangles: 0, bytes: 0 }; row.drawCalls++; row.triangles += (geometry.index ?? geometry.attributes.position).count / 3 * (mesh.isInstancedMesh ? mesh.count : 1); }); return out; }), camera: cameras[shot.name] };
      console.log(shot.name, title, JSON.stringify(costs[`${shot.name}-${title}`]));
      await page.close();
    }
  }
  for (const [name, files] of Object.entries(made)) {
    // 한 빌드만 다시 찍었으면 앞서 찍은 다른 빌드의 그림과 짝을 짓는다.
    const before = join(out, `${name}-이전.png`);
    if (files.length === 1 && files[0][1] !== before && existsSync(before)) files.unshift(['이전', before]);
    if (files.length < 2) continue;
    const cells = await Promise.all(files.map(async ([title, file]) => sharp(file).resize(900, 536).composite([{ input: label(`${name} · ${title}`) }]).toBuffer()));
    await sharp({ create: { width: 900 * cells.length, height: 536, channels: 3, background: '#111' } }).composite(cells.map((input, i) => ({ input, left: i * 900, top: 0 }))).jpeg({ quality: 88 }).toFile(join(out, `${name}-pair.jpg`));
    const [a, b] = await Promise.all(files.slice(0, 2).map(([, file]) => sharp(file).removeAlpha().raw().toBuffer()));
    let sum = 0, over = 0;
    for (let i = 0; i < a.length; i++) { const away = Math.abs(a[i] - b[i]); sum += away; if (away > 24) over++; }
    costs[name + '-difference'] = { mean: +(sum / a.length).toFixed(3), over24: +(over / a.length * 100).toFixed(2) + '%' };
    console.log(name, JSON.stringify(costs[name + '-difference']));
  }
  const costFile = join(out, 'costs.json');
  writeFileSync(costFile, JSON.stringify({ ...(existsSync(costFile) && JSON.parse(readFileSync(costFile))), ...costs }, null, 1));
} catch (error) { console.error(error); quit(1); }
quit(0);
