// 청량리: run이 만든 조각과 shape가 낸 설정을 지금 지도 위에 얹어 열고, 설정이 그려진 건물 수를 세고, 정한 자리를 낮과 해 질 녘에 찍어 시트 한 장으로 모은다.
//   node tools/factory/mapuse/cheongnyangni-shots.mjs <출력 폴더>   (사전: npm run -s build:map)
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { clockFor } from '../../../src/sun-path.js';
import { takeSlot } from '../../capture-slot.mjs';

const [out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const served = new URL('../../../../public', import.meta.url).pathname;
const F = '/Users/sokol/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/';
const area = F + 'run/tiles/cheongnyangni/public/tiles', shapeDir = F + 'shape/';
const tilesUrl = '/game-map/cities/seoul/tiles/', settingsUrl = '/game-map/cities/seoul/buildings/';
const own = JSON.parse(readFileSync(join(served, 'game-map/cities/seoul/tiles/index.json'))), more = JSON.parse(readFileSync(join(area, 'index.json')));
const merged = Buffer.from(JSON.stringify({ ...own, tiles: { ...own.tiles, ...more.tiles } }));
// 설정: 지도 자료와 함께 실린 남산 설정에 shape의 청량리 설정(조각 25개)을 더한다. 파일 이름의 해시는 풀린 내용의 SHA-256 앞 12자.
const current = JSON.parse(readFileSync(join(served, 'game-map/cities/seoul/buildings/current.json'))), shaped = {};
for (const id of Object.keys(more.tiles)) {
  const file = shapeDir + id + '.json.gz';
  if (existsSync(file)) { const hash = createHash('sha256').update(gunzipSync(readFileSync(file))).digest('hex').slice(0, 12); shaped[`${id}-${hash}`] = file; current.tiles[id] = hash; }
}
const currentBody = Buffer.from(JSON.stringify(current));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
const send = (response, file) => { const { size } = statSync(file); response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size }); createReadStream(file).pipe(response); };
const server = createServer((request, response) => {
  const path = decodeURIComponent(request.url.split('?')[0]);
  if (request.url.startsWith('/api/')) return response.writeHead(404).end();
  if (path === tilesUrl + 'index.json') return response.writeHead(200, { 'Content-Type': 'application/json' }).end(merged);
  if (path === settingsUrl + 'current.json') return response.writeHead(200, { 'Content-Type': 'application/json' }).end(currentBody);
  try {
    if (path.startsWith(settingsUrl + 'tiles/')) {
      const name = path.slice((settingsUrl + 'tiles/').length).replace(/\.json\.gz$/, '');
      if (shaped[name]) return send(response, shaped[name]);
    }
    const sub = path.slice(tilesUrl.length), id = sub.split('/')[0];
    if (path.startsWith(tilesUrl) && more.tiles[id] && !own.tiles[id]) return send(response, join(area, normalize(sub)));
    send(response, join(served, normalize(path)));
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
await takeSlot();
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const quit = code => browser.close().catch(() => {}).finally(() => { server.close(); process.exit(code); });
process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143));

// [이름, 위도, 경도, 방위(바라보는 쪽이 아니라 카메라가 선 쪽), 거리, 눈높이, 겨누는 높이]
const SHOTS = [
  ['역 앞 사선', 37.5792, 127.0494, 200, 230, 130, 12],
  ['시장 골목 눈높이', 37.5800, 127.0405, 90, 40, 1.7, 5],
  ['SKY-L65 전체', 37.5799, 127.0466, 215, 560, 110, 80],
  ['평화의전당 정면', 37.5987, 127.0528, 180, 80, 4, 12],
  ['주택가 눈높이', 37.5905, 127.0585, 0, 38, 1.7, 5],
  ['동대문 경계 위에서', 37.5800, 127.0399, 270, 360, 260, 0],
];
const rad = degrees => degrees * Math.PI / 180;
const hide = '.bar,.trail-panel,.tools,.modes,.stage-title,.stage-note,.real-marker,.render-measure,.overlay,.landmark-marker,[data-landmark]{display:none!important} main{display:block!important} .stage{position:fixed!important;inset:0!important;height:auto!important;min-height:0!important}';
const failures = [], tiles = [], report = { shots: [], use: null, region: null };
const label = (text, width = 900) => Buffer.from(`<svg width="${width}" height="26"><rect width="${width}" height="26" fill="#000a"/><text x="8" y="18" font-size="16" font-family="Apple SD Gothic Neo" fill="#fff">${text.replace(/&/g, '&amp;')}</text></svg>`);

async function open(light, first) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 750 } });
  page.on('pageerror', error => failures.push(`${light} 페이지 오류 ${error.message.slice(0, 160)}`));
  page.on('console', message => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) failures.push(`${light} 콘솔 오류 ${message.text().slice(0, 160)}`); });
  const query = new URLSearchParams({ city: 'seoul', view: '3d', measure: 1, light, spot: `${first[1]},${first[2]}`, name: 'x', still: 1 });
  await page.goto(`http://127.0.0.1:${server.address().port}/game-map/index.html?${query}`);
  await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 180000 });
  report.region ??= await page.locator('.panel-head h2').first().innerText().catch(() => null);
  await page.addStyleTag({ content: hide });
  await page.waitForTimeout(3000);
  await page.waitForFunction(() => { const v = window.__view?.(); return v && (v.tiles === undefined || v.built >= v.tiles); }, null, { timeout: 120000 }).catch(() => {});
  return page;
}

