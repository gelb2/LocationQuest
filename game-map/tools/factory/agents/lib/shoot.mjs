// 사진과 같은 방위·같은 화각으로 지도를 찍는다. closeups.mjs의 사진 대조 줄과 같은 구도·같은 시트 모양(열 4 × 행 2, 칸 960×600:
// 실물 · 한낮 · 노을 · 밤, 윗줄 근접, 아랫줄 중거리)을 낸다. closeups.mjs와 다른 점은 하나: 카메라 자리를 찾기 전에 대상 가까이로 옮겨
// 조각이 지어질 때까지 기다린다(구역 자료 없이 spot만으로 연 청량리에서는 이 준비가 없으면 모든 자리가 가려 있다고 나온다).
// 사용: node shoot.mjs <출력 폴더> --list <list.json> --settings <폴더> --public <public 폴더> --only <id>
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, isAbsolute, join, normalize } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { locate } from './paths.mjs';

const { takeSlot } = await import(new URL(`file://${locate('game-map/tools/capture-slot.mjs').path}`));
const { values: o, positionals: [out] } = parseArgs({ options: { list: { type: 'string' }, settings: { type: 'string' }, public: { type: 'string' }, only: { type: 'string' } }, allowPositionals: true });
mkdirSync(out, { recursive: true });
const W = 960, H = 600, LIGHTS = [['day', '한낮'], ['dusk', '노을'], ['night', '밤']];
const label = (text, width = W) => Buffer.from(`<svg width="${width}" height="26"><rect width="${width}" height="26" fill="#000a"/><text x="8" y="18" font-size="16" font-family="Apple SD Gothic Neo" fill="#fff">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`);
const tag = async (input, text) => sharp(input).resize(W, H, { fit: 'cover' }).composite([{ input: label(text), top: 0, left: 0 }]).jpeg({ quality: 90 }).toBuffer();
const rad = d => d * Math.PI / 180;
const entries = JSON.parse(readFileSync(o.list, 'utf8')).filter(item => !o.only || new RegExp(o.only).test(item.id));
const folder = dirname(o.list);
const references = existsSync(join(folder, 'references.json')) ? JSON.parse(readFileSync(join(folder, 'references.json'), 'utf8')) : [];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.gz': 'application/gzip' };
const server = createServer((request, response) => {
  if (request.url.startsWith('/api/me/')) return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const settled = /^\/api\/map\/buildings\/[a-z]+\/(.+)$/.exec(request.url.split('?')[0]);
  const file = settled ? join(o.settings, normalize(decodeURIComponent(settled[1]))) : join(o.public, normalize(decodeURIComponent(request.url.split('?')[0])));
  const root = settled ? o.settings : o.public;
  if (!file.startsWith(join(root, '/'))) return response.writeHead(403).end();
  try { const { size } = statSync(file); response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size }); createReadStream(file).pipe(response); } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
await takeSlot();
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
console.log('시작');
const quit = code => browser.close().catch(() => {}).finally(() => { server.close(); process.exit(code); });
process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143));
const failures = [], hide = '.bar,.trail-panel,.tools,.modes,.stage-title,.stage-note,.real-marker,.render-measure,.overlay,.panel,.landmark-marker,[data-landmark],header{display:none!important} main{display:block!important} .stage{position:fixed!important;inset:0!important;height:auto!important;min-height:0!important}';

async function settle(page) {
  for (let i = 0, ok = 0; i < 60 && ok < 2; i++) {
    const { tiles, built } = await page.evaluate(() => window.__view());
    ok = tiles === undefined || built >= tiles ? ok + 1 : 0;
    if (ok < 2) await page.waitForTimeout(750);
  }
}

