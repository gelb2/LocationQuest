// 정본: [근접 18구도 검수](../../design/GRAPHICS-RENDERING-CANON.md#근접-18구도-검수)
// node game-map/tools/closeups.mjs <출력 폴더> [--only <id 정규식>] [--photos <사진 폴더>] [--public <다른 판본의 public 폴더>]
//   geodata/closeups/<구역>.json의 건물마다 여섯 구도(정면 근접·정면 중거리·왼쪽 모서리·오른쪽 모서리·높은 사선·출입구)를 한낮·노을·밤에 찍고,
//   한낮은 후처리를 끈 화면도 찍는다(24장, <id>.jpg). 사진이 있으면 같은 화각·같은 방향의 실물 대조 시트를 만든다(<id>-photo-<n>.jpg).
//   사진의 `target`([위도, 경도])이 있으면 그 점을 겨눈다(사진 가운데가 건물 점에서 벗어난 경우).
//   카메라 눈높이는 카메라 발밑 땅에서 잰다. 건물 안·지붕 밑이거나 대상과의 사이를 무언가 가리면 방위를 10°씩 돌리고 거리를 바꿔
//   빈 자리를 찾고(라벨에 '자리 옮김'), 못 찾으면 그 칸을 '가려서 설 자리 없음'으로 두고 실패로 센다.
//   페이지 오류·콘솔 오류(모형을 못 지은 조각 포함)·WebGL 오류·가림이 하나라도 있으면 종료 코드 1이다. 결과 표는 <출력>/result.json.
// node game-map/tools/closeups.mjs <출력 폴더> --list <명단 파일(1.5의 list.json)> [--settings <설정 폴더>] [--photos <사진 폴더>]
//   명단의 명소마다 같은 18구도를 찍는다. 명단 한 건은 id·name·lat·lon에 `height`·`front`·`reach`·`door`를 더 줄 수 있고, 없으면
//   geodata/closeups의 같은 id 또는 같은 이름 줄에서 가져온다(없으면 기본값). 명단 옆 references.json에서 `landmark`가 id인 줄 가운데
//   `file`이 있고 `camera`가 있는 것을 같은 화각 비교 사진으로 쓴다(`file`은 명단 폴더 기준 또는 절대 경로).
//   --settings <폴더>: 캡처 서버가 이 폴더를 /api/map/buildings/<도시>/…로 내준다(current.json, tiles/…, models/…, 발행 파일과 같은 이름).
//   사진이 있는 명소는 <id>-photo-<n>.jpg가 비교 그림이다(실물 사진 · 한낮·노을·밤 근접, 같은 순서로 중거리).
// node game-map/tools/closeups.mjs <출력 폴더> --pair <이전 출력 폴더>
//   같은 이름의 시트를 이전·이후로 나란히 붙인다(pair-<이름>.jpg).
// 지도를 먼저 만든다: npm run -s build:map. 이전 판본은 저장소 밖 새 폴더에서 그 판본으로 build:map 한 public을 --public으로 준다.
import { takeSlot } from './capture-slot.mjs';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, isAbsolute, join, normalize } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const root = new URL('../../', import.meta.url).pathname;
const { values: { only = '.', photos, pair, list, settings, public: publicDir = join(root, 'public') }, positionals: [out] } = parseArgs({
  options: { only: { type: 'string' }, photos: { type: 'string' }, pair: { type: 'string' }, public: { type: 'string' }, list: { type: 'string' }, settings: { type: 'string' } }, allowPositionals: true,
});
if (!out) throw new Error('출력 폴더를 주세요.');
mkdirSync(out, { recursive: true });
const W = 960, H = 600, LIGHTS = [['day', '한낮'], ['dusk', '노을'], ['night', '밤']];
const label = (text, width = W) => Buffer.from(`<svg width="${width}" height="26"><rect width="${width}" height="26" fill="#000a"/><text x="8" y="18" font-size="16" font-family="Apple SD Gothic Neo" fill="#fff">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`);
const tag = async (input, text) => sharp(input).resize(W, H, { fit: 'cover' }).composite([{ input: label(text), top: 0, left: 0 }]).jpeg({ quality: 90 }).toBuffer();
const sheet = (tiles, columns, file, width = W, height = H) => sharp({ create: { width: width * columns, height: height * Math.ceil(tiles.length / columns), channels: 3, background: '#111' } })
  .composite(tiles.map((input, i) => ({ input, left: i % columns * width, top: Math.floor(i / columns) * height }))).jpeg({ quality: 86 }).toFile(file);