/** 카메라가 선 자리: 눈높이는 발밑 땅에서 재고, 지붕 밑이 아니며 대상까지 열려 있어야 한다. 방위를 10°씩 돌리고 거리를 바꿔 찾는다. */
async function place(page, at, [, , , bearing, away, eye, aim]) {
  const target = [at[0], at[1] + aim, at[2]];
  for (const turn of [0, 10, -10, 20, -20, 30, -30, 45, -45, 60, -60, 90, -90, 135, -135, 180]) for (const scale of [1, .8, 1.25, .65, 1.5]) {
    const b = rad(bearing + turn), x = at[0] + Math.sin(b) * away * scale, z = at[2] - Math.cos(b) * away * scale;
    const spot = await page.evaluate(([x, z, eye, target]) => {
      const y = window.__ground(x, z) + eye, from = [x, y, z];
      const over = window.__blocked([x, y + 80, z], from);
      if (over && over.away < 79.5) return null;
      // 눈높이에서 서는 자리는 사방 2.5m 안에 벽이 없는 길 한가운데여야 한다.
      if (eye < 5) for (let k = 0; k < 8; k++) {
        const to = [x + Math.sin(k * Math.PI / 4) * 2.5, y, z - Math.cos(k * Math.PI / 4) * 2.5], wall = window.__blocked(from, to);
        if (wall && wall.away < 2.5) return null;
      }
      const hit = window.__blocked(from, target);
      return hit && hit.away < hit.of - 10 ? null : from;
    }, [x, z, eye, target]);
    if (spot) return { eye: spot, target, moved: turn !== 0 || scale !== 1, turn, scale };
  }
  return null;
}

async function settle(page) {
  for (let i = 0, ok = 0; i < 30 && ok < 2; i++) {
    const { tiles: open, built } = await page.evaluate(() => window.__view());
    ok = open === undefined || built >= open ? ok + 1 : 0;
    if (ok < 2) await page.waitForTimeout(500);
  }
}
const clocks = { day: clockFor('day', 172), dusk: clockFor('dusk', 172) };
const seen = new Set();

