// 화면 검사: 빌드한 지도를 열어 길가 벽의 선명도를 재고 운영판에서 잰 값(look-baseline.json)과 견준다.
//   node run/screen.mjs --zone <구역> [--url http://127.0.0.1:45882] [--write <장부>] [--views "이름|위도,경도|동,북,높이|대상높이;…"] [--once 땅이 서기 전에 정한 시점 그대로]
// 볼 자리는 자료에서 정한다: 건물이 많은 조각부터 길 쪽이 트인 3~6층 벽을 건물 번호 차례로 고른다. 같은 조각이면 어느 판에서나 같은 자리다.
// 재는 값: sharp = 벽 화소의 라플라시안 절댓값 평균 / 평균 밝기. grain = 창을 뺀 맨벽에서 잰 같은 값. pale = 하얗게 날아간 벽 화소의 비율. draft = 본래 크기로 바뀌지 않은 임시 무늬(64px 이하) 수.
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const args = Object.fromEntries(process.argv.slice(2).flatMap((word, i, all) => word.startsWith('--') ? [[word.slice(2), all[i + 1]?.startsWith('--') ? true : all[i + 1] ?? true]] : []));
const here = new URL('.', import.meta.url).pathname, game = join(here, '../../..'), repo = join(game, '..'), site = join(game, 'public/cities/seoul');
const COUNT = 5, EYE = 9, AWAY = 26;

const inside = (ring, x, z) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > z !== d > z && x < (c - a) * (z - b) / (d - b) + a) hit = !hit; } return hit; };
/** 구역의 볼 자리. */
export function viewsOf(zone) {
  const read = file => JSON.parse(existsSync(file + '.gz') ? gunzipSync(readFileSync(file + '.gz')) : readFileSync(file)), index = read(join(site, 'tiles/index.json')).tiles;
  const tiles = read(join(game, 'geodata/cities/seoul/zone-tiles.json'))[zone].filter(id => index[id]).map(id => ({ id, all: read(join(site, 'tiles', id, `structures-${index[id].layers.structures[0].slice(0, 12)}.json`)).data.buildings })).sort((a, b) => b.all.length - a.all.length || (a.id < b.id ? -1 : 1));
  const views = [];
  for (const { id, all } of tiles) {
    const clear = (x, z, own) => !all.some(item => item !== own && Math.abs(item.point[0] - x) < 300 && Math.abs(item.point[1] - z) < 300 && inside(item.ring, x, z));
    const found = all.filter(item => item.roof !== 'hanok' && item.heightM >= 9 && item.heightM <= 21 && !item.name).sort((a, b) => a.sourceId < b.sourceId ? -1 : 1).find(item => {
      const edge = item.ring.slice(1).map((to, i) => ({ from: item.ring[i], to, L: Math.hypot(to[0] - item.ring[i][0], to[1] - item.ring[i][1]) })).sort((a, b) => b.L - a.L)[0];
      if (edge.L < 10) return false;
      const mid = [(edge.from[0] + edge.to[0]) / 2, (edge.from[1] + edge.to[1]) / 2];
      let normal = [(edge.to[1] - edge.from[1]) / edge.L, -(edge.to[0] - edge.from[0]) / edge.L];
      if (inside(item.ring, mid[0] + normal[0], mid[1] + normal[1])) normal = normal.map(v => -v);
      for (let d = 2; d <= AWAY + 6; d += 2) if (!clear(mid[0] + normal[0] * d, mid[1] + normal[1] * d, item)) return false;
      item.view = { mid, normal }; return true;
    });
    if (!found) continue;
    const [lon, lat] = index[id].center, { mid, normal } = found.view;
    views.push({ name: found.sourceId, tile: id, at: [lat - mid[1] / 111000, lon + mid[0] / 88400], offset: [normal[0] * AWAY, EYE - 5, normal[1] * AWAY], up: 5 });
    if (views.length === COUNT) break;
  }
  return views;
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
function serve(root) {
  const server = createServer((request, response) => { const file = join(root, normalize(decodeURIComponent(request.url.split('?')[0]))); if (!existsSync(file) || !statSync(file).isFile()) { response.writeHead(404).end(); return; } response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }); createReadStream(file).pipe(response); });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ url: 'http://127.0.0.1:' + server.address().port, close: () => server.close() })));
}