async function open(item, light) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', error => failures.push(`${item.id} ${light} 페이지 오류 ${error.message.slice(0, 160)}`));
  page.on('console', message => { if ((message.type() === 'error' && !/Failed to load resource/.test(message.text())) || (message.type() !== 'log' && /webgl|GL_|shader|INVALID_|context lost/i.test(message.text()))) failures.push(`${item.id} ${light} ${message.text().slice(0, 160)}`); });
  const query = new URLSearchParams({ city: 'seoul', view: '3d', measure: 1, light, spot: `${item.lat},${item.lon}`, name: 'x', still: 1 });
  await page.goto(`http://127.0.0.1:${server.address().port}/game-map/index.html?${query}`);
  await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 180000 });
  await page.addStyleTag({ content: hide });
  await page.waitForTimeout(3000);
  let at = await page.evaluate(([lat, lon]) => window.__point(lat, lon), [item.lat, item.lon]);
  // 대상 가까이로 옮겨 조각이 지어질 때까지 기다린다.
  await page.evaluate(([state]) => window.__restore(state), [{ close: true, target: at, offset: [0, 60, 60], zoom: 1 }]);
  await page.waitForTimeout(2500); await settle(page);
  at = await page.evaluate(([lat, lon]) => window.__point(lat, lon), [item.lat, item.lon]);
  const sceneNames = await page.evaluate(() => { const out = {}; window.__scene?.traverse?.(o => { const k = `${o.type}:${o.name || ''}`; if (o.isMesh || o.isInstancedMesh) out[k] = (out[k] ?? 0) + 1; }); return out; });
  if (!globalThis.__sceneLogged) { globalThis.__sceneLogged = true; console.log('장면 메쉬 이름', JSON.stringify(sceneNames).slice(0, 1500)); }
  return { page, at };
}

async function place(page, at, bearing, away, eye, aim, clear, why = {}) {
  const target = [at[0], at[1] + aim, at[2]];
  // 사진과 같은 방위(±30°)에서, 사진의 눈높이로 먼저 찾고 막히면 4m 눈높이로(숲 사이의 나무 머리 위) 찾는다. 거리는 사진 값에서 줄이거나 늘려 본다.
  for (const lift of [eye, Math.max(eye, 4)]) for (const turn of [0, 10, -10, 20, -20, 30, -30]) for (const scale of [1, .8, .65, .5, .4, .3, 1.25, 1.5, 2]) {
    const b = rad(bearing + turn), x = at[0] + Math.sin(b) * away * scale, z = at[2] - Math.cos(b) * away * scale;
    const spot = await page.evaluate(([x, z, eye, target, clear]) => {
      const ground = window.__ground(x, z), y = ground + eye, from = [x, y, z];
      if (!Number.isFinite(ground)) return { no: 'ground' };
      const over = window.__blocked([x, y + 80, z], from);
      if (over && over.away < 79.5) return { no: 'over', away: over.away, name: over.name };
      const hit = window.__blocked(from, target);
      return hit && hit.away < hit.of - clear ? { no: 'sight', away: hit.away, of: hit.of, name: hit.name } : from;
    }, [x, z, lift, target, clear]);
    if (Array.isArray(spot)) return { eye: spot, target, moved: turn !== 0 || scale !== 1 || lift !== eye };
    why[spot.no] = (why[spot.no] ?? 0) + 1;
    if (spot.no === 'sight') why.lastSight = `${Math.round(spot.away)}/${Math.round(spot.of)}m`;
    if (spot.name !== undefined) { why.names ??= {}; why.names[spot.name || '(이름 없음)'] = (why.names[spot.name || '(이름 없음)'] ?? 0) + 1; }
  }
  return null;
}