try {
  const centers = JSON.parse(readFileSync(new URL('cheongnyangni-centers.json', import.meta.url)));
  let page;
  for (const [light, name] of [['day', '낮'], ['dusk', '해 질 녘']]) {
    page = await open(light, SHOTS[0]);
    await page.evaluate(clock => window.__clock(clock), clocks[light]);
    for (const shot of SHOTS) {
      const at = await page.evaluate(([lat, lon]) => window.__point(lat, lon), [shot[1], shot[2]]);
      await page.evaluate(([state]) => { window.__fov(null); window.__restore(state); }, [{ close: true, target: at, offset: [0, 60, 60], zoom: 1 }]);
      await page.waitForTimeout(1800); await settle(page);
      const found = await place(page, at, shot);
      if (!found) { failures.push(`${shot[0]} ${name} 가려서 설 자리 없음`); report.shots.push({ shot: shot[0], light, placed: false }); continue; }
      const offset = found.eye.map((value, axis) => value - found.target[axis]);
      await page.evaluate(([state]) => { window.__fov(null); window.__post(true); window.__restore(state); }, [{ close: true, target: found.target, offset, zoom: 1 }]);
      await page.waitForTimeout(1800); await settle(page);
      const view = await page.evaluate(() => window.__view());
      const aimOff = Math.hypot(...view.target.map((v, i) => v - found.target[i]));
      const eyeOff = Math.hypot(...view.position.map((v, i) => v - found.eye[i]));
      if (aimOff > 3 || eyeOff > 40) { failures.push(`${shot[0]} ${name} 카메라가 정한 자리에 서지 않음(겨눈 점 ${Math.round(aimOff)}m, 눈 ${Math.round(eyeOff)}m 어긋남)`); report.shots.push({ shot: shot[0], light, placed: false, aimOff: Math.round(aimOff), eyeOff: Math.round(eyeOff) }); continue; }
      const picture = await page.screenshot(), digest = createHash('sha256').update(picture).digest('hex').slice(0, 12);
      if (seen.has(digest)) { failures.push(`${shot[0]} ${name} 앞 그림과 같은 그림`); report.shots.push({ shot: shot[0], light, placed: false, same: digest }); continue; }
      seen.add(digest);
      await sharp(picture).toFile(join(out, `${shot[0].replace(/ /g, '-')}-${light}.png`));
      tiles.push(await sharp(picture).resize(900, 562, { fit: 'cover' }).composite([{ input: label(`${shot[0]} · ${name}${found.moved ? ' · 자리 옮김' : ''}`) }]).jpeg({ quality: 88 }).toBuffer());
      report.shots.push({ shot: shot[0], light, placed: true, moved: found.moved, eye: found.eye.map(v => +v.toFixed(1)), sha: digest });
    }
    if (tiles.length) await sharp({ create: { width: 900 * 3, height: 562 * Math.ceil(tiles.length / 3), channels: 3, background: '#111' } })
      .composite(tiles.map((input, i) => ({ input, left: i % 3 * 900, top: Math.floor(i / 3) * 562 }))).jpeg({ quality: 86 }).toFile(join(out, 'sheet.jpg'));
    writeFileSync(join(out, 'result.json'), JSON.stringify({ ...report, failures }, null, 1));
    if (light === 'dusk') break;
    await page.close();
  }
  // 촬영 뒤에 센다: 25개 조각을 하나씩 위에서 열어 설정이 그려진 건물을 센다.
  for (const [, [lat, lon]] of Object.entries(centers)) {
    const at = await page.evaluate(([lat, lon]) => window.__point(lat, lon), [lat, lon]);
    await page.evaluate(([state]) => window.__restore(state), [{ close: false, target: [at[0], at[1], at[2]], offset: [0, 700, 500], zoom: 1 }]);
    await page.waitForTimeout(1500); await settle(page);
  }
  const rows = await page.evaluate(() => window.__buildings());
  const mine = rows.filter(row => /^-[3-7]_-[3-7]$/.test(row.tile)), by = {};
  for (const row of mine) { const k = `${row.kind}${row.settings ? '+설정' : '-설정없음'}${row.fallback ? '+fallback:' + row.fallback : ''}`; by[k] = (by[k] ?? 0) + 1; }
  report.use = { tilesSeen: [...new Set(mine.map(row => row.tile))].length, buildings: mine.length, by };
  report.failures = failures;
  writeFileSync(join(out, 'result.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report));
} catch (error) { console.error(error); quit(1); }
quit(failures.length ? 1 : 0);