if (pair) {
  for (const file of readdirSync(out).filter(name => name.endsWith('.jpg') && !name.startsWith('pair-') && existsSync(join(pair, name)))) {
    const sides = await Promise.all([[join(pair, file), '이전'], [join(out, file), '이후']].map(async ([path, text]) => {
      const { width, height } = await sharp(path).metadata(), half = Math.round(width / 2);
      return { input: await sharp(path).resize(half).composite([{ input: label(text, half), top: 0, left: 0 }]).toBuffer(), half, height: Math.round(height / 2) };
    }));
    await sheet(sides.map(side => side.input), 2, join(out, 'pair-' + file), sides[0].half, sides[0].height);
  }
  process.exit(0);
}

const listed = join(root, 'game-map/geodata/closeups');
const closeupItems = readdirSync(listed).filter(file => file.endsWith('.json')).sort().flatMap(file => JSON.parse(readFileSync(join(listed, file), 'utf8')));

/** A landmark list entry (EDITOR-PLAN 1.5) as a closeup item: its own numbers first, then the same id or name in geodata/closeups, then the
 *  references.json lines of the list's folder that carry a camera become the comparison photographs. */
function fromList(file) {
  const entries = JSON.parse(readFileSync(file, 'utf8')), folder = dirname(file);
  const references = existsSync(join(folder, 'references.json')) ? JSON.parse(readFileSync(join(folder, 'references.json'), 'utf8')) : [];
  return entries.map(entry => {
    const known = closeupItems.find(item => item.id === entry.id || item.name === entry.name) ?? {};
    const own = references.filter(ref => ref.landmark === entry.id && ref.file && ref.camera).map(ref => {
      const path = isAbsolute(ref.file) ? ref.file : join(photos ?? folder, ref.file), { bearing, away, middleAway, eye, aim, fov, target } = ref.camera;
      return { file: path, credit: ref.credit ?? ref.title ?? '', bearing, away, middleAway, eye, aim, fov, target };
    });
    const { names, keys, listedFrom, today, needs, class: kindClass, ...rest } = entry;
    return { height: 20, front: 0, reach: 20, door: 3, region: entry.zone, city: 'seoul', ...known, ...rest, photos: own.length ? own : known.photos ?? [] };
  });
}
const items = (list ? fromList(list) : closeupItems).filter(item => new RegExp(only).test(item.id));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.gz': 'application/gzip' };
const server = createServer((request, response) => {
  if (request.url.startsWith('/api/me/')) return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  // The published building settings (EDITOR-PLAN 1.15): the local settings folder stands in for /api/map/buildings/<city>/…
  const settled = settings && /^\/api\/map\/buildings\/[a-z]+\/(.+)$/.exec(request.url.split('?')[0]);
  const file = settled ? join(settings, normalize(decodeURIComponent(settled[1]))) : join(publicDir, normalize(decodeURIComponent(request.url.split('?')[0])));
  if (settled && !file.startsWith(join(settings, '/')) || !settled && !file.startsWith(join(publicDir, '/'))) return response.writeHead(403).end();
  try { const { size } = statSync(file); response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size }); createReadStream(file).pipe(response); } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
await takeSlot();
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const quit = code => browser.close().catch(() => {}).finally(() => { server.close(); process.exit(code); });
process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143));
const failures = [], result = [];
const rad = degrees => degrees * Math.PI / 180;
const hide = '.bar,.trail-panel,.tools,.modes,.stage-title,.stage-note,.real-marker,.render-measure,.overlay,.landmark-marker,[data-landmark]{display:none!important} main{display:block!important} .stage{position:fixed!important;inset:0!important;height:auto!important;min-height:0!important}';

/** Six cameras around a building: [name, bearing from north, distance, eye height, aim height]. `front` is the bearing the front faces;
 *  `near` and `doorAway` override the near distance and the door camera's distance. `doorBearing` frames an off-centre entrance. */
function cameras({ height, front, reach = 20, door = 3, near: nearest, middleAway, doorAway, doorBearing = front + 8 }) {
  const near = nearest ?? Math.max(24, reach + height * .9);
  return [
    ['정면 근접', front, near, 1.6, height * .42],
    ['정면 중거리', front, middleAway ?? near * 2.1, 9, height * .45],
    ['왼쪽 모서리', front - 42, near * 1.15, 1.6, height * .4],
    ['오른쪽 모서리', front + 42, near * 1.15, 1.6, height * .4],
    ['높은 사선', front + 20, near * 1.7, height + 22, height * .3],
    ['출입구', doorBearing, doorAway ?? Math.max(9, reach * .35 + 6), 1.6, door],
  ];
}