async function measure(a, b) {
  const [one, two] = await Promise.all([a, b].map(png => sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true }))), { width: w, height: h } = one.info, A = one.data, B = two.data;
  const lum = new Float32Array(w * h), wall = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { const [r, g, c] = [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]]; lum[i] = (r * .2126 + g * .7152 + c * .0722) / 255; wall[i] = Math.abs(r - B[i * 3]) + Math.abs(g - B[i * 3 + 1]) + Math.abs(c - B[i * 3 + 2]) > 12 ? 1 : 0; }
  let n = 0, edge = 0, light = 0, pale = 0;
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x;
    if (!(wall[i] && wall[i - 2] && wall[i + 2] && wall[i - 2 * w] && wall[i + 2 * w])) continue;
    n++; light += lum[i]; edge += Math.abs(4 * lum[i] - lum[i - 1] - lum[i + 1] - lum[i - w] - lum[i + w]);
    const high = Math.max(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]), low = Math.min(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]);
    if (low > 205 && high - low < 34) pale++;
  }
  // 창과 모서리를 뺀 맨벽의 결: 12화소 칸마다 잰 값 가운데 아래에서 30%째.
  const cells = [];
  for (let y = 4; y + 14 < h; y += 12) for (let x = 4; x + 14 < w; x += 12) {
    let full = true, sum = 0, bright = 0;
    for (let v = y; v < y + 12 && full; v++) for (let u = x; u < x + 12; u++) { const i = v * w + u; if (!wall[i]) { full = false; break; } bright += lum[i]; sum += Math.abs(4 * lum[i] - lum[i - 1] - lum[i + 1] - lum[i - w] - lum[i + w]); }
    if (full && bright > 1) cells.push(sum / bright);
  }
  cells.sort((a, b) => a - b);
  const row = { 벽화소: n, grain: cells.length ? +cells[Math.floor(cells.length * .3)].toFixed(4) : 0, sharp: n ? +(edge / light).toFixed(4) : 0, pale: n ? +(pale / n).toFixed(3) : 0 };
  for (const [name, value] of Object.entries(row)) if (!Number.isFinite(value)) throw new Error(`화면에서 잰 ${name} 값이 수가 아니다`);
  return row;
}

export async function shoot(url, views, folder, once) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] }), out = [];
  try {
    for (const [view, again] of views.map(view => [view, { left: 2 }])) for (;;) try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), clip = { x: 0, y: 190, width: 960, height: 470 };
      await page.goto(`${url}/game-map/index.html?measure=1&view=3d&city=seoul&light=day&at=${view.at[0]},${view.at[1]}`);
      await page.waitForFunction(() => window.__point && window.__view, null, { timeout: 90000 });
      const look = () => page.evaluate(({ at, offset, up }) => { const point = window.__point(at[0], at[1]); window.__look({ close: true, target: [point[0], point[1] + up, point[2]], offset, zoom: 1 }); }, view);
      await look();
      // 조각이 다 서고 새 물체가 5초 동안 없을 때까지 기다린다.
      await page.evaluate(() => new Promise(resolve => { let last = -1, since = performance.now(); const began = since; const step = () => { let n = 0; window.__scene.traverse(() => n++); if (n !== last) { last = n; since = performance.now(); } if (performance.now() - since > 5000 || performance.now() - began > 45000) resolve(); else setTimeout(step, 500); }; step(); }));
      if (!once) await look();
      await page.waitForTimeout(1500);
      await page.addStyleTag({ content: 'aside,nav,header,button,.map-tools,.render-measure,[data-landmark]{visibility:hidden!important}' });
      const shot = await page.screenshot({ clip });
      const draft = await page.evaluate(() => { const small = new Set(); let walls = 0; window.__scene.traverse(node => { for (const material of [node.material].flat()) { if (!material?.isMaterial) continue; const sheets = material.userData?.library; if (sheets && sheets.colorArray.image.width <= 64) small.add(material.uuid); if (material.isMeshStandardMaterial && (material.emissive?.getHexString() === 'fff1bf' || material.name === 'Factory facade' || material.name === 'Factory glass')) { node.visible = false; walls++; } } }); return { draft: small.size, walls }; });
      if (!once) await look();
      await page.waitForTimeout(700);
      out.push({ ...view, ...await measure(shot, await page.screenshot({ clip })), draft: draft.draft });
      if (folder) { mkdirSync(folder, { recursive: true }); writeFileSync(join(folder, view.name.replaceAll('/', '_') + '.png'), shot); }
      await page.close();
      break;
    } catch (error) {
      // 맥이 바쁘면 브라우저가 지도를 여는 데 90초를 넘길 때가 있다: 그 자리만 두 번까지 다시 찍는다.
      if (!again.left-- || !/Timeout|closed|crash/i.test(String(error))) throw error;
      for (const page of browser.contexts().flatMap(context => context.pages())) await page.close().catch(() => {});
    }
  } finally { await browser.close(); }
  return out;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const views = typeof args.views === 'string' ? args.views.split(';').map(text => { const [name, at, eye, up] = text.split('|'), [e, n, h] = eye.split(',').map(Number); return { name, at: at.split(',').map(Number), offset: [e, h - up, -n], up: Number(up) }; }) : viewsOf(args.zone);
  const server = args.url ? null : await serve(join(repo, 'public'));
  try {
    const rows = await shoot(args.url ?? server.url, views, typeof args.folder === 'string' ? args.folder : undefined, args.once), mean = name => +(rows.reduce((sum, row) => sum + row[name], 0) / rows.length).toFixed(4);
    const result = { zone: args.zone ?? null, sharp: mean('sharp'), grain: mean('grain'), pale: mean('pale'), draft: rows.reduce((sum, row) => sum + row.draft, 0), views: rows };
    if (typeof args.write === 'string') { mkdirSync(dirname(args.write), { recursive: true }); writeFileSync(args.write, JSON.stringify(result, null, 1)); }
    console.log(JSON.stringify(result));
  } finally { server?.close(); }
}
