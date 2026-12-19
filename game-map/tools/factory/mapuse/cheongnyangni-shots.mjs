// 청량리: run이 만든 조각과 shape가 낸 설정을 지금 지도 위에 얹어 열고, 설정이 그려진 건물 수를 세고, 정한 자리를 낮과 해 질 녘에 찍어 시트 한 장으로 모은다.
//   node tools/factory/mapuse/cheongnyangni-shots.mjs <출력 폴더>   (사전: npm run -s build:map)
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { clockFor } from '../../../src/sun-path.js';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';
import { takeSlot } from '../../capture-slot.mjs';

const [out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const served = new URL('../../../../public', import.meta.url).pathname;
const F = (process.env.LQ_FACTORY_CACHE ?? new URL('../../../.terrain-cache', import.meta.url).pathname) + '/seoul/factory/';
const area = F + 'run/tiles/cheongnyangni/public/tiles', shapeDir = F + 'shape/';
const tilesUrl = '/game-map/cities/seoul/tiles/', settingsUrl = '/game-map/cities/seoul/buildings/';
const own = JSON.parse(readFileSync(join(served, 'game-map/cities/seoul/tiles/index.json'))), more = JSON.parse(readFileSync(join(area, 'index.json')));
const merged = Buffer.from(JSON.stringify({ ...own, tiles: { ...own.tiles, ...more.tiles } }));
// 설정: 지도 자료와 함께 실린 남산 설정에 shape의 청량리 설정(조각 25개)을 더한다. 파일 이름의 해시는 풀린 내용의 SHA-256 앞 12자.
const currentFile = join(served, 'game-map/cities/seoul/buildings/current.json'), current = existsSync(currentFile) ? JSON.parse(readFileSync(currentFile)) : { v: 1, city: 'seoul', revision: 0, tiles: {} }, shaped = {};
for (const id of Object.keys(more.tiles)) {
  const file = shapeDir + id + '.json.gz';
  if (process.env.SHAPES !== '0' && existsSync(file)) { const hash = createHash('sha256').update(gunzipSync(readFileSync(file))).digest('hex').slice(0, 12); shaped[`${id}-${hash}`] = file; current.tiles[id] = hash; }
}
// PARTS=1: 부품 모형 시험. -7_-3 조각의 설정에서 층수 4 이상인 건물 하나에 parts:<해시>를 달고, 그 모형 파일을 메모리에서 내준다.
const memory = new Map();
const testKeys = [];
if (process.env.PARTS === '1') {
  const id = '-7_-3', file = shapeDir + id + '.json.gz';
  const tile = JSON.parse(gunzipSync(readFileSync(file)));
  const layers = Object.fromEntries(tileLayers.map(n => [n, JSON.parse(gunzipSync(readFileSync(`${area}/${id}/${n}-${more.tiles[id].layers[n][0].slice(0, 12)}.json.gz`)))]));
  const own = new Set(tileScene(more, id, layers).structures.buildings.filter(b => (b.ring?.length ?? 0) >= 5).map(b => b.sourceId));
  const key = Object.keys(tile.buildings).find(k => own.has(k) && (tile.buildings[k].facts?.floors ?? 0) >= 4);
  const model = { v: 1, name: '시험 모형', facing: 0, ops: [{ op: 'wall', ring: { outline: 0 }, y0: 0, y1: 24, finish: 'stucco', color: '#b9b2a0' }, { op: 'bevel', size: [8, 3, 8], at: [0, 25.5, 0], color: '#6b6f72' }] };
  const modelText = JSON.stringify(model), modelHash = createHash('sha256').update(modelText).digest('hex').slice(0, 12);
  tile.buildings[key] = { ...tile.buildings[key], model: { id: 'parts:' + modelHash } };
  const body = JSON.stringify(tile), hash = createHash('sha256').update(body).digest('hex').slice(0, 12);
  memory.set(settingsUrl + `tiles/${id}-${hash}.json.gz`, gzipSync(body));
  memory.set(settingsUrl + `models/${modelHash}.json.gz`, gzipSync(modelText));
  current.tiles[id] = hash;
  testKeys.push(key);
}
// PEACE=<모형 JSON 경로>: 평화의전당 전용 모형을 부품 모형으로 올린다(건물키 gis_buildings/11230000232350, 조각 -6_-5).
if (process.env.PEACE) {
  const id = '-6_-5', key = 'gis_buildings/11230000232350', tile = JSON.parse(gunzipSync(readFileSync(shapeDir + id + '.json.gz')));
  const modelText = readFileSync(process.env.PEACE, 'utf8'), modelHash = createHash('sha256').update(modelText).digest('hex').slice(0, 12);
  tile.buildings[key] = { ...(tile.buildings[key] ?? { v: 1 }), model: { id: 'parts:' + modelHash } };
  const body = JSON.stringify(tile), hash = createHash('sha256').update(body).digest('hex').slice(0, 12);
  memory.set(settingsUrl + `tiles/${id}-${hash}.json.gz`, gzipSync(body));
  memory.set(settingsUrl + `models/${modelHash}.json.gz`, gzipSync(modelText));
  current.tiles[id] = hash;
  testKeys.push(key);
}
const currentBody = Buffer.from(JSON.stringify(current));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
const send = (response, file) => { const { size } = statSync(file); response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size }); createReadStream(file).pipe(response); };
const server = createServer((request, response) => {
  const path = decodeURIComponent(request.url.split('?')[0]);
  if (request.url.startsWith('/api/')) return response.writeHead(404).end();
  if (path === tilesUrl + 'index.json') return response.writeHead(200, { 'Content-Type': 'application/json' }).end(merged);
  if (memory.has(path)) return response.writeHead(200, { 'Content-Type': 'application/gzip' }).end(memory.get(path));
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
const ALL_SHOTS = [
  ['역 앞 사선', 37.5792, 127.0494, 200, 230, 130, 12],
  ['시장 골목 눈높이', 37.5800, 127.0405, 90, 40, 1.7, 5, 30],
  ['SKY-L65 전체', 37.5799, 127.0466, 215, 560, 110, 80, 10, 'sky'],
  ['평화의전당 정면', 37.598659, 127.05278, 172.5, 100, 6, 18, 40],
  ['주택가 눈높이', 37.5905, 127.0585, 0, 38, 1.7, 5, 10, 'home'],
  ['동대문 경계 위에서', 37.5800, 127.0399, 270, 360, 260, 0],
];
const SHOTS = process.env.ONLY ? process.env.ONLY.split(',').map(name => ALL_SHOTS.find(shot => shot[0] === name)).filter(Boolean) : ALL_SHOTS;
const LIGHTS = (process.env.LIGHTS ?? 'day,dusk').split(','), COUNT = process.env.COUNT !== '0';
// 어느 판으로 찍었는지: 조각 목록의 판과 쓴 설정 파일들의 해시.
const version = `조각 ${more.revision.slice(0, 12)} · 설정 ${createHash('sha256').update(Object.entries(current.tiles).filter(([id]) => more.tiles[id]).map(([id, hash]) => id + hash).sort().join()).digest('hex').slice(0, 12)}`;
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
async function place(page, at, shot, wallClear = 2.5) {
  const [, , , bearing, away, eye, aim, clear = 10] = shot, target = [at[0], at[1] + aim, at[2]];
  for (const turn of [0, 10, -10, 20, -20, 30, -30, 45, -45, 60, -60, 90, -90, 135, -135, 180]) for (const scale of [1, .8, 1.25, .65, 1.5]) {
    const b = rad(bearing + turn), x = at[0] + Math.sin(b) * away * scale, z = at[2] - Math.cos(b) * away * scale;
    const spot = await page.evaluate(([x, z, eye, target, clear, wallClear]) => {
      const y = window.__ground(x, z) + eye, from = [x, y, z];
      const over = window.__blocked([x, y + 80, z], from);
      if (over && over.away < 79.5) return null;
      // 눈높이에서 서는 자리는 사방 2.5m 안에 벽이 없는 길 한가운데여야 한다.
      if (eye < 5) for (let k = 0; k < 8; k++) {
        const to = [x + Math.sin(k * Math.PI / 4) * wallClear, y, z - Math.cos(k * Math.PI / 4) * wallClear], wall = window.__blocked(from, to);
        if (wall && wall.away < wallClear) return null;
      }
      const hit = window.__blocked(from, target);
      return hit && hit.away < hit.of - clear ? null : from;
    }, [x, z, eye, target, clear, wallClear]);
    if (spot) return { eye: spot, target, moved: turn !== 0 || scale !== 1, turn, scale };
  }
  return null;
}

/** 도로면 안의 점만 후보로 한다. 원래 방위에서 70° 안이고 원래 거리에 가까운 순서로 열린 자리를 찾는다. */
async function placeOnRoad(page, at, shot) {
  const [, , , bearing, away, eye, aim, clear = 10, roads] = shot, file = F + `mapuse/roads-${roads}.latlon.json`;
  if (!existsSync(file)) return null;
  const target = [at[0], at[1] + aim, at[2]], latlons = JSON.parse(readFileSync(file));
  return page.evaluate(([latlons, at, target, bearing, away, eye, clear]) => {
    const rad = d => d * Math.PI / 180, list = [];
    for (const [lat, lon] of latlons) {
      const [x, , z] = window.__point(lat, lon), dx = x - at[0], dz = z - at[2], distance = Math.hypot(dx, dz);
      if (distance < away * .4 || distance > away * 1.8) continue;
      const compass = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360, off = Math.abs(((compass - bearing + 540) % 360) - 180);
      if (off <= 70) list.push({ x, z, score: Math.abs(distance - away) / away + off / 70 });
    }
    list.sort((a, b) => a.score - b.score);
    for (const { x, z } of list.slice(0, 120)) {
      const y = window.__ground(x, z) + eye, from = [x, y, z], over = window.__blocked([x, y + 80, z], from);
      if (over && over.away < 79.5) continue;
      const hit = window.__blocked(from, target);
      if (hit && hit.away < hit.of - clear) continue;
      return { eye: from, target, moved: true };
    }
    return null;
  }, [latlons, at, target, bearing, away, eye, clear]);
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

/** 앞 그림(report-material/cheongnyangni/새마감1차-<이름>.png)이 있으면 왼쪽에 앞, 오른쪽에 이번 그림을 놓는다. */
async function pair() {
  const prev = { '역 앞 사선': '역앞', 'SKY-L65 전체': 'SKY-L65' }, cells = [];
  for (const shot of report.shots.filter(each => each.placed && each.light === 'day')) {
    const old = prev[shot.shot] && F + `report-material/cheongnyangni/새마감1차-${prev[shot.shot]}.png`, now = join(out, `${shot.shot.replace(/ /g, '-')}-day.png`);
    const cell = async (file, text) => sharp(file).resize(900, 562, { fit: 'cover' }).composite([{ input: label(text) }]).jpeg({ quality: 88 }).toBuffer();
    cells.push(old && existsSync(old) ? await cell(old, `${shot.shot} · 새마감 1차`) : await sharp({ create: { width: 900, height: 562, channels: 3, background: '#222' } }).composite([{ input: label(`${shot.shot} · 앞 그림 없음`) }]).jpeg().toBuffer(), await cell(now, `${shot.shot} · 이번 · ${version}`));
  }
  if (cells.length) await sharp({ create: { width: 1800, height: 562 * (cells.length / 2), channels: 3, background: '#111' } }).composite(cells.map((input, i) => ({ input, left: i % 2 * 900, top: Math.floor(i / 2) * 562 }))).jpeg({ quality: 86 }).toFile(join(out, 'pair.jpg'));
}

try {
  const centers = JSON.parse(readFileSync(new URL('cheongnyangni-centers.json', import.meta.url)));
  if (process.env.PARTS === '1') {
    const page = await open('day', ALL_SHOTS[0]);
    for (const [, [lat, lon]] of Object.entries(centers).filter(([id]) => id === '-7_-3')) {
      const at = await page.evaluate(([lat, lon]) => window.__point(lat, lon), [lat, lon]);
      await page.evaluate(([state]) => window.__restore(state), [{ close: false, target: [at[0], at[1], at[2]], offset: [0, 700, 500], zoom: 1 }]);
      await page.waitForTimeout(1500); await settle(page);
    }
    let rows = [];
    for (let k = 0; k < 40 && !rows.length; k++) { rows = (await page.evaluate(() => window.__buildings())).filter(row => testKeys.includes(row.key)); if (!rows.length) await page.waitForTimeout(2000); }
    console.log(JSON.stringify({ 시험건물: testKeys, 기록: rows.map(row => ({ kind: row.kind, model: row.model, fallback: row.fallback, triangles: row.triangles })), failures }));
    await new Promise(() => quit(rows.some(row => row.kind === 'model' && /^parts:/.test(row.model ?? '')) ? 0 : 1));
  }
  let page;
  for (const [light, name] of [['day', '낮'], ['dusk', '해 질 녘']].filter(([light]) => LIGHTS.includes(light))) {
    page = await open(light, SHOTS[0]);
    await page.evaluate(clock => window.__clock(clock), clocks[light]);
    for (const shot of SHOTS) {
      const at = await page.evaluate(([lat, lon]) => window.__point(lat, lon), [shot[1], shot[2]]);
      await page.evaluate(([state]) => { window.__fov(null); window.__restore(state); }, [{ close: true, target: at, offset: [0, 60, 60], zoom: 1 }]);
      await page.waitForTimeout(1800); await settle(page);
      let found = null;
      if (shot[8]) found = await placeOnRoad(page, at, shot);
      if (!found) for (const wallClear of [2.5, 1.5, .8]) { found = await place(page, at, shot, wallClear); if (found) break; }
      // 정한 높이에서 설 자리가 없으면 눈을 올려 찾는다: 나무나 새로 선 건물이 앞을 막은 자리다.
      if (!found) for (const rise of [10, 25, 45]) { found = await place(page, at, [...shot.slice(0, 5), shot[5] + rise, ...shot.slice(6)], .8); if (found) break; }
      if (!found) { failures.push(`${shot[0]} ${name} 가려서 설 자리 없음`); report.shots.push({ shot: shot[0], light, placed: false }); continue; }
      const offset = found.eye.map((value, axis) => value - found.target[axis]);
      await page.evaluate(([state]) => { window.__fov(null); window.__post(true); window.__restore(state); }, [{ close: true, target: found.target, offset, zoom: 1 }]);
      await page.waitForTimeout(1800); await settle(page);
      const view = await page.evaluate(() => window.__view());
      const aimOff = Math.hypot(...view.target.map((v, i) => v - found.target[i]));
      const eyeOff = Math.hypot(...view.position.map((v, i) => v - found.eye[i]));
      if (aimOff > 3 || eyeOff > 40) { failures.push(`${shot[0]} ${name} 카메라가 정한 자리에 서지 않음(겨눈 점 ${Math.round(aimOff)}m, 눈 ${Math.round(eyeOff)}m 어긋남)`); report.shots.push({ shot: shot[0], light, placed: false, aimOff: Math.round(aimOff), eyeOff: Math.round(eyeOff) }); continue; }
      // 카메라 둘레 조각의 벽 메쉬가 실제로 장면에 있는지 본다(없으면 건물이 먼 상자로 찍힌다). 최대 25초 기다리고 그래도 없으면 실패다.
      const near = shot[5] < 5 ? 80 : 300;
      let walls = 0;
      for (let k = 0; k < 25 && !walls; k++) {
        walls = await page.evaluate(([target, reach]) => {
          let count = 0;
          window.__scene.traverseVisible(object => {
            if (!object.isMesh || !['facade', 'roof', 'tile'].includes(object.userData.part) || !object.geometry.boundingBox) return;
            const b = object.geometry.boundingBox, v = object.position.clone().set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2);
            object.updateWorldMatrix(true, false); object.localToWorld(v);
            const cx = v.x, cz = v.z;
            if (Math.hypot(cx - target[0], cz - target[2]) < reach + Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2) count++;
          });
          return count;
        }, [found.target, near]);
        if (!walls) await page.waitForTimeout(1000);
      }
      if (!walls) {
        const census = await page.evaluate(() => { const by = {}; window.__scene.traverse(o => { if (o.isMesh) { const k = (o.userData.part ?? '-') + '|' + (o.name || '-').slice(0, 24); by[k] = (by[k] ?? 0) + 1; } }); return Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 14); });
        failures.push(`${shot[0]} ${name} 메쉬 현황 ${JSON.stringify(census)}`);
      }
      if (!walls) { failures.push(`${shot[0]} ${name} 카메라 둘레에 건물 벽 메쉬가 없다`); report.shots.push({ shot: shot[0], light, placed: false, walls: 0 }); continue; }
      await page.waitForTimeout(1500);
      const picture = await page.screenshot(), digest = createHash('sha256').update(picture).digest('hex').slice(0, 12);
      if (seen.has(digest)) { failures.push(`${shot[0]} ${name} 앞 그림과 같은 그림`); report.shots.push({ shot: shot[0], light, placed: false, same: digest }); continue; }
      seen.add(digest);
      await sharp(picture).toFile(join(out, `${shot[0].replace(/ /g, '-')}-${light}.png`));
      tiles.push(await sharp(picture).resize(900, 562, { fit: 'cover' }).composite([{ input: label(`${shot[0]} · ${name}${found.moved ? ' · 자리 옮김' : ''} · ${version}`) }]).jpeg({ quality: 88 }).toBuffer());
      report.shots.push({ shot: shot[0], light, placed: true, moved: found.moved, eye: found.eye.map(v => +v.toFixed(1)), sha: digest });
    }
    if (tiles.length) await sharp({ create: { width: 900 * 3, height: 562 * Math.ceil(tiles.length / 3), channels: 3, background: '#111' } })
      .composite(tiles.map((input, i) => ({ input, left: i % 3 * 900, top: Math.floor(i / 3) * 562 }))).jpeg({ quality: 86 }).toFile(join(out, 'sheet.jpg'));
    writeFileSync(join(out, 'result.json'), JSON.stringify({ ...report, failures }, null, 1));
    if (light === LIGHTS.at(-1)) break;
    await page.close();
  }
  if (!COUNT) { report.version = version; writeFileSync(join(out, 'result.json'), JSON.stringify({ ...report, failures }, null, 1)); await pair(); console.log(JSON.stringify({ version, shots: report.shots.map(shot => [shot.shot, shot.placed]) })); quit(failures.length ? 1 : 0); }
  // 촬영 뒤에 센다: 25개 조각을 하나씩 위에서 열어 설정이 그려진 건물을 센다.
  // 카메라가 떠나면 조각이 닫히므로 열 때마다 모은다.
  const seenRows = new Map();
  for (const [, [lat, lon]] of Object.entries(centers)) {
    const at = await page.evaluate(([lat, lon]) => window.__point(lat, lon), [lat, lon]);
    await page.evaluate(([state]) => window.__restore(state), [{ close: false, target: [at[0], at[1], at[2]], offset: [0, 700, 500], zoom: 1 }]);
    await page.waitForTimeout(1500); await settle(page);
    for (const row of await page.evaluate(() => window.__buildings())) seenRows.set(row.tile + ' ' + row.key, row);
  }
  const rows = [...seenRows.values()];
  const mine = rows.filter(row => /^-[3-7]_-[3-7]$/.test(row.tile)), by = {};
  for (const row of mine) { const k = `${row.kind}${row.settings ? '+설정' : '-설정없음'}${row.fallback ? '+fallback:' + row.fallback : ''}`; by[k] = (by[k] ?? 0) + 1; }
  // 실행기의 사용 기록(F/run/use/<조각>.json): 건물마다 무엇으로 그렸는지 한 줄.
  if (process.env.USE === '1') {
    mkdirSync(F + 'run/use', { recursive: true });
    for (const id of Object.keys(more.tiles)) writeFileSync(F + `run/use/${id}.json`, JSON.stringify(mine.filter(row => row.tile === id)));
  }
  report.use = { tilesSeen: [...new Set(mine.map(row => row.tile))].length, buildings: mine.length, by };
  report.failures = failures;
  writeFileSync(join(out, 'result.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report));
} catch (error) { console.error(error); quit(1); }
quit(failures.length ? 1 : 0);