async function open(item, light) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', error => failures.push(`${item.id} ${light} 페이지 오류 ${error.message}`));
  // A part of a tile that cannot be built is left out with console.error (tile-world.js): a model that throws counts as a failure too.
  page.on('console', message => { if ((message.type() === 'error' && !/Failed to load resource/.test(message.text())) || (message.type() !== 'log' && /webgl|GL_|shader|INVALID_|context lost/i.test(message.text()))) failures.push(`${item.id} ${light} ${message.text().slice(0, 160)}`); });
  const query = new URLSearchParams({ city: item.city ?? 'seoul', view: '3d', measure: 1, light, spot: `${item.lat},${item.lon}`, name: 'x', still: 1 });
  await page.goto(`http://127.0.0.1:${server.address().port}/game-map/index.html?${query}`);
  await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 180000 }).catch(async error => { await page.close(); throw error; });
  await page.addStyleTag({ content: hide });
  await page.waitForTimeout(3000);
  // The map opens before every tile and landmark model is built; a camera set earlier finds no subject to stand before.
  for (let i = 0, settled = 0; i < 80 && settled < 3; i++) {
    const { tiles, built } = await page.evaluate(() => window.__view());
    settled = tiles === undefined || built >= tiles ? settled + 1 : 0;
    if (settled < 3) await page.waitForTimeout(750);
  }
  const at = await page.evaluate(([lat, lon]) => window.__point(lat, lon), [item.lat, item.lon]);
  if (item.ground != null) at[1] = item.ground;
  return { page, at };
}

/** Where the camera stands: eye height above the ground under the camera (a pedestrian's 1.6 m stays 1.6 m on a slope), not inside
 *  or under anything, and with an open line to the target. The bearing turns by 10° steps and the distance shortens or grows until
 *  both hold. `clear` is how near the target the first thing on the line may be (the subject itself). Returns null when no place works. */
async function place(page, at, [, bearing, away, eye, aim], clear, standOn) {
  const target = [at[0], at[1] + aim, at[2]];
  for (const turn of [0, 10, -10, 20, -20, 30, -30]) for (const scale of [1, .8, 1.25, .65, 1.5]) {
    const b = rad(bearing + turn), x = at[0] + Math.sin(b) * away * scale, z = at[2] - Math.cos(b) * away * scale;
    const spot = await page.evaluate(([x, z, eye, target, clear, level]) => {
      // A subject on a terrace (standOn: 'subject') is seen from its own level; the ground below its edge would look at its underside.
      const floor = window.__ground(x, z);
      if (level != null && floor > level + .3) return null;
      const y = (level ?? floor) + eye, from = [x, y, z];
      // Something right above the eye: the camera is inside a building or under a roof.
      const over = window.__blocked([x, y + 80, z], from);
      if (over && over.away < 79.5) return null;
      const hit = window.__blocked(from, target);
      return hit && hit.away < hit.of - clear ? null : from;
    }, [x, z, eye, target, clear, standOn === 'subject' ? at[1] : null]);
    if (spot) return { eye: spot, target, moved: turn !== 0 || scale !== 1 };
  }
  return null;
}

async function shoot(page, at, shot, { raw = false, fov, clear = 8, standOn } = {}) {
  const found = await place(page, at, shot, clear, standOn);
  if (!found) return null;
  const { eye, target, moved } = found, offset = eye.map((value, axis) => value - target[axis]);
  await page.evaluate(([state, angle]) => { window.__fov(angle); window.__post(true); window.__restore(state); }, [{ close: true, target, offset, zoom: 1 }, fov ?? null]);
  await page.waitForTimeout(4000);
  // A moved camera may bring tiles that are still being built (a landmark's model comes in a later step). Wait until every tile is built.
  for (let i = 0, settled = 0; i < 40 && settled < 2; i++) {
    const { tiles, built } = await page.evaluate(() => window.__view());
    settled = tiles === undefined || built >= tiles ? settled + 1 : 0;
    if (settled < 2) await page.waitForTimeout(750);
  }
  // The map's camera may not take the asked place. Drawn nearer along the same sight line (its distance limit) the picture still
  // frames the subject; another aim or another bearing does not count.
  const seen = await page.evaluate(() => window.__view());
  const way = (from, to) => { const d = from.map((v, i) => v - to[i]), l = Math.hypot(...d); return d.map(v => v / l); };
  const aimOff = Math.hypot(...seen.target.map((v, i) => v - target[i]));
  const turn = Math.acos(Math.min(1, way(seen.position, seen.target).reduce((sum, v, i) => sum + v * way(eye, target)[i], 0))) * 180 / Math.PI;
  if (aimOff > 3 || turn > 3) return { failed: `카메라가 정한 방향에 서지 않음(겨눈 점 ${Math.round(aimOff)}m, 방향 ${Math.round(turn)}° 어긋남)` };
  if (raw) await page.evaluate(() => window.__post(false));
  if (raw) await page.waitForTimeout(600);
  const picture = await page.screenshot();
  if (raw) await page.evaluate(() => window.__post(true));
  return { picture, moved };
}

