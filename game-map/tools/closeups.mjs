// 정본: [근접 18구도 검수](../../design/GRAPHICS-RENDERING-CANON.md#근접-18구도-검수)
// node game-map/tools/closeups.mjs <출력 폴더> [--only <id 정규식>] [--photos <사진 폴더>] [--public <다른 판본의 public 폴더>]
//   geodata/closeups/<구역>.json의 건물마다 여섯 구도(정면 근접·정면 중거리·왼쪽 모서리·오른쪽 모서리·높은 사선·출입구)를 한낮·노을·밤에 찍고,
//   한낮은 후처리를 끈 화면도 찍는다(24장, <id>.jpg). 사진이 있으면 같은 화각·같은 방향의 실물 대조 시트를 만든다(<id>-photo-<n>.jpg).
//   페이지 오류나 WebGL 오류가 하나라도 나면 종료 코드 1이다. 결과 표는 <출력>/result.json.
// node game-map/tools/closeups.mjs <출력 폴더> --pair <이전 출력 폴더>
//   같은 이름의 시트를 이전·이후로 나란히 붙인다(pair-<이름>.jpg).
// 지도를 먼저 만든다: npm run -s build:map. 이전 판본은 저장소 밖 새 폴더에서 그 판본으로 build:map 한 public을 --public으로 준다.
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const root = new URL('../../', import.meta.url).pathname;
const { values: { only = '.', photos, pair, public: publicDir = join(root, 'public') }, positionals: [out] } = parseArgs({
  options: { only: { type: 'string' }, photos: { type: 'string' }, pair: { type: 'string' }, public: { type: 'string' } }, allowPositionals: true,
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
const items = readdirSync(listed).filter(file => file.endsWith('.json')).sort().flatMap(file => JSON.parse(readFileSync(join(listed, file), 'utf8'))).filter(item => new RegExp(only).test(item.id));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.gz': 'application/gzip' };
const server = createServer((request, response) => {
  if (request.url.startsWith('/api/me/')) return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const file = join(publicDir, normalize(decodeURIComponent(request.url.split('?')[0])));
  try { const { size } = statSync(file); response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size }); createReadStream(file).pipe(response); } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const quit = code => browser.close().catch(() => {}).finally(() => { server.close(); process.exit(code); });
process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143));
const failures = [], result = [];
const rad = degrees => degrees * Math.PI / 180;
const hide = '.bar,.trail-panel,.tools,.modes,.stage-title,.stage-note,.real-marker,.render-measure,.overlay,.landmark-marker,[data-landmark]{display:none!important} main{display:block!important} .stage{position:fixed!important;inset:0!important;height:auto!important;min-height:0!important}';

/** Six cameras around a building: [name, bearing from north, distance, eye height, aim height]. `front` is the bearing the front faces;
 *  `near` and `doorAway` override the near distance and the door camera's distance. */
function cameras({ height, front, reach = 20, door = 3, near: nearest, doorAway }) {
  const near = nearest ?? Math.max(24, reach + height * .9);
  return [
    ['정면 근접', front, near, 1.6, height * .42],
    ['정면 중거리', front, near * 2.1, 9, height * .45],
    ['왼쪽 모서리', front - 42, near * 1.15, 1.6, height * .4],
    ['오른쪽 모서리', front + 42, near * 1.15, 1.6, height * .4],
    ['높은 사선', front + 20, near * 1.7, height + 22, height * .3],
    ['출입구', front + 8, doorAway ?? Math.max(9, reach * .35 + 6), 1.6, door],
  ];
}

async function open(item, light) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', error => failures.push(`${item.id} ${light} 페이지 오류 ${error.message}`));
  page.on('console', message => { if (message.type() !== 'log' && /webgl|GL_|shader|INVALID_|context lost/i.test(message.text())) failures.push(`${item.id} ${light} ${message.text().slice(0, 160)}`); });
  const query = new URLSearchParams({ city: item.city ?? 'seoul', view: '3d', measure: 1, light, spot: `${item.lat},${item.lon}`, name: 'x', still: 1 });
  await page.goto(`http://127.0.0.1:${server.address().port}/game-map/index.html?${query}`);
  await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 180000 });
  await page.addStyleTag({ content: hide });
  await page.waitForTimeout(3000);
  const at = await page.evaluate(([lat, lon]) => window.__point(lat, lon), [item.lat, item.lon]);
  if (item.ground != null) at[1] = item.ground;
  return { page, at };
}

async function shoot(page, at, [, bearing, away, eye, aim], { raw = false, fov } = {}) {
  const target = [at[0], at[1] + aim, at[2]], offset = [Math.sin(rad(bearing)) * away, at[1] + eye - target[1], -Math.cos(rad(bearing)) * away];
  await page.evaluate(([state, angle]) => { window.__fov(angle); window.__post(true); window.__restore(state); }, [{ close: true, target, offset, zoom: 1 }, fov ?? null]);
  await page.waitForTimeout(4000);
  if (raw) await page.evaluate(() => window.__post(false));
  if (raw) await page.waitForTimeout(600);
  const picture = await page.screenshot();
  if (raw) await page.evaluate(() => window.__post(true));
  return picture;
}

try {
  for (const item of items) {
    const tiles = [], pages = [], shots = cameras(item);
    for (const [light] of LIGHTS) pages.push(await open(item, light));
    for (const shot of shots) {
      for (const [index, { page, at }] of pages.entries()) tiles.push(await tag(await shoot(page, at, shot), `${item.name} · ${shot[0]} · ${LIGHTS[index][1]}`));
      tiles.push(await tag(await shoot(pages[0].page, pages[0].at, shot, { raw: true }), `${item.name} · ${shot[0]} · 후처리 끔`));
    }
    await sheet(tiles, 4, join(out, item.id + '.jpg'));
    const made = [];
    // The photograph and the map from the same bearing with the same field of view, near and in the middle distance.
    for (const [n, photo] of (item.photos ?? []).entries()) {
      const file = photos && join(photos, photo.file);
      if (!file || !existsSync(file)) { failures.push(`${item.id} 사진 없음 ${photo.file}`); continue; }
      const row = [];
      for (const [name, scale] of [['같은 화각 근접', 1], ['같은 방향 중거리', 2.2]]) {
        row.push(await tag(file, `${item.name} · 실물 ${photo.credit ?? photo.file}`));
        for (const [index, { page, at }] of pages.entries())
          row.push(await tag(await shoot(page, at, [name, photo.bearing, photo.away * scale, photo.eye ?? 1.6, photo.aim ?? item.height * .4], { fov: photo.fov }), `${item.name} · ${name} · ${LIGHTS[index][1]}`));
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
console.log('WebGL 오류 없음', items.length, '곳', out);