async function shoot(page, at, [bearing, away, eye, aim, fov], clear) {
  const why = {}, spotted = await place(page, at, bearing, away, eye, aim, clear, why);
  let found = spotted, hidden = 0;
  if (!found) {
    // 막은 것이 나무(이름에 tree·leaf·forest·canopy·shrub, 또는 지도의 높이 계획 `plan`)뿐이면 사진 방향의 자리에 그대로 서고 이 그림에서만 나무를 숨긴다. 건물 같은 다른 것이 막으면 실패로 둔다.
    const names = Object.keys(why.names ?? {}), treeLike = name => /tree|leaf|forest|canopy|shrub|plan|vegetation|crown|wood|^\(이름 없음\)$/i.test(name);
    if (names.length && names.every(treeLike)) {
      const b = rad(bearing), x = at[0] + Math.sin(b) * away, z = at[2] - Math.cos(b) * away;
      const from = [x, await page.evaluate(([x, z]) => window.__ground(x, z), [x, z]) + eye, z];
      if (Number.isFinite(from[1])) found = { eye: from, target: [at[0], at[1] + aim, at[2]], moved: false, treesHidden: true };
    }
    if (!found) return { failed: `가려서 설 자리 없음 ${JSON.stringify(why)} 대상 ${at.map(v => Math.round(v)).join(',')}` };
  }
  if (found.treesHidden) hidden = await page.evaluate(() => { let n = 0; window.__scene?.traverse?.(o => { if (/tree|leaf|forest|canopy|shrub|vegetation|crown|wood/i.test(o.name || '') && o.visible) { o.visible = false; (o.userData ??= {}).__hiddenByShoot = true; n++; } }); return n; });
  const { eye: from, target, moved } = found, offset = from.map((value, axis) => value - target[axis]);
  await page.evaluate(([state, angle]) => { window.__fov(angle); window.__post(true); window.__restore(state); }, [{ close: true, target, offset, zoom: 1 }, fov ?? null]);
  await page.waitForTimeout(4000); await settle(page);
  const seen = await page.evaluate(() => window.__view());
  const way = (a, b) => { const d = a.map((v, i) => v - b[i]), l = Math.hypot(...d); return d.map(v => v / l); };
  const aimOff = Math.hypot(...seen.target.map((v, i) => v - target[i]));
  const turn = Math.acos(Math.min(1, way(seen.position, seen.target).reduce((sum, v, i) => sum + v * way(from, target)[i], 0))) * 180 / Math.PI;
  if (aimOff > 3 || turn > 3) return { failed: `카메라가 정한 방향에 서지 않음(겨눈 점 ${Math.round(aimOff)}m, 방향 ${Math.round(turn)}° 어긋남)` };
  const picture = await page.screenshot();
  if (hidden) await page.evaluate(() => window.__scene?.traverse?.(o => { if (o.userData?.__hiddenByShoot) { o.visible = true; delete o.userData.__hiddenByShoot; } }));
  return { picture, moved, treesHidden: Boolean(found.treesHidden), hiddenObjects: hidden, blockers: why.names };
}

async function frame(result, text, item) {
  if (result?.picture) return tag(result.picture, text + (result.moved ? ' · 자리 옮김' : '') + (result.treesHidden ? ` · 나무 숨김(막은 것 ${Object.keys(result.blockers ?? {}).join(',')})` : ''));
  failures.push(`${item.id} ${text} ${result?.failed ?? '가림'}`);
  return tag(await sharp({ create: { width: W, height: H, channels: 3, background: '#300' } }).png().toBuffer(), text + ' · ' + (result?.failed ?? '가려서 설 자리 없음'));
}

const sheet = (tiles, file) => sharp({ create: { width: W * 4, height: H * Math.ceil(tiles.length / 4), channels: 3, background: '#111' } }).composite(tiles.map((input, i) => ({ input, left: i % 4 * W, top: Math.floor(i / 4) * H }))).jpeg({ quality: 86 }).toFile(file);
const result = [];
try {
  for (const item of entries) {
    const photos = references.filter(ref => ref.landmark === item.id && ref.file && ref.camera), pages = [], made = [];
    for (const [light] of LIGHTS) pages.push(await open(item, light));
    const clear = item.clear ?? Math.max(8, item.reach ?? 20);
    for (const [n, photo] of photos.entries()) {
      const { bearing, away, middleAway, eye = 1.6, aim = item.height * .4, fov } = photo.camera, row = [];
      for (const [name, distance] of [['같은 화각 근접', away], ['같은 방향 중거리', middleAway ?? away * 2.2]]) {
        row.push(await tag(isAbsolute(photo.file) ? photo.file : join(folder, photo.file), `${item.name} · 실물 ${photo.credit ?? photo.file}`));
        for (const [index, { page, at }] of pages.entries()) row.push(await frame(await shoot(page, at, [bearing, distance, eye, aim, fov], clear), `${item.name} · ${name} · ${LIGHTS[index][1]}`, item));
      }
      await sheet(row, join(out, `${item.id}-photo-${n}.jpg`));
      made.push(`${item.id}-photo-${n}.jpg`);
    }
    for (const { page } of pages) await page.close();
    result.push({ id: item.id, name: item.name, photos: made });
    console.log(item.id, '찍음', made.length, '대조');
  }
} finally {
  writeFileSync(join(out, 'result.json'), JSON.stringify({ items: result, failures }, null, 1));
  await browser.close(); server.close();
}
console.log(failures.length ? `실패 ${failures.length}: ${failures.slice(0, 8).join(' | ')}` : '페이지·WebGL 오류 없음');
process.exit(failures.length ? 1 : 0);