/** A picture with its label, or a black tile saying the view is blocked (counted as a failure). */
async function frame(result, label, item, failing) {
  if (result?.picture) return tag(result.picture, label + (result.moved ? ' · 자리 옮김' : ''));
  if (result?.failed) {
    failing.push(`${item.id} ${label} ${result.failed}`);
    return tag(await sharp({ create: { width: W, height: H, channels: 3, background: '#300' } }).png().toBuffer(), label + ' · ' + result.failed);
  }
  failing.push(`${item.id} ${label} 가림`);
  return tag(await sharp({ create: { width: W, height: H, channels: 3, background: '#300' } }).png().toBuffer(), label + ' · 가려서 설 자리 없음');
}

try {
  for (const item of items) {
    const tiles = [], pages = [], shots = cameras(item);
    // A place whose page never shows its landmark counts as a failure and the next place goes on.
    try { for (const [light] of LIGHTS) pages.push(await open(item, light)); } catch (error) {
      failures.push(`${item.id} 지도를 열지 못함 ${String(error.message).split('\n')[0]}`);
      for (const { page } of pages) await page.close().catch(() => {});
      continue;
    }
    for (const shot of shots) {
      // Looking down, the sight line to an eave is longer than its plan radius.
      const clear = (shot[0] === '높은 사선' ? item.highClear : undefined) ?? item.clear ?? Math.max(8, item.reach ?? 20);
      for (const [index, { page, at }] of pages.entries()) tiles.push(await frame(await shoot(page, at, shot, { clear, standOn: item.standOn }), `${item.name} · ${shot[0]} · ${LIGHTS[index][1]}`, item, failures));
      tiles.push(await frame(await shoot(pages[0].page, pages[0].at, shot, { raw: true, clear, standOn: item.standOn }), `${item.name} · ${shot[0]} · 후처리 끔`, item, failures));
    }
    await sheet(tiles, 4, join(out, item.id + '.jpg'));
    const made = [];
    // The photograph and the map from the same bearing with the same field of view, near and in the middle distance.
    for (const [n, photo] of (item.photos ?? []).entries()) {
      const file = isAbsolute(photo.file) ? photo.file : photos && join(photos, photo.file);
      if (!file || !existsSync(file)) { failures.push(`${item.id} 사진 없음 ${photo.file}`); continue; }
      const row = [];
      // A photograph framed off the subject's point aims at its own `target` [lat, lon] (the middle of the picture on the ground).
      const aimAt = async (page, at) => photo.target ? page.evaluate(([lat, lon]) => window.__point(lat, lon), photo.target) : at;
      for (const [name, distance] of [['같은 화각 근접', photo.away], ['같은 방향 중거리', photo.middleAway ?? photo.away * 2.2]]) {
        row.push(await tag(file, `${item.name} · 실물 ${photo.credit ?? photo.file}`));
        for (const [index, { page, at }] of pages.entries())
          row.push(await frame(await shoot(page, await aimAt(page, at), [name, photo.bearing, distance, photo.eye ?? 1.6, photo.aim ?? item.height * .4], { fov: photo.fov, clear: photo.clear ?? item.clear ?? Math.max(8, item.reach ?? 20), standOn: photo.standOn ?? item.standOn }), `${item.name} · ${name} · ${LIGHTS[index][1]}`, item, failures));
      }
      await sheet(row, 4, join(out, `${item.id}-photo-${n}.jpg`));
      made.push(`${item.id}-photo-${n}.jpg`);
    }
    for (const { page } of pages) await page.close();
    result.push({ id: item.id, name: item.name, sheet: item.id + '.jpg', photos: made, views: shots.length * 4 });
    console.log(item.id, '찍음', made.length, '대조');
  }
} finally {
  writeFileSync(join(out, 'result.json'), JSON.stringify({ items: result, failures }, null, 1));
  await browser.close();
  server.close();
}
if (failures.length) { console.error('실패:', ...failures.slice(0, 30)); process.exit(1); }
console.log('페이지·WebGL 오류 없음', items.length, '곳', out);
